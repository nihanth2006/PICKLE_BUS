import {
  CustomerOrder,
  CustomerProduct,
  FinishedBatchInventoryLot,
  FinishedGoodSku,
  ManufacturerInventoryLot,
  NotebookDigitizationRecord,
  NotebookExtractedEntry,
  PickleRecipe,
  ProductionBatch,
  SupplierOrder,
} from '@/types';
import {
  evaluateLotEligibility,
  getRemainingJarsInLot,
  getTodayIsoDate,
  parseJarGrams,
  roundQty,
} from '@/services/productionBatchEngine';

export type ForecastConfidence = 'High' | 'Medium' | 'Low' | 'Insufficient Data';

export interface NormalizedSalesLine {
  id: string;
  sourceType: 'approved_notebook' | 'customer_shop';
  sourceRecordId: string;
  sourceTitle: string;
  sourceFileName?: string;
  approvedBy?: string;
  approvedAt?: string;
  isoDate: string;
  monthKey: string;
  monthLabel: string;
  productId: string;
  canonicalProductName: string;
  originalProductName: string;
  originalQty: number;
  originalUnit: string;
  normalizedKg: number;
  conversionNote: string;
  unitPrice: number;
  totalAmount: number;
  customerName: string;
}

export interface MonthlySalesBucket {
  monthKey: string;
  monthLabel: string;
  notebookKg: number;
  shopKg: number;
  totalKg: number;
  notebookSalesInr: number;
  shopSalesInr: number;
  totalSalesInr: number;
  lineCount: number;
}

export interface RawMaterialRequirementLine {
  ingredientName: string;
  unit: string;
  requiredQty: number;
  availableLotQty: number;
  incomingPoQty: number;
  shortfallQty: number;
  isOptional: boolean;
}

export interface ProductDemandForecast {
  productId: string;
  productName: string;
  approvedRecipeId: string | null;
  approvedRecipeName: string | null;
  approvedRecipeVersion: string | null;
  historicalMonthsCount: number;
  earliestSaleDate: string | null;
  latestSaleDate: string | null;
  notebookRowsCount: number;
  shopOrderLinesCount: number;
  historicalNotebookKg: number;
  historicalShopKg: number;
  historicalTotalKg: number;
  historicalTotalSalesInr: number;
  monthlyHistory: { monthKey: string; monthLabel: string; totalKg: number; totalSalesInr: number }[];
  forecastMonth1Key: string;
  forecastMonth1Label: string;
  forecastMonth1Kg: number;
  forecastMonth2Key: string;
  forecastMonth2Label: string;
  forecastMonth2Kg: number;
  twoMonthForecastKg: number;
  forecastMethod: string;
  forecastMethodDetail: string;
  confidence: ForecastConfidence;
  confidenceScore: number;
  availableInventoryKg: number;
  pendingOrdersKg: number;
  confirmedIncomingStockKg: number;
  safetyStockKg: number;
  grossRequirementKg: number;
  netRecommendedProductionKg: number;
  rawMaterialRequirements: RawMaterialRequirementLine[];
}

export interface DeduplicationReport {
  approvedNotebooksEvaluated: number;
  unapprovedNotebooksExcluded: number;
  duplicateNotebooksSkipped: number;
  duplicateNotebookRowsSkipped: number;
  crossSourceOverlapsSkipped: number;
  cancelledOrReturnedOrdersExcluded: number;
  validCombinedSalesLines: number;
  auditNotes: string[];
}

