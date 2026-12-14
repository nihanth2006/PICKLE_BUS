export interface NormalizedExtraField {
  label: string;
  value: string;
}

export interface NormalizedOcrEntry {
  id: string;
  serialNo: string;
  date: string;
  month: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  totalAmount: number;
  customerName: string;
  remarks: string;
  confidence: 'High' | 'Medium' | 'Low';
  extraFields: NormalizedExtraField[];
}

export interface NormalizedOcrPayload {
  ok: true;
  fileName: string;
  registerTitle: string;
  detectedColumns: string[];
  reportedTotalQty: string;
  reportedTotalSales: string;
  notes: string;
  entries: NormalizedOcrEntry[];
}

const DEFAULT_COLUMNS = [
  'S.No',
  'Date',
  'Month',
  'Pickle Name',
  'Qty',
  'Unit',
  'Price (₹)',
  'Amount (₹)',
  'Customer/Account',
];

/**
 * Maps upstream / application error codes to HTTP status codes that will NOT be
 * intercepted and replaced with HTML error pages by reverse proxies (e.g., nginx
 * error_page rules on 403, 502, 503, 504).
 */
export function toProxySafeApiErrorStatus(status: number): number {
  if (status === 403) return 401;
  if (status === 502 || status === 503 || status === 504) return 500;
  if (status >= 400 && status < 600) return status;
  return 500;
}

/**
 * Extracts and parses a JSON object from Gemini text output, tolerating
 * optional markdown code fences or surrounding whitespace.
 */
export function parseGeminiJsonText(rawText: string): Record<string, any> | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(withoutFences);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    const firstBrace = withoutFences.indexOf('{');
    const lastBrace = withoutFences.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(withoutFences.slice(firstBrace, lastBrace + 1));
        return sliced && typeof sliced === 'object' ? sliced : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function normalizeNotebookOcrPayload(
  parsed: Record<string, any>,
  fileName: string,
  nowMs: number = Date.now()
): NormalizedOcrPayload {
  const entries: NormalizedOcrEntry[] = Array.isArray(parsed?.entries)
    ? parsed.entries.map((row: any, idx: number) => {
        const qty = Math.max(0, Number(row?.quantity) || 0);
        const rate = Math.max(0, Number(row?.unitPrice) || 0);
        const rawTotal = Number(row?.totalAmount);
        const total =
          row?.totalAmount !== undefined &&
          row?.totalAmount !== null &&
          row?.totalAmount !== '' &&
          !Number.isNaN(rawTotal) &&
          rawTotal >= 0
            ? rawTotal
            : Math.round(qty * rate * 100) / 100;
        const conf: 'High' | 'Medium' | 'Low' =
          row?.confidence === 'Low' || row?.confidence === 'Medium' ? row.confidence : 'High';

        return {
          id: `ocr-${nowMs}-${idx + 1}`,
          serialNo: String(row?.serialNo ?? idx + 1),
          date: String(row?.date ?? ''),
          month: String(row?.month ?? ''),
          productName: String(row?.productName ?? 'Pickle Item').trim() || 'Pickle Item',
          quantity: qty,
          unit: String(row?.unit ?? 'kg').trim() || 'kg',
          unitPrice: rate,
          totalAmount: total,
          customerName:
            String(row?.customerName ?? 'Walk-in / Account').trim() || 'Walk-in / Account',
          remarks: String(row?.remarks ?? '').trim(),
          confidence: conf,
          extraFields: Array.isArray(row?.extraFields)
            ? row.extraFields
                .filter((ef: any) => ef && typeof ef.label === 'string')
                .map((ef: any) => ({
                  label: String(ef.label).trim(),
                  value: String(ef.value ?? '').trim(),
                }))
            : [],
        };
      })
    : [];

  return {
    ok: true,
    fileName,
    registerTitle: String(parsed?.registerTitle ?? 'Handwritten Sales Register').trim(),
    detectedColumns:
      Array.isArray(parsed?.detectedColumns) && parsed.detectedColumns.length > 0
        ? parsed.detectedColumns.map((c: any) => String(c))
        : [...DEFAULT_COLUMNS],
    reportedTotalQty: String(parsed?.reportedTotalQty ?? '').trim(),
    reportedTotalSales: String(parsed?.reportedTotalSales ?? '').trim(),
    notes: String(parsed?.notes ?? '').trim(),
    entries,
  };
}

export function classifyNonJsonOcrResponse(rawBody: string, status: number): string {
  const lower = (rawBody || '').toLowerCase();
  if (lower.includes('starting server') || lower.includes('warmup')) {
    return 'The OCR service was temporarily unavailable or restarting. Please ensure GEMINI_API_KEY is set in Settings > Secrets and try again.';
  }
  if (lower.includes('forbidden') || lower.includes('access denied')) {
    return 'Access to the OCR endpoint was denied. Please sign in with a Manufacturer or Admin account and try again.';
  }
  return `OCR endpoint returned an unexpected non-JSON response (HTTP ${status}). Please refresh the page and retry.`;
}
