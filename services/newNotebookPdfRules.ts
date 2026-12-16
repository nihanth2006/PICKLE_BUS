import type { NotebookExtractedEntry } from '@/types';

export const NOTEBOOK_PDF_BUCKET = 'notebook-digitization-pdfs';
export const MAX_NOTEBOOK_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_NOTEBOOK_PDF_PAGES = 50;

export type PdfPageStatus =
  | 'pending'
  | 'rendering'
  | 'extracting'
  | 'completed'
  | 'empty'
  | 'failed';

export interface NotebookPdfPageResult {
  pageNumber: number;
  status: PdfPageStatus;
  extractedCount: number;
  reviewCount: number;
  errorMessage?: string;
  previewImageDataUrl?: string;
  registerTitle?: string;
  detectedColumns?: string[];
  reportedTotalQty?: string;
  reportedTotalSales?: string;
  notes?: string;
  entries: NotebookExtractedEntry[];
}

export interface PdfBinaryValidationResult {
  ok: boolean;
  error?: string;
}

/**
 * Validates raw bytes start with the PDF magic header (%PDF-) and respect size limits.
 */
export function validateNotebookPdfBinary(input: {
  bytes: Uint8Array;
  fileName: string;
  mimeType?: string | null;
}): PdfBinaryValidationResult {
  const { bytes, fileName, mimeType } = input;
  const cleanName = String(fileName ?? '').trim().toLowerCase();
  const cleanMime = String(mimeType ?? '').trim().toLowerCase();

  if (!bytes || bytes.length < 5) {
    return { ok: false, error: 'Selected PDF file is empty or corrupted.' };
  }
  if (bytes.length > MAX_NOTEBOOK_PDF_BYTES) {
    return { ok: false, error: 'PDF file exceeds the 25 MB maximum upload limit.' };
  }
  if (cleanName && !cleanName.endsWith('.pdf')) {
    return { ok: false, error: 'Please select a valid .pdf file.' };
  }
  if (cleanMime && cleanMime !== 'application/pdf' && cleanMime !== 'application/octet-stream') {
    return { ok: false, error: `Unsupported file type (${cleanMime}). Only PDF documents are allowed.` };
  }

  // Check "%PDF-" anywhere in the first 1024 bytes (per PDF spec allowing leading bytes)
  const searchLen = Math.min(bytes.length, 1024);
  let hasPdfMagic = false;
  for (let i = 0; i <= searchLen - 5; i++) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      hasPdfMagic = true;
      break;
    }
  }

  if (!hasPdfMagic) {
    return {
      ok: false,
      error: 'Invalid or corrupted PDF file. The file header is not a valid PDF document.',
    };
  }

  return { ok: true };
}

/**
 * Classifies pdf-lib / PDF parser errors into clear actionable messages.
 */
export function classifyPdfLoadError(err: unknown): string {
  const raw = String((err as any)?.message ?? err ?? '').toLowerCase();
  if (raw.includes('encrypt') || raw.includes('password') || raw.includes('decrypt')) {
    return 'This PDF is password-protected or encrypted. Please unlock the PDF and upload it again.';
  }
  if (raw.includes('no pdf header') || raw.includes('failed to parse') || raw.includes('corrupt') || raw.includes('xref')) {
    return 'This PDF file appears corrupted or unsupported. Please re-export or scan it as a standard PDF.';
  }
  if (raw.includes('0 pages') || raw.includes('empty')) {
    return 'This PDF contains no pages to process.';
  }
  return (err as any)?.message || 'Unable to read this PDF document.';
}

