import * as XLSX from 'xlsx';
import { NotebookExtractedEntry } from '@/types';

export interface NotebookSummaryRollup {
  rowCount: number;
  totalQty: number;
  totalSales: number;
  byProduct: Array<{
    productName: string;
    lineCount: number;
    totalQty: number;
    unit: string;
    totalSales: number;
  }>;
  byCustomer: Array<{
    customerName: string;
    lineCount: number;
    totalQty: number;
    totalSales: number;
  }>;
}

export function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeNotebookSummary(entries: NotebookExtractedEntry[]): NotebookSummaryRollup {
  const productMap = new Map<
    string,
    { productName: string; lineCount: number; totalQty: number; unit: string; totalSales: number }
  >();
  const customerMap = new Map<
    string,
    { customerName: string; lineCount: number; totalQty: number; totalSales: number }
  >();

  let totalQty = 0;
  let totalSales = 0;

  for (const row of entries) {
    const qty = Math.max(0, Number(row.quantity) || 0);
    const amount = Math.max(0, Number(row.totalAmount) || 0);
    totalQty = roundAmount(totalQty + qty);
    totalSales = roundAmount(totalSales + amount);

    const pKey = (row.productName || 'Unknown Pickle').trim();
    const prevP = productMap.get(pKey) ?? {
      productName: pKey,
      lineCount: 0,
      totalQty: 0,
      unit: row.unit || 'kg',
      totalSales: 0,
    };
    prevP.lineCount += 1;
    prevP.totalQty = roundAmount(prevP.totalQty + qty);
    prevP.totalSales = roundAmount(prevP.totalSales + amount);
    productMap.set(pKey, prevP);

    const cKey = (row.customerName || 'Walk-in / Account').trim();
    const prevC = customerMap.get(cKey) ?? {
      customerName: cKey,
      lineCount: 0,
      totalQty: 0,
      totalSales: 0,
    };
    prevC.lineCount += 1;
    prevC.totalQty = roundAmount(prevC.totalQty + qty);
    prevC.totalSales = roundAmount(prevC.totalSales + amount);
    customerMap.set(cKey, prevC);
  }

  return {
    rowCount: entries.length,
    totalQty,
    totalSales,
    byProduct: Array.from(productMap.values()).sort((a, b) => b.totalSales - a.totalSales),
    byCustomer: Array.from(customerMap.values()).sort((a, b) => b.totalSales - a.totalSales),
  };
}

export interface BuildNotebookWorkbookParams {
  registerTitle: string;
  sourceFileName: string;
  detectedColumns: string[];
  reportedTotalQty?: string;
  reportedTotalSales?: string;
  entries: NotebookExtractedEntry[];
  exportedBy?: string;
  totalPages?: number;
  completedPages?: number;
  failedPages?: number;
}

export function sanitizeSpreadsheetCell(value: string | number): string | number {
  if (typeof value !== 'string') return value;
  const trimmedLeading = value.replace(/^\s+/, '');
  if (
    trimmedLeading.length > 0 &&
    /^[=+\-@\t\r]/.test(trimmedLeading)
  ) {
    return `'${value}`;
  }
  return value;
}

export function sanitizeSpreadsheetRows(
  rows: Array<Array<string | number>>
): Array<Array<string | number>> {
  return rows.map((row) => row.map((cell) => sanitizeSpreadsheetCell(cell)));
}