export interface DemandForecastSummary {
  generatedAt: string;
  safetyStockPct: number;
  forecastMonth1Key: string;
  forecastMonth1Label: string;
  forecastMonth2Key: string;
  forecastMonth2Label: string;
  earliestHistoricalDate: string | null;
  latestHistoricalDate: string | null;
  historicalMonthsSpan: number;
  totalHistoricalNotebookKg: number;
  totalHistoricalShopKg: number;
  totalHistoricalKg: number;
  totalHistoricalSalesInr: number;
  totalTwoMonthForecastKg: number;
  totalNetRecommendedProductionKg: number;
  monthlyBreakdown: MonthlySalesBucket[];
  productForecasts: ProductDemandForecast[];
  normalizedLines: NormalizedSalesLine[];
  deduplication: DeduplicationReport;
  approvedSourcesUsed: Array<{
    id: string;
    title: string;
    sourceFileName: string;
    confirmedBy: string;
    approvedBy: string;
    approvedAt: string;
    rowsUsed: number;
    totalKg: number;
    totalSalesInr: number;
  }>;
  excludedUnapprovedSources: Array<{
    id: string;
    title: string;
    approvalStatus: string;
    rowCount: number;
  }>;
}

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_INDEX_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES_SHORT[m - 1]} ${y}`;
}

export function addMonthsToMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m ? m - 1 : 0) + delta, 1));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

export function enumerateContiguousMonths(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  let cursor = startKey;
  let guard = 0;
  while (cursor <= endKey && guard < 120) {
    out.push(cursor);
    cursor = addMonthsToMonthKey(cursor, 1);
    guard += 1;
  }
  return out;
}

export function parseFlexibleDateToIso(
  rawDate: string | undefined,
  rawMonth: string | undefined,
  fallbackIsoDate: string
): { isoDate: string; monthKey: string; monthLabel: string } {
  const fallbackYear = Number(fallbackIsoDate.slice(0, 4)) || 2026;
  const fallbackMonth = Number(fallbackIsoDate.slice(5, 7)) || 1;
  const trimmed = (rawDate ?? '').trim();

  // 1. ISO YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Math.min(12, Math.max(1, Number(isoMatch[2])));
    const d = Math.min(31, Math.max(1, Number(isoMatch[3])));
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    const mk = iso.slice(0, 7);
    return { isoDate: iso, monthKey: mk, monthLabel: formatMonthLabel(mk) };
  }

  // 2. DD-MM-YYYY or DD/MM/YYYY or DD-MM-YY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})$/);
  if (dmyMatch) {
    const d = Math.min(31, Math.max(1, Number(dmyMatch[1])));
    const m = Math.min(12, Math.max(1, Number(dmyMatch[2])));
    let y = Number(dmyMatch[3]);
    if (y < 100) y += 2000;
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    const mk = iso.slice(0, 7);
    return { isoDate: iso, monthKey: mk, monthLabel: formatMonthLabel(mk) };
  }

  // 3. "16 Jun 2026" or "24 May 2026"
  const dMonYMatch = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{2,4})$/);
  if (dMonYMatch) {
    const d = Math.min(31, Math.max(1, Number(dMonYMatch[1])));
    const mIdx = MONTH_INDEX_MAP[dMonYMatch[2].toLowerCase()];
    let y = Number(dMonYMatch[3]);
    if (y < 100) y += 2000;
    if (mIdx !== undefined) {
      const iso = `${y}-${pad2(mIdx + 1)}-${pad2(d)}`;
      const mk = iso.slice(0, 7);
      return { isoDate: iso, monthKey: mk, monthLabel: formatMonthLabel(mk) };
    }
  }

  // 4. "Jun 16, 2026"
  const monDYMatch = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{2,4})$/);
  if (monDYMatch) {
    const mIdx = MONTH_INDEX_MAP[monDYMatch[1].toLowerCase()];
    const d = Math.min(31, Math.max(1, Number(monDYMatch[2])));
    let y = Number(monDYMatch[3]);
    if (y < 100) y += 2000;
    if (mIdx !== undefined) {
      const iso = `${y}-${pad2(mIdx + 1)}-${pad2(d)}`;
      const mk = iso.slice(0, 7);
      return { isoDate: iso, monthKey: mk, monthLabel: formatMonthLabel(mk) };
    }
  }

  // 5. Month column fallback ("Jun", "June", "Jan 2026")
  const monthClean = (rawMonth ?? '').trim().toLowerCase();
  if (monthClean) {
    const parts = monthClean.split(/[\s-]+/);
    const mIdx = MONTH_INDEX_MAP[parts[0]];
    const yr = parts[1] && /^\d{4}$/.test(parts[1]) ? Number(parts[1]) : fallbackYear;
    if (mIdx !== undefined) {
      const mk = `${yr}-${pad2(mIdx + 1)}`;
      return { isoDate: `${mk}-01`, monthKey: mk, monthLabel: formatMonthLabel(mk) };
    }
  }

  const mk = `${fallbackYear}-${pad2(fallbackMonth)}`;
  return {
    isoDate: fallbackIsoDate.slice(0, 10) || `${mk}-01`,
    monthKey: mk,
    monthLabel: formatMonthLabel(mk),
  };
}

function normalizeTextKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(\d+\s*(g|gm|gms|kg|kgs|ml|l|ltr|jar|jars|pack|packs))\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const PRODUCT_ALIAS_RULES: Array<{ keywords: string[]; productId: string; canonicalName: string }> = [
  { keywords: ['avakaya', 'mango pickle', 'andhra avakaya', 'cut mango'], productId: 'prod-avakaya', canonicalName: 'Avakaya Mango Pickle' },
  { keywords: ['magaya'], productId: 'prod-magaya', canonicalName: 'Magaya Pickle' },
  { keywords: ['sweet mango'], productId: 'prod-sweet-mango', canonicalName: 'Sweet Mango Pickle' },
  { keywords: ['mango thokku'], productId: 'prod-mango-thokku', canonicalName: 'Mango Thokku' },
  { keywords: ['lemon', 'nimbu'], productId: 'prod-lemon', canonicalName: 'Classic Lemon Pickle' },
  { keywords: ['gongura'], productId: 'prod-gongura', canonicalName: 'Gongura Pickle' },
  { keywords: ['green chilli', 'green chili', 'mirchi'], productId: 'prod-green-chilli', canonicalName: 'Green Chilli Pickle' },
  { keywords: ['tomato'], productId: 'prod-andhra-tomato', canonicalName: 'Spicy Tomato Pickle' },
  { keywords: ['garlic', 'vellulli'], productId: 'prod-garlic', canonicalName: 'Garlic Pickle' },
  { keywords: ['mixed veg', 'mixed vegetable'], productId: 'prod-mixed-veg', canonicalName: 'Mixed Veg Pickle' },
  { keywords: ['amla', 'usirikaya', 'gooseberry'], productId: 'prod-amla', canonicalName: 'Amla Pickle' },
  { keywords: ['ginger', 'allam'], productId: 'prod-ginger', canonicalName: 'Ginger Pickle' },
];

export function resolveCanonicalProduct(
  rawProductName: string,
  customerProducts: CustomerProduct[],
  pickleRecipes: PickleRecipe[]
): {
  productId: string;
  canonicalName: string;
  defaultPackGrams: number;
  approvedRecipe: PickleRecipe | null;
} {
  const cleaned = normalizeTextKey(rawProductName);
  const approvedRecipes = pickleRecipes.filter((r) => r.approvalStatus === 'Approved');

  // 1. Direct match against recipes (Approved first, then any recipe)
  const recipeMatch =
    approvedRecipes.find((r) => {
      const rk = normalizeTextKey(r.productName);
      return rk === cleaned || rk.includes(cleaned) || cleaned.includes(rk);
    }) ??
    pickleRecipes.find((r) => {
      const rk = normalizeTextKey(r.productName);
      return rk === cleaned || rk.includes(cleaned) || cleaned.includes(rk);
    });

  if (recipeMatch) {
    const prod = customerProducts.find((p) => p.id === recipeMatch.productId);
    const approved =
      recipeMatch.approvalStatus === 'Approved'
        ? recipeMatch
        : approvedRecipes.find((r) => r.productId === recipeMatch.productId) ?? null;
    return {
      productId: recipeMatch.productId,
      canonicalName: recipeMatch.productName,
      defaultPackGrams: parseJarGrams(recipeMatch.defaultPackaging?.jarSize || prod?.weightLabel || '500 g'),
      approvedRecipe: approved,
    };
  }

  // 2. Alias match for common handwritten register naming ("Mango Pickle (500g)", "Tomato Pickle")
  const alias = PRODUCT_ALIAS_RULES.find((rule) =>
    rule.keywords.some((kw) => cleaned === kw || cleaned.includes(kw))
  );
  if (alias) {
    const approved =
      approvedRecipes.find((r) => r.productId === alias.productId) ?? null;
    const prod = customerProducts.find((p) => p.id === alias.productId);
    return {
      productId: alias.productId,
      canonicalName: approved?.productName ?? alias.canonicalName,
      defaultPackGrams: parseJarGrams(approved?.defaultPackaging?.jarSize || prod?.weightLabel || '500 g'),
      approvedRecipe: approved,
    };
  }

  // 3. Customer catalog fuzzy match
  const catProd = customerProducts.find((p) => {
    const pk = normalizeTextKey(p.name);
    return pk === cleaned || pk.includes(cleaned) || cleaned.includes(pk);
  });
  if (catProd) {
    const approved = approvedRecipes.find((r) => r.productId === catProd.id) ?? null;
    return {
      productId: catProd.id,
      canonicalName: approved?.productName ?? catProd.name,
      defaultPackGrams: parseJarGrams(catProd.weightLabel || '500 g'),
      approvedRecipe: approved,
    };
  }

  const fallbackName = rawProductName.replace(/\([^)]*\)/g, '').trim() || 'Unspecified Pickle';
  return {
    productId: `custom-${cleaned.replace(/\s+/g, '-') || 'pickle'}`,
    canonicalName: fallbackName,
    defaultPackGrams: 500,
    approvedRecipe: null,
  };
}

function extractPackGramsFromText(text: string): number | null {
  const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs)\b/i);
  if (kgMatch) {
    return Math.round(Number(kgMatch[1]) * 1000);
  }
  const gMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams)\b/i);
  if (gMatch) {
    return Math.round(Number(gMatch[1]));
  }
  const mlMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:ml)\b/i);
  if (mlMatch) {
    return Math.round(Number(mlMatch[1]));
  }
  const lMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:l|ltr|litre|liter)\b/i);
  if (lMatch) {
    return Math.round(Number(lMatch[1]) * 1000);
  }
  return null;
}

export function convertQuantityToKg(
  quantity: number,
  unit: string,
  productNameOrSizeLabel: string,
  fallbackPackGrams: number = 500
): { quantityKg: number; conversionNote: string; packGramsUsed: number } {
  const safeQty = Math.max(0, Number(quantity) || 0);
  const u = (unit || '').trim().toLowerCase();

  if (u === 'kg' || u === 'kgs' || u === 'kilogram' || u === 'kilograms') {
    return {
      quantityKg: roundQty(safeQty),
      conversionNote: `${safeQty} kg (native kg)`,
      packGramsUsed: 1000,
    };
  }
  if (u === 'g' || u === 'gm' || u === 'gms' || u === 'gram' || u === 'grams') {
    const kg = roundQty(safeQty / 1000);
    return {
      quantityKg: kg,
      conversionNote: `${safeQty} g ÷ 1000 = ${kg} kg`,
      packGramsUsed: 1,
    };
  }
  if (u === 'l' || u === 'ltr' || u === 'litre' || u === 'liter' || u === 'litres') {
    return {
      quantityKg: roundQty(safeQty),
      conversionNote: `${safeQty} L ≈ ${roundQty(safeQty)} kg batch equivalent`,
      packGramsUsed: 1000,
    };
  }
  if (u === 'ml') {
    const kg = roundQty(safeQty / 1000);
    return {
      quantityKg: kg,
      conversionNote: `${safeQty} ml ÷ 1000 ≈ ${kg} kg`,
      packGramsUsed: 1,
    };
  }

  // Container / count units: jars, bottles, packs, tins, units, etc.
  const embeddedGrams = extractPackGramsFromText(productNameOrSizeLabel);
  const packGrams = embeddedGrams ?? fallbackPackGrams;
  const kg = roundQty(safeQty * (packGrams / 1000));
  const unitLabel = u || 'jars';
  return {
    quantityKg: kg,
    conversionNote: `${safeQty} ${unitLabel} × ${packGrams} g = ${kg} kg`,
    packGramsUsed: packGrams,
  };
}

export function computeNotebookFingerprint(
  entries: NotebookExtractedEntry[],
  fallbackYearIso: string = getTodayIsoDate()
): string {
  const normalizedRows = entries
    .map((e) => {
      const dt = parseFlexibleDateToIso(e.date, e.month, fallbackYearIso).isoDate;
      const prod = normalizeTextKey(e.productName);
      const cust = normalizeTextKey(e.customerName);
      return `${dt}|${prod}|${Number(e.quantity) || 0}|${(e.unit || '').toLowerCase()}|${Math.round(Number(e.totalAmount) || 0)}|${cust}`;
    })
    .sort();
  return normalizedRows.join(';;');
}

function buildRowSignature(
  isoDate: string,
  productId: string,
  normalizedKg: number,
  totalAmount: number,
  customerName: string
): string {
  const custNorm = normalizeTextKey(customerName) || 'walkin';
  return `${isoDate}|${productId}|${roundQty(normalizedKg)}|${Math.round(totalAmount)}|${custNorm}`;
}

function computeStatisticalForecast(series: number[]): {
  month1Kg: number;
  month2Kg: number;
  method: string;
  methodDetail: string;
  confidence: ForecastConfidence;
  confidenceScore: number;
} {
  const n = series.length;
  if (n === 0 || series.every((v) => v <= 0)) {
    return {
      month1Kg: 0,
      month2Kg: 0,
      method: 'No Historical Data',
      methodDetail: 'No verified sales records found for this product.',
      confidence: 'Insufficient Data',
      confidenceScore: 0,
    };
  }

  if (n === 1) {
    const val = roundQty(series[0]);
    return {
      month1Kg: val,
      month2Kg: val,
      method: 'Single-Month Baseline Run-Rate',
      methodDetail: `1 historical month observed (${val} kg). Carried forward equally for Month +1 and Month +2 until more monthly data accrues.`,
      confidence: 'Low',
      confidenceScore: 45,
    };
  }

  const mean = series.reduce((s, v) => s + v, 0) / n;
  const variance = series.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / n;
  const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;

  if (n === 2) {
    const m1 = series[0];
    const m2 = series[1];
    const wma = 0.6 * m2 + 0.4 * m1;
    const dampedSlope = 0.35 * (m2 - m1);
    const f1 = Math.max(0, roundQty(wma + dampedSlope * 0.5));
    const f2 = Math.max(0, roundQty(wma + dampedSlope));
    const score = Math.round(Math.max(42, Math.min(76, 78 - cv * 40)));
    return {
      month1Kg: f1,
      month2Kg: f2,
      method: '2-Month Weighted Moving Average + Damped Trend',
      methodDetail: `Weights 60% latest month (${m2} kg) & 40% prior month (${m1} kg) with damped momentum (0.35×Δ). CV ${(cv * 100).toFixed(0)}%.`,
      confidence: cv <= 0.35 ? 'Medium' : 'Low',
      confidenceScore: score,
    };
  }

  // 3+ months: Ordinary Least Squares Linear Trend blended with 3-Month Weighted Moving Average
  const xMean = (n - 1) / 2;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (series[i] - mean);
    den += (i - xMean) * (i - xMean);
  }
  const slope = den > 0 ? num / den : 0;
  const intercept = mean - slope * xMean;

  const wma3 =
    0.5 * series[n - 1] + 0.3 * series[n - 2] + 0.2 * series[n - 3];
  const reg1 = Math.max(0, intercept + slope * n);
  const reg2 = Math.max(0, intercept + slope * (n + 1));

  const f1 = Math.max(0, roundQty(0.5 * reg1 + 0.5 * wma3));
  const f2 = Math.max(0, roundQty(0.55 * reg2 + 0.45 * wma3));

  const score = Math.round(
    Math.max(45, Math.min(94, (n >= 4 ? 90 : 82) - cv * 45))
  );
  const confidence: ForecastConfidence =
    n >= 4 && cv <= 0.25 ? 'High' : cv <= 0.55 ? 'Medium' : 'Low';

  return {
    month1Kg: f1,
    month2Kg: f2,
    method: 'Linear Regression Trend + 3-Month Weighted Moving Average',
    methodDetail: `${n} historical months · OLS slope ${slope >= 0 ? '+' : ''}${slope.toFixed(1)} kg/mo blended with 50/30/20% recent WMA. CV ${(cv * 100).toFixed(0)}%.`,
    confidence,
    confidenceScore: score,
  };
}

function normalizeIngredientUnitQty(qty: number, fromUnit: string, toUnit: string): number {
  const f = fromUnit.trim().toLowerCase();
  const t = toUnit.trim().toLowerCase();
  if (f === t) return qty;
  if (f === 'kg' && t === 'g') return qty * 1000;
  if (f === 'g' && t === 'kg') return qty / 1000;
  if ((f === 'l' || f === 'ltr') && t === 'ml') return qty * 1000;
  if (f === 'ml' && (t === 'l' || t === 'ltr')) return qty / 1000;
  return qty;
}

export function buildDemandForecastReport(params: {
  digitizedNotebooks: NotebookDigitizationRecord[];
  customerOrders: CustomerOrder[];
  customerProducts: CustomerProduct[];
  pickleRecipes: PickleRecipe[];
  inventoryLots: ManufacturerInventoryLot[];
  finishedGoods: FinishedGoodSku[];
  finishedInventoryLots: FinishedBatchInventoryLot[];
  batches: ProductionBatch[];
  supplierOrders: SupplierOrder[];
  safetyStockPct?: number;
  referenceDateIso?: string;
}): DemandForecastSummary {
  const referenceDateIso = params.referenceDateIso ?? getTodayIsoDate();
  const safetyStockPct = Math.max(0, Math.min(0.5, params.safetyStockPct ?? 0.15));

  // Strict approval gate: never admit Pending Approval or Rejected OCR ledgers
  const approvedNotebooks = params.digitizedNotebooks
    .filter((nb) => nb.approvalStatus === 'Approved')
    .slice()
    .sort((a, b) =>
      (a.approvedAt || a.createdAt).localeCompare(b.approvedAt || b.createdAt)
    );

  const excludedUnapprovedSources = params.digitizedNotebooks
    .filter((nb) => nb.approvalStatus !== 'Approved')
    .map((nb) => ({
      id: nb.id,
      title: nb.title,
      approvalStatus: nb.approvalStatus || 'Pending Approval',
      rowCount: nb.entries.length,
    }));

  const seenFingerprints = new Set<string>();
  const seenRowSignatures = new Set<string>();
  const normalizedLines: NormalizedSalesLine[] = [];
  const auditNotes: string[] = [];

  let duplicateNotebooksSkipped = 0;
  let duplicateNotebookRowsSkipped = 0;
  let crossSourceOverlapsSkipped = 0;
  let cancelledOrReturnedOrdersExcluded = 0;

  const approvedSourcesUsed: DemandForecastSummary['approvedSourcesUsed'] = [];

  for (const nb of approvedNotebooks) {
    const fallbackIso = nb.createdAt?.slice(0, 10) || referenceDateIso;
    const fp = nb.sourceFingerprint || computeNotebookFingerprint(nb.entries, fallbackIso);

    if (fp && seenFingerprints.has(fp)) {
      duplicateNotebooksSkipped += 1;
      auditNotes.push(
        `Skipped duplicate approved ledger "${nb.title}" (${nb.sourceFileName}) — identical content fingerprint already imported.`
      );
      continue;
    }
    if (fp) seenFingerprints.add(fp);

    let nbRowsUsed = 0;
    let nbTotalKg = 0;
    let nbTotalSales = 0;

    for (const row of nb.entries) {
      const resolved = resolveCanonicalProduct(
        row.productName,
        params.customerProducts,
        params.pickleRecipes
      );
      const dt = parseFlexibleDateToIso(row.date, row.month, fallbackIso);
      const conv = convertQuantityToKg(
        row.quantity,
        row.unit,
        row.productName,
        resolved.defaultPackGrams
      );
      const amount = Math.max(0, Number(row.totalAmount) || 0);
      const sig = buildRowSignature(
        dt.isoDate,
        resolved.productId,
        conv.quantityKg,
        amount,
        row.customerName
      );

      if (seenRowSignatures.has(sig)) {
        duplicateNotebookRowsSkipped += 1;
        continue;
      }
      seenRowSignatures.add(sig);

      nbRowsUsed += 1;
      nbTotalKg = roundQty(nbTotalKg + conv.quantityKg);
      nbTotalSales = roundQty(nbTotalSales + amount);

      normalizedLines.push({
        id: `nb-${nb.id}-${row.id}`,
        sourceType: 'approved_notebook',
        sourceRecordId: nb.id,
        sourceTitle: nb.title,
        sourceFileName: nb.sourceFileName,
        approvedBy: nb.approvedBy || nb.confirmedBy,
        approvedAt: nb.approvedAt || nb.createdAt,
        isoDate: dt.isoDate,
        monthKey: dt.monthKey,
        monthLabel: dt.monthLabel,
        productId: resolved.productId,
        canonicalProductName: resolved.canonicalName,
        originalProductName: row.productName,
        originalQty: Number(row.quantity) || 0,
        originalUnit: row.unit || 'kg',
        normalizedKg: conv.quantityKg,
        conversionNote: conv.conversionNote,
        unitPrice: Number(row.unitPrice) || 0,
        totalAmount: amount,
        customerName: row.customerName || 'Walk-in / Account',
      });
    }

    approvedSourcesUsed.push({
      id: nb.id,
      title: nb.title,
      sourceFileName: nb.sourceFileName,
      confirmedBy: nb.confirmedBy,
      approvedBy: nb.approvedBy || nb.confirmedBy,
      approvedAt: nb.approvedAt || nb.createdAt,
      rowsUsed: nbRowsUsed,
      totalKg: nbTotalKg,
      totalSalesInr: nbTotalSales,
    });
  }

  // Combine with actual Customer Shop sales & orders
  const pendingOrdersKgByProduct = new Map<string, number>();

  for (const order of params.customerOrders) {
    if (order.status === 'CANCELLED') {
      cancelledOrReturnedOrdersExcluded += 1;
      continue;
    }

    const dt = parseFlexibleDateToIso(order.date, undefined, referenceDateIso);
    const isPendingOrder = order.status !== 'DELIVERED';

    for (let idx = 0; idx < order.items.length; idx++) {
      const item = order.items[idx];
      const resolved = resolveCanonicalProduct(
        item.name,
        params.customerProducts,
        params.pickleRecipes
      );
      const conv = convertQuantityToKg(
        item.quantity,
        'jars',
        item.sizeLabel || item.name,
        resolved.defaultPackGrams
      );
      const lineTotal = roundQty((Number(item.unitPrice) || 0) * (Number(item.quantity) || 0));

      if (isPendingOrder) {
        pendingOrdersKgByProduct.set(
          resolved.productId,
          roundQty((pendingOrdersKgByProduct.get(resolved.productId) ?? 0) + conv.quantityKg)
        );
      }

      // Prevent cross-source overlap if the exact same order was also handwritten in a ledger
      const sigCustomer = buildRowSignature(
        dt.isoDate,
        resolved.productId,
        conv.quantityKg,
        lineTotal,
        order.id
      );
      const sigNameFallback = buildRowSignature(
        dt.isoDate,
        resolved.productId,
        conv.quantityKg,
        lineTotal,
        order.address.split(',')[0] || order.id
      );

      if (seenRowSignatures.has(sigCustomer) || seenRowSignatures.has(sigNameFallback)) {
        crossSourceOverlapsSkipped += 1;
        continue;
      }
      seenRowSignatures.add(sigCustomer);

      normalizedLines.push({
        id: `shop-${order.id}-${item.productId}-${idx}`,
        sourceType: 'customer_shop',
        sourceRecordId: order.id,
        sourceTitle: `Customer Shop Order ${order.id}`,
        isoDate: dt.isoDate,
        monthKey: dt.monthKey,
        monthLabel: dt.monthLabel,
        productId: resolved.productId,
        canonicalProductName: resolved.canonicalName,
        originalProductName: `${item.name} (${item.sizeLabel})`,
        originalQty: Number(item.quantity) || 0,
        originalUnit: 'jars',
        normalizedKg: conv.quantityKg,
        conversionNote: conv.conversionNote,
        unitPrice: Number(item.unitPrice) || 0,
        totalAmount: lineTotal,
        customerName: order.id,
      });
    }
  }

  // Month-wise aggregation
  const monthMap = new Map<string, MonthlySalesBucket>();
  let earliestHistoricalDate: string | null = null;
  let latestHistoricalDate: string | null = null;

  for (const line of normalizedLines) {
    if (!earliestHistoricalDate || line.isoDate < earliestHistoricalDate) {
      earliestHistoricalDate = line.isoDate;
    }
    if (!latestHistoricalDate || line.isoDate > latestHistoricalDate) {
      latestHistoricalDate = line.isoDate;
    }

    const prev = monthMap.get(line.monthKey) ?? {
      monthKey: line.monthKey,
      monthLabel: line.monthLabel,
      notebookKg: 0,
      shopKg: 0,
      totalKg: 0,
      notebookSalesInr: 0,
      shopSalesInr: 0,
      totalSalesInr: 0,
      lineCount: 0,
    };

    if (line.sourceType === 'approved_notebook') {
      prev.notebookKg = roundQty(prev.notebookKg + line.normalizedKg);
      prev.notebookSalesInr = roundQty(prev.notebookSalesInr + line.totalAmount);
    } else {
      prev.shopKg = roundQty(prev.shopKg + line.normalizedKg);
      prev.shopSalesInr = roundQty(prev.shopSalesInr + line.totalAmount);
    }
    prev.totalKg = roundQty(prev.notebookKg + prev.shopKg);
    prev.totalSalesInr = roundQty(prev.notebookSalesInr + prev.shopSalesInr);
    prev.lineCount += 1;
    monthMap.set(line.monthKey, prev);
  }

  const monthlyBreakdown = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  // Determine the next 2 calendar months cleanly
  const currentMonthKey = referenceDateIso.slice(0, 7);
  const latestDataMonthKey =
    monthlyBreakdown.length > 0
      ? monthlyBreakdown[monthlyBreakdown.length - 1].monthKey
      : currentMonthKey;
  const anchorMonthKey =
    latestDataMonthKey > currentMonthKey ? latestDataMonthKey : currentMonthKey;

  const forecastMonth1Key = addMonthsToMonthKey(anchorMonthKey, 1);
  const forecastMonth1Label = formatMonthLabel(forecastMonth1Key);
  const forecastMonth2Key = addMonthsToMonthKey(anchorMonthKey, 2);
  const forecastMonth2Label = formatMonthLabel(forecastMonth2Key);

  // Available finished inventory per productId (prefer released finishedInventoryLots, fallback to finishedGoods without double counting)
  const finishedLotKgByProduct = new Map<string, number>();
  const productsWithManagedLots = new Set<string>();

  for (const lot of params.finishedInventoryLots) {
    productsWithManagedLots.add(lot.productId);
    if (lot.status === 'Released' || lot.status === 'Published') {
      const remJars = getRemainingJarsInLot(lot);
      const kg = roundQty((remJars * parseJarGrams(lot.jarSize)) / 1000);
      finishedLotKgByProduct.set(
        lot.productId,
        roundQty((finishedLotKgByProduct.get(lot.productId) ?? 0) + kg)
      );
    }
  }

  for (const fg of params.finishedGoods) {
    const resolved = resolveCanonicalProduct(
      fg.name,
      params.customerProducts,
      params.pickleRecipes
    );
    if (productsWithManagedLots.has(resolved.productId)) continue;
    const unreservedJars = Math.max(0, (fg.inStockJars || 0) - (fg.reservedJars || 0));
    const kg = roundQty((unreservedJars * parseJarGrams(fg.jarSize)) / 1000);
    finishedLotKgByProduct.set(
      resolved.productId,
      roundQty((finishedLotKgByProduct.get(resolved.productId) ?? 0) + kg)
    );
  }

  // Confirmed incoming finished stock from active production batches
  const incomingBatchKgByProduct = new Map<string, number>();
  for (const batch of params.batches) {
    if (
      batch.status === 'PLANNED' ||
      batch.status === 'IN PROGRESS' ||
      batch.status === 'QUALITY REVIEW' ||
      batch.status === 'AWAITING APPROVAL'
    ) {
      const resolved = resolveCanonicalProduct(
        batch.productName,
        params.customerProducts,
        params.pickleRecipes
      );
      const pid = batch.productId || resolved.productId;
      incomingBatchKgByProduct.set(
        pid,
        roundQty((incomingBatchKgByProduct.get(pid) ?? 0) + (Number(batch.targetKg) || 0))
      );
    }
  }

  // Group sales lines by canonical product
  const linesByProduct = new Map<string, NormalizedSalesLine[]>();
  for (const line of normalizedLines) {
    const arr = linesByProduct.get(line.productId) ?? [];
    arr.push(line);
    linesByProduct.set(line.productId, arr);
  }

  // Ensure products with pending orders also appear even if no past sales
  for (const pid of pendingOrdersKgByProduct.keys()) {
    if (!linesByProduct.has(pid)) {
      linesByProduct.set(pid, []);
    }
  }

  const productForecasts: ProductDemandForecast[] = [];

  for (const [productId, pLines] of linesByProduct.entries()) {
    const sampleName =
      pLines[0]?.canonicalProductName ??
      params.pickleRecipes.find((r) => r.productId === productId)?.productName ??
      params.customerProducts.find((p) => p.id === productId)?.name ??
      productId;
    const resolved = resolveCanonicalProduct(
      sampleName,
      params.customerProducts,
      params.pickleRecipes
    );

    const pMonthMap = new Map<string, { totalKg: number; totalSalesInr: number }>();
    let earliestSaleDate: string | null = null;
    let latestSaleDate: string | null = null;
    let notebookRowsCount = 0;
    let shopOrderLinesCount = 0;
    let historicalNotebookKg = 0;
    let historicalShopKg = 0;
    let historicalTotalSalesInr = 0;

    for (const l of pLines) {
      if (!earliestSaleDate || l.isoDate < earliestSaleDate) earliestSaleDate = l.isoDate;
      if (!latestSaleDate || l.isoDate > latestSaleDate) latestSaleDate = l.isoDate;

      if (l.sourceType === 'approved_notebook') {
        notebookRowsCount += 1;
        historicalNotebookKg = roundQty(historicalNotebookKg + l.normalizedKg);
      } else {
        shopOrderLinesCount += 1;
        historicalShopKg = roundQty(historicalShopKg + l.normalizedKg);
      }
      historicalTotalSalesInr = roundQty(historicalTotalSalesInr + l.totalAmount);

      const mPrev = pMonthMap.get(l.monthKey) ?? { totalKg: 0, totalSalesInr: 0 };
      mPrev.totalKg = roundQty(mPrev.totalKg + l.normalizedKg);
      mPrev.totalSalesInr = roundQty(mPrev.totalSalesInr + l.totalAmount);
      pMonthMap.set(l.monthKey, mPrev);
    }

    const activeMonthKeys = Array.from(pMonthMap.keys()).sort();
    const contiguousKeys =
      activeMonthKeys.length >= 2
        ? enumerateContiguousMonths(
            activeMonthKeys[0],
            activeMonthKeys[activeMonthKeys.length - 1]
          )
        : activeMonthKeys;

    const monthlyHistory = contiguousKeys.map((mk) => ({
      monthKey: mk,
      monthLabel: formatMonthLabel(mk),
      totalKg: pMonthMap.get(mk)?.totalKg ?? 0,
      totalSalesInr: pMonthMap.get(mk)?.totalSalesInr ?? 0,
    }));

    const stats = computeStatisticalForecast(monthlyHistory.map((m) => m.totalKg));
    const twoMonthForecastKg = roundQty(stats.month1Kg + stats.month2Kg);
    const availableInventoryKg = finishedLotKgByProduct.get(productId) ?? 0;
    const pendingOrdersKg = pendingOrdersKgByProduct.get(productId) ?? 0;
    const confirmedIncomingStockKg = incomingBatchKgByProduct.get(productId) ?? 0;
    const safetyStockKg =
      twoMonthForecastKg > 0 ? roundQty(twoMonthForecastKg * safetyStockPct) : 0;
    const grossRequirementKg = roundQty(
      twoMonthForecastKg + pendingOrdersKg + safetyStockKg
    );
    const netRecommendedProductionKg = Math.max(
      0,
      roundQty(grossRequirementKg - availableInventoryKg - confirmedIncomingStockKg)
    );

    const rawMaterialRequirements: RawMaterialRequirementLine[] = [];
    if (resolved.approvedRecipe && netRecommendedProductionKg > 0) {
      const scale =
        resolved.approvedRecipe.baseYieldKg > 0
          ? netRecommendedProductionKg / resolved.approvedRecipe.baseYieldKg
          : 1;

      for (const ing of resolved.approvedRecipe.ingredients) {
        const reqQty = roundQty(ing.quantity * scale);
        const ingKey = ing.ingredientName.trim().toLowerCase();

        // Available eligible raw-material lot qty
        const availLotQty = roundQty(
          params.inventoryLots
            .filter((lot) => {
              const lk = lot.materialName.trim().toLowerCase();
              const matches = lk === ingKey || lk.includes(ingKey) || ingKey.includes(lk);
              return matches && evaluateLotEligibility(lot, referenceDateIso).eligible;
            })
            .reduce(
              (sum, lot) =>
                sum +
                normalizeIngredientUnitQty(lot.availableQty, lot.unit, ing.unit),
              0
            )
        );

        // Confirmed incoming FPO POs
        const incomingPoQty = roundQty(
          params.supplierOrders
            .filter((po) => {
              const pk = po.ingredientName.trim().toLowerCase();
              const matches = pk === ingKey || pk.includes(ingKey) || ingKey.includes(pk);
              const inFlight =
                po.status === 'CONFIRMED' ||
                po.status === 'PREPARING' ||
                po.status === 'DISPATCHED';
              return matches && inFlight;
            })
            .reduce(
              (sum, po) =>
                sum + normalizeIngredientUnitQty(po.quantityKg, 'kg', ing.unit),
              0
            )
        );

        const shortfallQty = Math.max(
          0,
          roundQty(reqQty - availLotQty - incomingPoQty)
        );

        rawMaterialRequirements.push({
          ingredientName: ing.ingredientName,
          unit: ing.unit,
          requiredQty: reqQty,
          availableLotQty: availLotQty,
          incomingPoQty,
          shortfallQty,
          isOptional: ing.isOptional,
        });
      }
    }

    productForecasts.push({
      productId,
      productName: resolved.canonicalName,
      approvedRecipeId: resolved.approvedRecipe?.id ?? null,
      approvedRecipeName: resolved.approvedRecipe?.recipeName ?? null,
      approvedRecipeVersion: resolved.approvedRecipe?.version ?? null,
      historicalMonthsCount: activeMonthKeys.length,
      earliestSaleDate,
      latestSaleDate,
      notebookRowsCount,
      shopOrderLinesCount,
      historicalNotebookKg,
      historicalShopKg,
      historicalTotalKg: roundQty(historicalNotebookKg + historicalShopKg),
      historicalTotalSalesInr,
      monthlyHistory,
      forecastMonth1Key,
      forecastMonth1Label,
      forecastMonth1Kg: stats.month1Kg,
      forecastMonth2Key,
      forecastMonth2Label,
      forecastMonth2Kg: stats.month2Kg,
      twoMonthForecastKg,
      forecastMethod: stats.method,
      forecastMethodDetail: stats.methodDetail,
      confidence: stats.confidence,
      confidenceScore: stats.confidenceScore,
      availableInventoryKg,
      pendingOrdersKg,
      confirmedIncomingStockKg,
      safetyStockKg,
      grossRequirementKg,
      netRecommendedProductionKg,
      rawMaterialRequirements,
    });
  }

  productForecasts.sort(
    (a, b) =>
      b.netRecommendedProductionKg - a.netRecommendedProductionKg ||
      b.twoMonthForecastKg - a.twoMonthForecastKg
  );

  const totalHistoricalNotebookKg = roundQty(
    monthlyBreakdown.reduce((s, m) => s + m.notebookKg, 0)
  );
  const totalHistoricalShopKg = roundQty(
    monthlyBreakdown.reduce((s, m) => s + m.shopKg, 0)
  );
  const totalHistoricalKg = roundQty(totalHistoricalNotebookKg + totalHistoricalShopKg);
  const totalHistoricalSalesInr = roundQty(
    monthlyBreakdown.reduce((s, m) => s + m.totalSalesInr, 0)
  );
  const totalTwoMonthForecastKg = roundQty(
    productForecasts.reduce((s, p) => s + p.twoMonthForecastKg, 0)
  );
  const totalNetRecommendedProductionKg = roundQty(
    productForecasts.reduce((s, p) => s + p.netRecommendedProductionKg, 0)
  );

  if (excludedUnapprovedSources.length > 0) {
    auditNotes.push(
      `Excluded ${excludedUnapprovedSources.length} unapproved/pending OCR ledger(s) from forecast calculations.`
    );
  }
  if (duplicateNotebookRowsSkipped > 0) {
    auditNotes.push(
      `Prevented ${duplicateNotebookRowsSkipped} duplicate handwritten ledger row(s) from double-counting.`
    );
  }
  if (crossSourceOverlapsSkipped > 0) {
    auditNotes.push(
      `Deduplicated ${crossSourceOverlapsSkipped} overlapping Customer Shop order line(s) already captured in approved ledgers.`
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    safetyStockPct,
    forecastMonth1Key,
    forecastMonth1Label,
    forecastMonth2Key,
    forecastMonth2Label,
    earliestHistoricalDate,
    latestHistoricalDate,
    historicalMonthsSpan: monthlyBreakdown.length,
    totalHistoricalNotebookKg,
    totalHistoricalShopKg,
    totalHistoricalKg,
    totalHistoricalSalesInr,
    totalTwoMonthForecastKg,
    totalNetRecommendedProductionKg,
    monthlyBreakdown,
    productForecasts,
    normalizedLines,
    deduplication: {
      approvedNotebooksEvaluated: approvedNotebooks.length,
      unapprovedNotebooksExcluded: excludedUnapprovedSources.length,
      duplicateNotebooksSkipped,
      duplicateNotebookRowsSkipped,
      crossSourceOverlapsSkipped,
      cancelledOrReturnedOrdersExcluded,
      validCombinedSalesLines: normalizedLines.length,
      auditNotes,
    },
    approvedSourcesUsed,
    excludedUnapprovedSources,
  };
}
