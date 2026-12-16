import { NotebookExtractedEntry } from '@/types';
import {
  combinePdfPageResults,
  CombinedPdfDataset,
  entryRequiresManualReview,
  NotebookPdfPageResult,
} from './newNotebookPdfRules';
import {
  extractSinglePdfPageBytes,
  InspectedNotebookPdf,
  renderSinglePdfPageToImage,
} from './newPdfPageProcessor';
import {
  getActiveSupabaseAccessToken,
  invokeSupabaseEdgeFunction,
} from './newSupabaseEdgeClient';

export interface PdfExtractionSessionInfo {
  sessionId: string;
  storagePath: string | null;
  storedInSupabase: boolean;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Uploads the original binary PDF to private Supabase Storage via `new-notebook-tools`
 * Edge Function and creates a lightweight processing metadata session.
 */
export async function createNotebookPdfSession(
  pdf: InspectedNotebookPdf
): Promise<PdfExtractionSessionInfo> {
  try {
    const base64Pdf = uint8ArrayToBase64(pdf.bytes);
    const res = await invokeSupabaseEdgeFunction<{
      ok: boolean;
      sessionId?: string;
      storagePath?: string | null;
      storedInSupabase?: boolean;
    }>('new-notebook-tools', {
      action: 'create_pdf_session',
      fileName: pdf.fileName,
      totalPages: pdf.pageCount,
      base64Pdf,
    });
    if (res.ok && res.data?.sessionId) {
      return {
        sessionId: String(res.data.sessionId),
        storagePath: res.data.storagePath ?? null,
        storedInSupabase: Boolean(res.data.storedInSupabase),
      };
    }
  } catch {
    // Non-blocking fallback so local session still proceeds cleanly
  }

  return {
    sessionId: `nbpdf-local-${Date.now()}`,
    storagePath: null,
    storedInSupabase: false,
  };
}

export async function syncNotebookPdfSessionProgress(params: {
  sessionId: string;
  pages: readonly NotebookPdfPageResult[];
  combined: CombinedPdfDataset;
  processingStatus: 'processing' | 'completed' | 'completed_with_errors' | 'failed';
  linkedDigitizationId?: string | null;
}): Promise<void> {
  if (!params.sessionId || params.sessionId.startsWith('nbpdf-local-')) return;
  const token = await getActiveSupabaseAccessToken();
  if (!token) return;

  try {
    const lightweightPages = params.pages.map((p) => ({
      pageNumber: p.pageNumber,
      status: p.status,
      extractedCount: p.extractedCount,
      reviewCount: p.reviewCount,
      errorMessage: p.errorMessage || null,
    }));

    await invokeSupabaseEdgeFunction('new-notebook-tools', {
      action: 'update_pdf_session',
      sessionId: params.sessionId,
      completedPages: params.combined.completedPages,
      failedPages: params.combined.failedPages,
      extractedRecordCount: params.combined.entries.length,
      reviewRequiredCount: params.combined.reviewRequiredCount,
      processingStatus: params.processingStatus,
      pageResults: lightweightPages,
      linkedDigitizationId: params.linkedDigitizationId ?? null,
    });
  } catch {
    // Non-blocking telemetry sync
  }
}

/**
 * Sends ONE extracted PDF page directly through the `new-notebook-tools` Supabase Edge Function
 * (`notebook_ocr` action) powered by server-side Gemini.
 */
async function callExistingNotebookOcrForPage(params: {
  base64Data: string;
  mimeType: string;
  fileName: string;
  pageNumber: number;
  bearerToken: string;
}): Promise<{
  registerTitle: string;
  detectedColumns: string[];
  reportedTotalQty: string;
  reportedTotalSales: string;
  notes: string;
  entries: NotebookExtractedEntry[];
}> {
  const pageFileName = `${params.fileName} (Page ${params.pageNumber})`;
  const res = await invokeSupabaseEdgeFunction<{
    ok: boolean;
    registerTitle?: string;
    detectedColumns?: string[];
    reportedTotalQty?: string;
    reportedTotalSales?: string;
    notes?: string;
    entries?: NotebookExtractedEntry[];
    error?: string;
  }>('new-notebook-tools', {
    action: 'notebook_ocr',
    base64Data: params.base64Data,
    mimeType: params.mimeType,
    fileName: pageFileName,
  });

  if (!res.ok || !res.data) {
    throw new Error(
      res.error || `OCR extraction failed on Page ${params.pageNumber}.`
    );
  }

  const rows: NotebookExtractedEntry[] = Array.isArray(res.data.entries) ? res.data.entries : [];
  return {
    registerTitle: String(res.data.registerTitle ?? ''),
    detectedColumns: Array.isArray(res.data.detectedColumns) ? res.data.detectedColumns : [],
    reportedTotalQty: String(res.data.reportedTotalQty ?? ''),
    reportedTotalSales: String(res.data.reportedTotalSales ?? ''),
    notes: String(res.data.notes ?? ''),
    entries: rows,
  };
}

export interface ProcessMultiPagePdfOptions {
  pdf: InspectedNotebookPdf;
  existingPages?: NotebookPdfPageResult[];
  pageNumbersToProcess?: number[];
  sessionId?: string;
  onProgress: (pages: NotebookPdfPageResult[], combined: CombinedPdfDataset) => void;
}

/**
 * Processes requested PDF pages sequentially (controlled batch of 1 page at a time)
 * to avoid memory spikes or request timeouts on large multi-page PDFs.
 * Already-succeeded pages are preserved untouched when retrying failed pages.
 */
export async function processNotebookPdfPages(
  options: ProcessMultiPagePdfOptions
): Promise<{
  pages: NotebookPdfPageResult[];
  combined: CombinedPdfDataset;
}> {
  const { pdf, onProgress } = options;
  const bearerToken = (await getActiveSupabaseAccessToken()) ?? '';

  const pageMap = new Map<number, NotebookPdfPageResult>();
  for (let p = 1; p <= pdf.pageCount; p++) {
    const existing = options.existingPages?.find((ep) => ep.pageNumber === p);
    pageMap.set(
      p,
      existing
        ? { ...existing }
        : {
            pageNumber: p,
            status: 'pending',
            extractedCount: 0,
            reviewCount: 0,
            entries: [],
          }
    );
  }

  const targetPages =
    options.pageNumbersToProcess && options.pageNumbersToProcess.length > 0
      ? [...options.pageNumbersToProcess].sort((a, b) => a - b)
      : Array.from({ length: pdf.pageCount }, (_, i) => i + 1);

  const emitSnapshot = () => {
    const ordered = Array.from(pageMap.values()).sort((a, b) => a.pageNumber - b.pageNumber);
    const combined = combinePdfPageResults({
      pageResults: ordered,
      sourceFileName: pdf.fileName,
    });
    onProgress(ordered, combined);
    return { ordered, combined };
  };

  for (const pageNum of targetPages) {
    const cur = pageMap.get(pageNum);
    if (!cur) continue;

    pageMap.set(pageNum, {
      ...cur,
      status: 'rendering',
      errorMessage: undefined,
    });
    emitSnapshot();

    try {
      const singlePageBytes = await extractSinglePdfPageBytes(pdf.pdfDoc, pageNum);
      const rendered = await renderSinglePdfPageToImage({
        singlePagePdfBytes: singlePageBytes,
        pageNumber: pageNum,
        fileName: pdf.fileName,
        bearerToken,
      });

      pageMap.set(pageNum, {
        ...pageMap.get(pageNum)!,
        status: 'extracting',
        previewImageDataUrl: rendered.renderedAsImage ? rendered.base64Data : undefined,
      });
      emitSnapshot();

      const ocrResult = await callExistingNotebookOcrForPage({
        base64Data: rendered.base64Data,
        mimeType: rendered.mimeType,
        fileName: pdf.fileName,
        pageNumber: pageNum,
        bearerToken,
      });

      const reviewCount = ocrResult.entries.filter((e) => entryRequiresManualReview(e)).length;
      const pageStatus = ocrResult.entries.length === 0 ? 'empty' : 'completed';

      pageMap.set(pageNum, {
        pageNumber: pageNum,
        status: pageStatus,
        extractedCount: ocrResult.entries.length,
        reviewCount,
        previewImageDataUrl: rendered.renderedAsImage ? rendered.base64Data : undefined,
        registerTitle: ocrResult.registerTitle,
        detectedColumns: ocrResult.detectedColumns,
        reportedTotalQty: ocrResult.reportedTotalQty,
        reportedTotalSales: ocrResult.reportedTotalSales,
        notes: ocrResult.notes,
        entries: ocrResult.entries,
      });
    } catch (err: any) {
      pageMap.set(pageNum, {
        ...pageMap.get(pageNum)!,
        status: 'failed',
        extractedCount: 0,
        reviewCount: 0,
        entries: [],
        errorMessage: err?.message || `Failed to process Page ${pageNum}.`,
      });
    }

    const { ordered, combined } = emitSnapshot();
    if (options.sessionId) {
      await syncNotebookPdfSessionProgress({
        sessionId: options.sessionId,
        pages: ordered,
        combined,
        processingStatus: 'processing',
      });
    }
  }

  const finalSnapshot = emitSnapshot();
  if (options.sessionId) {
    const finalStatus =
      finalSnapshot.combined.failedPages === 0
        ? 'completed'
        : finalSnapshot.combined.completedPages > 0
        ? 'completed_with_errors'
        : 'failed';
    await syncNotebookPdfSessionProgress({
      sessionId: options.sessionId,
      pages: finalSnapshot.ordered,
      combined: finalSnapshot.combined,
      processingStatus: finalStatus,
    });
  }

  return {
    pages: finalSnapshot.ordered,
    combined: finalSnapshot.combined,
  };
}
