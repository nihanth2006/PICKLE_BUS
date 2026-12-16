import { supabase } from '@/lib/supabase';
import { NotebookExtractedEntry } from '@/types';
import { classifyNonJsonOcrResponse } from './notebookOcrParser';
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

export interface PdfExtractionSessionInfo {
  sessionId: string;
  storagePath: string | null;
  storedInSupabase: boolean;
}

async function getBearerToken(): Promise<string> {
  if (!supabase) return '';
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token ?? '';
  } catch {
    return '';
  }
}

/**
 * Uploads the original binary PDF to private Supabase Storage and creates
 * a lightweight processing metadata session (never storing PDF binary in JSONB).
 */
export async function createNotebookPdfSession(
  pdf: InspectedNotebookPdf
): Promise<PdfExtractionSessionInfo> {
  const token = await getBearerToken();
  const qs = new URLSearchParams({
    fileName: pdf.fileName,
    totalPages: String(pdf.pageCount),
  }).toString();

  const headers: Record<string, string> = {
    'Content-Type': 'application/pdf',
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const bodyBlob = new Blob([pdf.bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const resp = await fetch(`/api/manufacturer/tools/new-notebook-pdf/sessions?${qs}`, {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: bodyBlob,
    });
    const payload = await resp.json().catch(() => null);
    if (resp.ok && payload?.ok && payload?.sessionId) {
      return {
        sessionId: String(payload.sessionId),
        storagePath: payload.storagePath ?? null,
        storedInSupabase: Boolean(payload.storedInSupabase),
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
  const token = await getBearerToken();
  if (!token) return;

  try {
    const lightweightPages = params.pages.map((p) => ({
      pageNumber: p.pageNumber,
      status: p.status,
      extractedCount: p.extractedCount,
      reviewCount: p.reviewCount,
      errorMessage: p.errorMessage || null,
    }));

    await fetch(
      `/api/manufacturer/tools/new-notebook-pdf/sessions/${encodeURIComponent(params.sessionId)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          completedPages: params.combined.completedPages,
          failedPages: params.combined.failedPages,
          extractedRecordCount: params.combined.entries.length,
          reviewRequiredCount: params.combined.reviewRequiredCount,
          processingStatus: params.processingStatus,
          pageResults: lightweightPages,
          linkedDigitizationId: params.linkedDigitizationId ?? null,
        }),
      }
    );
  } catch {
    // Non-blocking telemetry sync
  }
}

/**
 * Sends ONE rendered page image directly through the EXISTING
 * /api/manufacturer/tools/notebook-ocr endpoint — reusing the exact existing
 * OCR engine, Gemini prompt, field schema, and normalization rules.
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
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (params.bearerToken) {
    headers.Authorization = `Bearer ${params.bearerToken}`;
  }

  const pageFileName = `${params.fileName} (Page ${params.pageNumber})`;
  const requestBody = JSON.stringify({
    base64Data: params.base64Data,
    mimeType: params.mimeType,
    fileName: pageFileName,
  });

  let response: Response | null = null;
  let rawBody = '';
  let data: any = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    response = await fetch('/api/manufacturer/tools/notebook-ocr', {
      method: 'POST',
      headers,
      cache: 'no-store',
      body: requestBody,
    });
    rawBody = await response.text();
    try {
      data = rawBody ? JSON.parse(rawBody) : null;
      break;
    } catch {
      const isWarmup =
        rawBody.toLowerCase().includes('starting server') ||
        rawBody.toLowerCase().includes('warmup');
      if (isWarmup && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      throw new Error(classifyNonJsonOcrResponse(rawBody, response.status));
    }
  }

  if (!response || !response.ok || !data?.ok) {
    throw new Error(
      data?.error || `OCR extraction failed on Page ${params.pageNumber} (HTTP ${response?.status ?? 500}).`
    );
  }

  const rows: NotebookExtractedEntry[] = Array.isArray(data.entries) ? data.entries : [];
  return {
    registerTitle: String(data.registerTitle ?? ''),
    detectedColumns: Array.isArray(data.detectedColumns) ? data.detectedColumns : [],
    reportedTotalQty: String(data.reportedTotalQty ?? ''),
    reportedTotalSales: String(data.reportedTotalSales ?? ''),
    notes: String(data.notes ?? ''),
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
  const bearerToken = await getBearerToken();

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
