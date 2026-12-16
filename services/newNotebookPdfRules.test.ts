import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as XLSX from 'xlsx';
import type { NotebookExtractedEntry } from '../types';
import {
  classifyPdfLoadError,
  combinePdfPageResults,
  computePdfOverallProgress,
  NotebookPdfPageResult,
  validateNotebookPdfBinary,
} from './newNotebookPdfRules';
import { extractSinglePdfPageBytes, inspectNotebookPdf } from './newPdfPageProcessor';
import { buildNotebookWorkbookBuffer } from './notebookExcelService';

async function buildRealFourPageNotebookPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  const pageLines = [
    ['SALES REGISTER - PAGE 1', '1 | 12-03-2026 | Avakaya Mango | 10 kg | 320 | 3200 | Sri Balaji Stores'],
    ['SALES REGISTER - PAGE 2', '2 | 13-03-2026 | Gongura Pickle | 12 kg | 280 | 3360 | Lakshmi Mart'],
    ['SALES REGISTER - PAGE 3', '3 | 14-03-2026 | Tomato Pickle | 8 kg | 240 | 1920 | Reddy Provisions'],
    ['SALES REGISTER - PAGE 4', '4 | 15-03-2026 | Garlic Pickle | 15 kg | 300 | 4500 | Annapurna Traders'],
  ];

  for (const lines of pageLines) {
    const page = doc.addPage([595, 842]);
    let y = 780;
    for (const line of lines) {
      page.drawText(line, { x: 48, y, size: 13, font, color: rgb(0.1, 0.1, 0.1) });
      y -= 26;
    }
  }
  return doc.save();
}

function makeMockEntry(page: number, idx: number, overrides?: Partial<NotebookExtractedEntry>): NotebookExtractedEntry {
  return {
    id: `ocr-p${page}-${idx}`,
    serialNo: String(idx),
    date: `2026-03-${String(10 + page).padStart(2, '0')}`,
    month: 'Mar',
    productName: `Pickle Variety P${page}-${idx}`,
    quantity: 5,
    unit: 'kg',
    unitPrice: 300,
    totalAmount: 1500,
    customerName: `Customer P${page}-${idx}`,
    remarks: '',
    confidence: 'High',
    extraFields: [],
    ...overrides,
  };
}

test('validates binary PDF headers and classifies corrupted / password-protected errors', () => {
  const invalidBytes = new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]); // <html>
  const badRes = validateNotebookPdfBinary({
    bytes: invalidBytes,
    fileName: 'fake.pdf',
    mimeType: 'application/pdf',
  });
  assert.equal(badRes.ok, false);

  const encMsg = classifyPdfLoadError(new Error('Input document to PDFDocument.load is encrypted'));
  assert.match(encMsg, /password-protected/i);

  const corruptMsg = classifyPdfLoadError(new Error('Failed to parse PDF document (No PDF header found)'));
  assert.match(corruptMsg, /corrupted/i);
});

test('inspects a real 4-page PDF and extracts each individual page via pdf-lib', async () => {
  const pdfBytes = await buildRealFourPageNotebookPdf();
  const inspected = await inspectNotebookPdf(pdfBytes, 'Four_Page_Register.pdf', 'application/pdf');
  assert.equal(inspected.ok, true);
  assert.equal(inspected.pdf?.pageCount, 4);

  for (let p = 1; p <= 4; p++) {
    const singleBytes = await extractSinglePdfPageBytes(inspected.pdf!.pdfDoc, p);
    const singleDoc = await PDFDocument.load(singleBytes);
    assert.equal(singleDoc.getPageCount(), 1, `Extracted page ${p} must be a 1-page PDF`);
  }
});

