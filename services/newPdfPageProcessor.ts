import { PDFDocument } from 'pdf-lib';
import {
  classifyPdfLoadError,
  MAX_NOTEBOOK_PDF_PAGES,
  validateNotebookPdfBinary,
} from './newNotebookPdfRules';

export interface InspectedNotebookPdf {
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  bytes: Uint8Array;
  pdfDoc: PDFDocument;
}

export interface InspectPdfResult {
  ok: boolean;
  pdf?: InspectedNotebookPdf;
  error?: string;
}

/**
 * Validates binary PDF header, checks encryption/corruption via pdf-lib,
 * and reads the exact page count immediately on the client before processing.
 */
export async function inspectNotebookPdf(
  bytes: Uint8Array,
  fileName: string,
  mimeType?: string | null
): Promise<InspectPdfResult> {
  const binCheck = validateNotebookPdfBinary({ bytes, fileName, mimeType });
  if (!binCheck.ok) {
    return { ok: false, error: binCheck.error };
  }

  try {
    const pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
    const pageCount = pdfDoc.getPageCount();
    if (!Number.isFinite(pageCount) || pageCount <= 0) {
      return { ok: false, error: 'This PDF contains no pages to process.' };
    }
    if (pageCount > MAX_NOTEBOOK_PDF_PAGES) {
      return {
        ok: false,
        error: `This PDF has ${pageCount} pages. Please split PDFs into batches of up to ${MAX_NOTEBOOK_PDF_PAGES} pages.`,
      };
    }

    return {
      ok: true,
      pdf: {
        fileName,
        fileSizeBytes: bytes.length,
        pageCount,
        bytes,
        pdfDoc,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: classifyPdfLoadError(err),
    };
  }
}

/**
 * Extracts a single page (1-indexed) into a standalone single-page PDF byte array
 * so each page is rendered and processed independently in controlled batches.
 */
export async function extractSinglePdfPageBytes(
  srcDoc: PDFDocument,
  pageNumber: number
): Promise<Uint8Array> {
  const idx = pageNumber - 1;
  if (idx < 0 || idx >= srcDoc.getPageCount()) {
    throw new Error(`Page ${pageNumber} is out of range.`);
  }
  const singleDoc = await PDFDocument.create();
  const [copiedPage] = await singleDoc.copyPages(srcDoc, [idx]);
  singleDoc.addPage(copiedPage);
  return singleDoc.save();
}

export interface RenderedPageImage {
  pageNumber: number;
  mimeType: string;
  base64Data: string;
  renderedAsImage: boolean;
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
 * Encodes a single extracted PDF page directly into a base64 `application/pdf` payload
 * so the `new-notebook-tools` Supabase Edge Function can process it natively via Gemini
 * without any Node.js/Ghostscript server dependency.
 */
export async function renderSinglePdfPageToImage(params: {
  singlePagePdfBytes: Uint8Array;
  pageNumber: number;
  fileName: string;
  bearerToken?: string;
}): Promise<RenderedPageImage> {
  const { singlePagePdfBytes, pageNumber } = params;
  const base64 = uint8ArrayToBase64(singlePagePdfBytes);
  return {
    pageNumber,
    mimeType: 'application/pdf',
    base64Data: `data:application/pdf;base64,${base64}`,
    renderedAsImage: false,
  };
}