export function buildNotebookWorkbookBuffer(params: BuildNotebookWorkbookParams): {
  buffer: Uint8Array;
  filename: string;
  sheetNames: string[];
  summary: NotebookSummaryRollup;
} {
  const summary = computeNotebookSummary(params.entries);
  const wb = XLSX.utils.book_new();

  // Detect whether dataset includes multi-page PDF traceability
  const hasPdfPages =
    (params.totalPages != null && params.totalPages > 0) ||
    params.entries.some((e) => e.sourcePageNumber != null);

  // Collect any extra column labels dynamically detected by AI
  const extraColLabels: string[] = [];
  for (const row of params.entries) {
    for (const ef of row.extraFields ?? []) {
      const lbl = ef.label.trim();
      if (lbl && !extraColLabels.includes(lbl)) {
        extraColLabels.push(lbl);
      }
    }
  }

  const pdfMetaHeaders = hasPdfPages
    ? ['Source PDF', 'Page #', 'Extraction Status']
    : [];

  const baseHeaders = [
    'S.No',
    'Date',
    'Month',
    'Pickle Name',
    'Qty',
    'Unit',
    'Price (INR)',
    'Amount (INR)',
    'Customer / Account',
    'Remarks',
    'AI Confidence',
    ...extraColLabels,
    ...pdfMetaHeaders,
  ];

  const ledgerRows: Array<Array<string | number>> = [baseHeaders];
  for (let i = 0; i < params.entries.length; i++) {
    const row = params.entries[i];
    const extraVals = extraColLabels.map((lbl) => {
      const found = (row.extraFields ?? []).find((ef) => ef.label.trim() === lbl);
      return found?.value ?? '';
    });
    const pdfMetaVals: Array<string | number> = hasPdfPages
      ? [
          row.sourceFileName || params.sourceFileName || '',
          row.sourcePageNumber ?? '',
          row.extractionStatus ||
            (row.confidence === 'High' ? 'Verified' : 'Needs Review'),
        ]
      : [];

    ledgerRows.push([
      row.serialNo || String(i + 1),
      row.date || '',
      row.month || '',
      row.productName || '',
      roundAmount(Number(row.quantity) || 0),
      row.unit || '',
      roundAmount(Number(row.unitPrice) || 0),
      roundAmount(Number(row.totalAmount) || 0),
      row.customerName || '',
      row.remarks || '',
      row.confidence || 'High',
      ...extraVals,
      ...pdfMetaVals,
    ]);
  }

  // Add TOTAL row at bottom of Sheet 1
  const totalRow: Array<string | number> = [
    'TOTAL',
    '',
    '',
    `${summary.rowCount} entries`,
    summary.totalQty,
    '',
    '',
    summary.totalSales,
    '',
    '',
    '',
    ...extraColLabels.map(() => ''),
    ...pdfMetaHeaders.map(() => ''),
  ];
  ledgerRows.push(totalRow);

  const ledgerSheet = XLSX.utils.aoa_to_sheet(sanitizeSpreadsheetRows(ledgerRows));
  ledgerSheet['!cols'] = [
    { wch: 8 },
    { wch: 13 },
    { wch: 10 },
    { wch: 24 },
    { wch: 10 },
    { wch: 9 },
    { wch: 13 },
    { wch: 15 },
    { wch: 24 },
    { wch: 22 },
    { wch: 13 },
    ...extraColLabels.map(() => ({ wch: 16 })),
    ...(hasPdfPages ? [{ wch: 26 }, { wch: 9 }, { wch: 18 }] : []),
  ];
  XLSX.utils.book_append_sheet(wb, ledgerSheet, 'Ledger Entries');

  // Sheet 2: Summary & Totals
  const exportedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const summaryRows: Array<Array<string | number>> = [
    ['PicklePro AI Notebook Digitization — Summary & Totals'],
    ['Register Title', params.registerTitle || 'Handwritten Sales Register'],
    ['Source File', params.sourceFileName || 'Uploaded notebook'],
    ...(hasPdfPages
      ? [
          ['PDF Total Pages', params.totalPages ?? ''],
          ['PDF Processed Pages', params.completedPages ?? ''],
          ['PDF Failed Pages', params.failedPages ?? 0],
        ]
      : []),
    ['Exported At', exportedAt],
    ['Exported By', params.exportedBy || 'Manufacturer Portal'],
    ['Detected Columns', params.detectedColumns.join(', ') || 'Standard Sales Register'],
    [],
    ['Financial & Quantity Totals', 'Value'],
    ['Extracted Line Entries', summary.rowCount],
    ['Calculated Total Quantity', summary.totalQty],
    ['Calculated Total Sales (INR)', summary.totalSales],
    ['Notebook Handwritten Total Qty', params.reportedTotalQty || 'Not detected'],
    ['Notebook Handwritten Total Sales', params.reportedTotalSales || 'Not detected'],
    [],
    ['Breakdown by Pickle Variety', 'Line Count', 'Total Qty', 'Unit', 'Total Sales (INR)'],
    ...summary.byProduct.map((p) => [p.productName, p.lineCount, p.totalQty, p.unit, p.totalSales]),
    [],
    ['Breakdown by Customer / Account', 'Line Count', 'Total Qty', 'Unit', 'Total Sales (INR)'],
    ...summary.byCustomer.map((c) => [c.customerName, c.lineCount, c.totalQty, '', c.totalSales]),
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(sanitizeSpreadsheetRows(summaryRows));
  summarySheet['!cols'] = [
    { wch: 32 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary & Totals');

  const rawBuffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const uint8 = new Uint8Array(rawBuffer);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const slug = (params.registerTitle || 'sales-ledger')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const filename = hasPdfPages
    ? `Notebook_Extraction_${dateStamp}_${slug || 'pdf'}.xlsx`
    : `picklepro-${slug || 'sales-ledger'}-${dateStamp}.xlsx`;

  return {
    buffer: uint8,
    filename,
    sheetNames: ['Ledger Entries', 'Summary & Totals'],
    summary,
  };
}

export function downloadNotebookExcelFile(params: BuildNotebookWorkbookParams): {
  ok: boolean;
  filename?: string;
  error?: string;
} {
  try {
    if (!params.entries || params.entries.length === 0) {
      return { ok: false, error: 'Extract or add at least one ledger row before exporting Excel.' };
    }
    const { buffer, filename } = buildNotebookWorkbookBuffer(params);

    if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
      const arrayBuf = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
      const blob = new Blob([arrayBuf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true, filename };
    }

    return {
      ok: false,
      error: 'Direct browser download requires web view. Run this export inside the web portal.',
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to build Excel workbook.' };
  }
}