test('combines 4 pages (10 + 12 + 8 + 15 = 45 records) in page order, flags cross-page duplicates, and builds ONE Excel workbook', () => {
  const counts = [10, 12, 8, 15];
  const pages: NotebookPdfPageResult[] = counts.map((count, i) => {
    const pageNum = i + 1;
    const entries = Array.from({ length: count }, (_, idx) => makeMockEntry(pageNum, idx + 1));
    // Intentionally repeat Page 1 Row 1 on Page 3 Row 1 to verify duplicate flagging
    if (pageNum === 3) {
      entries[0] = makeMockEntry(1, 1, { id: 'ocr-dup-row' });
    }
    if (pageNum === 2) {
      entries[1] = makeMockEntry(2, 2, { confidence: 'Low' });
    }
    return {
      pageNumber: pageNum,
      status: 'completed',
      extractedCount: entries.length,
      reviewCount: entries.filter((e) => e.confidence !== 'High').length,
      registerTitle: pageNum === 1 ? 'March 2026 Pickle Sales Register' : '',
      detectedColumns: ['S.No', 'Date', 'Pickle Name', 'Qty', 'Unit', 'Price', 'Amount', 'Customer'],
      entries,
    };
  });

  const combined = combinePdfPageResults({
    pageResults: pages,
    sourceFileName: 'Notebook_March_2026.pdf',
  });

  assert.equal(combined.entries.length, 45);
  assert.equal(combined.completedPages, 4);
  assert.equal(combined.failedPages, 0);
  assert.equal(combined.duplicateFlaggedCount, 1);
  assert.equal(combined.reviewRequiredCount, 2); // 1 Low confidence + 1 cross-page duplicate
  assert.equal(combined.entries[0].sourcePageNumber, 1);
  assert.equal(combined.entries[9].sourcePageNumber, 1);
  assert.equal(combined.entries[10].sourcePageNumber, 2);
  assert.equal(combined.entries[22].sourcePageNumber, 3);
  assert.equal(combined.entries[22].extractionStatus, 'Duplicate Flagged');
  assert.equal(combined.entries[22].duplicateOfPage, 1);
  assert.equal(combined.entries[44].sourcePageNumber, 4);
  assert.equal(combined.entries[44].serialNo, '45');

  // Verify ONE continuous Excel workbook containing all 45 rows across Pages 1..4
  const excel = buildNotebookWorkbookBuffer({
    registerTitle: combined.registerTitle,
    sourceFileName: 'Notebook_March_2026.pdf',
    detectedColumns: combined.detectedColumns,
    entries: combined.entries,
    totalPages: 4,
    completedPages: 4,
    failedPages: 0,
  });

  const wb = XLSX.read(excel.buffer, { type: 'array' });
  assert.deepEqual(wb.SheetNames, ['Ledger Entries', 'Summary & Totals']);
  const ledgerRows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['Ledger Entries'], { header: 1 });
  // 1 header row + 45 data rows + 1 TOTAL row = 47 rows
  assert.equal(ledgerRows.length, 47);
  assert.ok(ledgerRows[0].includes('Source PDF'));
  assert.ok(ledgerRows[0].includes('Page #'));
  assert.ok(ledgerRows[0].includes('Extraction Status'));
  assert.equal(ledgerRows[46][0], 'TOTAL');
  assert.equal(ledgerRows[46][3], '45 entries');
});

test('isolates failed Page 3 without losing Pages 1, 2, 4 and merges retried Page 3 back in order', () => {
  const partialPages: NotebookPdfPageResult[] = [
    { pageNumber: 1, status: 'completed', extractedCount: 2, reviewCount: 0, entries: [makeMockEntry(1, 1), makeMockEntry(1, 2)] },
    { pageNumber: 2, status: 'completed', extractedCount: 2, reviewCount: 0, entries: [makeMockEntry(2, 1), makeMockEntry(2, 2)] },
    { pageNumber: 3, status: 'failed', extractedCount: 0, reviewCount: 0, errorMessage: 'Network timeout', entries: [] },
    { pageNumber: 4, status: 'completed', extractedCount: 2, reviewCount: 0, entries: [makeMockEntry(4, 1), makeMockEntry(4, 2)] },
  ];

  const partial = combinePdfPageResults({ pageResults: partialPages, sourceFileName: 'reg.pdf' });
  assert.equal(partial.entries.length, 6);
  assert.equal(partial.completedPages, 3);
  assert.equal(partial.failedPages, 1);
  assert.deepEqual(
    partial.entries.map((e) => e.sourcePageNumber),
    [1, 1, 2, 2, 4, 4]
  );

  const progress = computePdfOverallProgress(partialPages);
  assert.equal(progress.percent, 100);
  assert.equal(progress.completedPages, 3);
  assert.equal(progress.failedPages, 1);

  // Retry ONLY Page 3
  const retriedPages = partialPages.map((p) =>
    p.pageNumber === 3
      ? {
          pageNumber: 3,
          status: 'completed' as const,
          extractedCount: 2,
          reviewCount: 0,
          entries: [makeMockEntry(3, 1), makeMockEntry(3, 2)],
        }
      : p
  );

  const complete = combinePdfPageResults({ pageResults: retriedPages, sourceFileName: 'reg.pdf' });
  assert.equal(complete.entries.length, 8);
  assert.equal(complete.failedPages, 0);
  assert.deepEqual(
    complete.entries.map((e) => e.sourcePageNumber),
    [1, 1, 2, 2, 3, 3, 4, 4]
  );
});