export function formatPdfBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildRecordDuplicateKey(entry: NotebookExtractedEntry): string {
  const date = String(entry.date ?? '').trim().toLowerCase().replace(/\s+/g, '');
  const product = String(entry.productName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const qty = Number(entry.quantity) || 0;
  const unit = String(entry.unit ?? '').trim().toLowerCase();
  const amount = Math.round((Number(entry.totalAmount) || 0) * 100) / 100;
  const customer = String(entry.customerName ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return `${date}|${product}|${qty}|${unit}|${amount}|${customer}`;
}

export function entryRequiresManualReview(entry: NotebookExtractedEntry): boolean {
  if (entry.extractionStatus === 'Duplicate Flagged' || entry.extractionStatus === 'Needs Review') {
    return true;
  }
  if (entry.confidence !== 'High') return true;
  if (!String(entry.productName ?? '').trim()) return true;
  if ((Number(entry.quantity) || 0) <= 0 && (Number(entry.totalAmount) || 0) <= 0) return true;
  return false;
}

export interface CombinedPdfDataset {
  entries: NotebookExtractedEntry[];
  registerTitle: string;
  detectedColumns: string[];
  reportedTotalQty: string;
  reportedTotalSales: string;
  notes: string;
  totalPages: number;
  completedPages: number;
  failedPages: number;
  emptyPages: number;
  duplicateFlaggedCount: number;
  reviewRequiredCount: number;
}

/**
 * Combines extracted rows from all processed PDF pages in strict ascending page order
 * into ONE continuous dataset without losing or overwriting earlier pages.
 * Cross-page identical entries are flagged as 'Duplicate Flagged' for manual review
 * rather than silently duplicated or deleted.
 */
export function combinePdfPageResults(params: {
  pageResults: readonly NotebookPdfPageResult[];
  sourceFileName: string;
  fallbackTitle?: string;
}): CombinedPdfDataset {
  const sortedPages = [...params.pageResults].sort((a, b) => a.pageNumber - b.pageNumber);
  const combinedEntries: NotebookExtractedEntry[] = [];
  const detectedColSet: string[] = [];
  const seenKeyFirstPage = new Map<string, number>();
  const noteParts: string[] = [];

  let registerTitle = '';
  let reportedTotalQty = '';
  let reportedTotalSales = '';
  let completedPages = 0;
  let failedPages = 0;
  let emptyPages = 0;
  let duplicateFlaggedCount = 0;
  let reviewRequiredCount = 0;
  let continuousSerial = 1;

  for (const page of sortedPages) {
    if (page.status === 'completed') {
      completedPages += 1;
    } else if (page.status === 'empty') {
      completedPages += 1;
      emptyPages += 1;
    } else if (page.status === 'failed') {
      failedPages += 1;
      continue;
    } else {
      continue;
    }

    if (!registerTitle && page.registerTitle && page.registerTitle.trim()) {
      registerTitle = page.registerTitle.trim();
    }
    if (Array.isArray(page.detectedColumns)) {
      for (const col of page.detectedColumns) {
        const cleanCol = String(col).trim();
        if (cleanCol && !detectedColSet.includes(cleanCol)) {
          detectedColSet.push(cleanCol);
        }
      }
    }
    if (page.reportedTotalQty) reportedTotalQty = page.reportedTotalQty;
    if (page.reportedTotalSales) reportedTotalSales = page.reportedTotalSales;
    if (page.notes && page.notes.trim()) {
      noteParts.push(`Page ${page.pageNumber}: ${page.notes.trim()}`);
    }

    for (let idx = 0; idx < page.entries.length; idx++) {
      const raw = page.entries[idx];
      const dupKey = buildRecordDuplicateKey(raw);
      const firstSeenPage = seenKeyFirstPage.get(dupKey);
      const isCrossPageDup =
        firstSeenPage !== undefined && firstSeenPage !== page.pageNumber && Boolean(raw.productName?.trim());

      if (firstSeenPage === undefined) {
        seenKeyFirstPage.set(dupKey, page.pageNumber);
      }

      const baseStatus = isCrossPageDup
        ? 'Duplicate Flagged'
        : raw.confidence !== 'High' || !String(raw.productName ?? '').trim()
        ? 'Needs Review'
        : 'Verified';

      const normalizedEntry: NotebookExtractedEntry = {
        ...raw,
        id: raw.id?.startsWith(`pdf-p${page.pageNumber}-`)
          ? raw.id
          : `pdf-p${page.pageNumber}-${idx + 1}-${raw.id || continuousSerial}`,
        serialNo: String(continuousSerial),
        sourcePageNumber: page.pageNumber,
        sourceFileName: params.sourceFileName,
        extractionStatus: baseStatus,
        duplicateOfPage: isCrossPageDup ? firstSeenPage : undefined,
      };

      if (isCrossPageDup) duplicateFlaggedCount += 1;
      if (entryRequiresManualReview(normalizedEntry)) reviewRequiredCount += 1;

      combinedEntries.push(normalizedEntry);
      continuousSerial += 1;
    }
  }

  return {
    entries: combinedEntries,
    registerTitle:
      registerTitle ||
      params.fallbackTitle ||
      params.sourceFileName.replace(/\.pdf$/i, '') ||
      'Multi-Page Notebook Register',
    detectedColumns: detectedColSet,
    reportedTotalQty,
    reportedTotalSales,
    notes: noteParts.join(' | '),
    totalPages: sortedPages.length,
    completedPages,
    failedPages,
    emptyPages,
    duplicateFlaggedCount,
    reviewRequiredCount,
  };
}

export function computePdfOverallProgress(pages: readonly NotebookPdfPageResult[]): {
  totalPages: number;
  completedPages: number;
  failedPages: number;
  activePageNumber: number | null;
  activeStatusLabel: string;
  percent: number;
} {
  const totalPages = pages.length;
  if (totalPages === 0) {
    return {
      totalPages: 0,
      completedPages: 0,
      failedPages: 0,
      activePageNumber: null,
      activeStatusLabel: 'Ready',
      percent: 0,
    };
  }

  let completedPages = 0;
  let failedPages = 0;
  let activePageNumber: number | null = null;
  let activeStatusLabel = 'Waiting to process';

  for (const p of pages) {
    if (p.status === 'completed' || p.status === 'empty') {
      completedPages += 1;
    } else if (p.status === 'failed') {
      failedPages += 1;
    } else if (p.status === 'rendering') {
      activePageNumber = p.pageNumber;
      activeStatusLabel = `Page ${p.pageNumber} of ${totalPages} – Rendering page image`;
    } else if (p.status === 'extracting') {
      activePageNumber = p.pageNumber;
      activeStatusLabel = `Page ${p.pageNumber} of ${totalPages} – Extracting text`;
    }
  }

  const finished = completedPages + failedPages;
  const percent = Math.min(100, Math.round((finished / totalPages) * 100));
  if (finished === totalPages) {
    activeStatusLabel =
      failedPages > 0
        ? `Completed (${completedPages} succeeded, ${failedPages} failed)`
        : 'PDF Processing Completed';
  }

  return {
    totalPages,
    completedPages,
    failedPages,
    activePageNumber,
    activeStatusLabel,
    percent,
  };
}
