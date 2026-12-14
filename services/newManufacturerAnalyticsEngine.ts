// Pure, deterministic Manufacturer Production, Procurement & Inventory Analytics Engine.
// Enforces strict stage separation: raw material procurement, raw material inventory,
// production input, finished pickle output, and finished goods inventory are NEVER
// summed together as if they were the same pool.

export type AnalyticsDatePreset = 'today' | '7d' | '30d' | '3m' | '6m' | 'all' | 'custom';

export interface AnalyticsDateRange {
  preset: AnalyticsDatePreset;
  fromIso: string | null;
  toIso: string | null;
  label: string;
}

export interface AnalyticsRawDataset {
  requirements: any[];
  purchaseOrders: any[];
  materialReceipts: any[];
  inventoryLots: any[];
  rawLedger: any[];
  productionBatches: any[];
  preservationRecords: any[];
  finishedLots: any[];
  qualityChecks?: any[];
  customerProducts: any[];
  recipes?: Array<{
    id?: string;
    productId?: string;
    productName?: string;
    recipeName?: string;
    version?: string;
    defaultCuringDays?: number;
  }>;
  now?: Date;
}

export interface ProcurementKpi {
  totalOrderedKg: number;
  supplierAcceptedKg: number;
  dispatchedKg: number;
  inTransitKg: number;
  receivedKg: number;
  pendingDeliveryKg: number;
  activeOrderCount: number;
  nonKgVolumeLiters: number;
}

export interface RawInventoryKpi {
  totalAcceptedKg: number;
  reservedKg: number;
  availableKg: number;
  consumedKg: number;
  rejectedKg: number;
  lowStockIngredientCount: number;
  zeroStockIngredientCount: number;
  nonKgAvailableLiters: number;
}

export interface ProductionKpi {
  activeBatchesCount: number;
  plannedProductionKg: number;
  actualProductionOutputKg: number;
  rawMaterialsConsumedKg: number;
  productionInProgressKg: number;
  completedBatchesCount: number;
}

export interface PreservationKpi {
  totalUnderPreservation: number;
  quantityMaturingKg: number;
  maturationCompletedKg: number;
  maturationPendingKg: number;
  overdueBatchesCount: number;
}

export interface QualityCheckKpi {
  awaitingInspectionKg: number;
  qaApprovedKg: number;
  rejectedKg: number;
  onHoldKg: number;
  awaitingBatchesCount: number;
  approvedBatchesCount: number;
}

export interface FinishedGoodsKpi {
  totalQaApprovedKg: number;
  saleableStockKg: number;
  reservedForOrdersKg: number;
  soldStockKg: number;
  outOfStockProductCount: number;
  lowStockProductCount: number;
  awaitingReleaseKg: number;
  totalCatalogProducts: number;
}

export interface PipelineStageMetric {
  id: string;
  stepNumber: number;
  title: string;
  weightClass: 'RAW_MATERIAL' | 'FINISHED_PICKLE';
  quantityKg: number;
  activeCount: number;
  completedKg: number;
  pendingKg: number;
  route: string;
  note: string;
}

export interface ProcurementRow {
  id: string;
  referenceLabel: string;
  ingredientName: string;
  supplierName: string;
  requestedKg: number;
  supplierAcceptedKg: number;
  dispatchedKg: number;
  receivedKg: number;
  acceptedKg: number;
  rejectedKg: number;
  pendingKg: number;
  unit: string;
  poStatus: string;
  createdAt: string;
}

export interface RawInventoryRow {
  ingredientName: string;
  totalReceivedKg: number;
  reservedKg: number;
  consumedKg: number;
  availableKg: number;
  unit: string;
  status: 'Healthy' | 'Low Stock' | 'Zero Stock';
  suppliers: string[];
  lotCodes: string[];
}

export interface StockMovementSummary {
  openingStockKg: number;
  receivedKg: number;
  reservedKg: number;
  consumedKg: number;
  returnsKg: number;
  adjustmentsKg: number;
  closingStockKg: number;
}

export interface ProductionRow {
  batchId: string;
  productName: string;
  recipeLabel: string;
  plannedInputKg: number;
  actualConsumptionKg: number;
  plannedOutputKg: number;
  actualOutputKg: number;
  wastageKg: number;
  status: string;
  startDate: string;
  completionDate: string | null;
}

export interface PreservationRow {
  id: string;
  batchId: string;
  pickleName: string;
  actualOutputKg: number;
  quantityUnderPreservationKg: number;
  startDate: string;
  expectedCompletionDate: string;
  actualCompletionDate: string | null;
  status: string;
  durationDays: number | null;
  isOverdue: boolean;
}

export interface QualityCheckRow {
  batchId: string;
  productName: string;
  submittedKg: number;
  approvedKg: number;
  rejectedKg: number;
  onHoldKg: number;
  inspectionDate: string | null;
  qualityStatus: string;
}

export interface FinishedProductRow {
  productId: string;
  pickleName: string;
  category: string;
  producedKg: number;
  qaApprovedKg: number;
  reservedKg: number;
  soldKg: number;
  saleableStockKg: number;
  saleableJars: number;
  availability: 'Available' | 'Low Stock' | 'Out of Stock' | 'Awaiting Release';
  manualOutOfStock: boolean;
  hasTrackedLots: boolean;
}

export interface WastageEfficiencyMetrics {
  rawMaterialRejectionKg: number;
  productionWastageKg: number;
  finishedQaRejectionKg: number;
  recipeRequirementInputKg: number;
  actualInputConsumedKg: number;
  inputVarianceKg: number | null;
  plannedOutputKg: number;
  actualOutputKg: number;
  batchYieldPct: number | null;
  yieldCalculableBatches: number;
}

export interface ChartBarPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  unit?: string;
}

export interface HistoricalTrendPoint {
  bucketKey: string;
  label: string;
  procurementKg: number;
  receivingKg: number;
  consumptionKg: number;
  productionOutputKg: number;
  finishedReleaseKg: number;
  salesKg: number;
  rejectedAndWastedKg: number;
}

export interface RecentLedgerEntry {
  id: string;
  ingredientName: string;
  transactionType: string;
  quantity: number;
  unit: string;
  referenceId: string;
  previousBalance: number;
  newBalance: number;
  createdAt: string;
}

export interface ManufacturerAnalyticsDashboardData {
  generatedAt: string;
  dateRange: AnalyticsDateRange;
  kpis: {
    procurement: ProcurementKpi;
    rawInventory: RawInventoryKpi;
    production: ProductionKpi;
    preservation: PreservationKpi;
    qualityCheck: QualityCheckKpi;
    finishedGoods: FinishedGoodsKpi;
  };
  pipeline: PipelineStageMetric[];
  procurement: {
    rows: ProcurementRow[];
    byIngredient: ChartBarPoint[];
    bySupplier: ChartBarPoint[];
    orderedVsReceived: ChartBarPoint[];
    monthlyTrend: ChartBarPoint[];
  };
  rawInventory: {
    rows: RawInventoryRow[];
    lowStockWarnings: RawInventoryRow[];
    zeroStockIngredients: RawInventoryRow[];
    stockMovement: StockMovementSummary;
    recentMovements: RecentLedgerEntry[];
  };
  production: {
    rows: ProductionRow[];
    byPickle: ChartBarPoint[];
    monthlyOutput: ChartBarPoint[];
    plannedVsActual: ChartBarPoint[];
    consumptionByIngredient: ChartBarPoint[];
    statusDistribution: ChartBarPoint[];
  };
  preservation: {
    rows: PreservationRow[];
    maturingCount: number;
    completedCount: number;
    pendingCount: number;
    overdueCount: number;
  };
  qualityCheck: {
    rows: QualityCheckRow[];
    summaryChart: ChartBarPoint[];
  };
  finishedGoods: {
    rows: FinishedProductRow[];
    outOfStockProducts: FinishedProductRow[];
    lowStockProducts: FinishedProductRow[];
    awaitingReleaseProducts: FinishedProductRow[];
  };
  historicalTrends: HistoricalTrendPoint[];
  wastageEfficiency: WastageEfficiencyMetrics;
  dataGaps: string[];
}

export const LOW_STOCK_RAW_THRESHOLD_KG = 25;
export const LOW_STOCK_FINISHED_THRESHOLD_KG = 5;

export function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Converts weight units cleanly to kilograms.
 * Returns { kg, liters, incompatible } so liquid L/ml volumes are NEVER silently mixed into solid kg.
 */
export function normalizeMeasurement(
  qty: unknown,
  unit?: unknown
): { kg: number; liters: number; isMass: boolean; isVolume: boolean } {
  const numeric = Number(qty ?? 0);
  if (!Number.isFinite(numeric) || numeric === 0) {
    return { kg: 0, liters: 0, isMass: true, isVolume: false };
  }
  const u = String(unit ?? 'kg').trim().toLowerCase();
  if (u === 'kg' || u === 'kgs' || u === 'kilogram' || u === 'kilograms' || u === '') {
    return { kg: numeric, liters: 0, isMass: true, isVolume: false };
  }
  if (u === 'g' || u === 'gm' || u === 'gms' || u === 'gram' || u === 'grams') {
    return { kg: numeric / 1000, liters: 0, isMass: true, isVolume: false };
  }
  if (u === 'quintal' || u === 'quintals' || u === 'qtl') {
    return { kg: numeric * 100, liters: 0, isMass: true, isVolume: false };
  }
  if (u === 'ton' || u === 'tons' || u === 'tonne' || u === 'mt') {
    return { kg: numeric * 1000, liters: 0, isMass: true, isVolume: false };
  }
  if (u === 'l' || u === 'ltr' || u === 'litre' || u === 'litres' || u === 'liter' || u === 'liters') {
    return { kg: 0, liters: numeric, isMass: false, isVolume: true };
  }
  if (u === 'ml' || u === 'millilitre' || u === 'milliliter') {
    return { kg: 0, liters: numeric / 1000, isMass: false, isVolume: true };
  }
  // Fallback for unknown unit: do not misclassify as kg
  return { kg: 0, liters: 0, isMass: false, isVolume: false };
}

/**
 * Parses jar weight in grams from lot metadata (jar_grams or jar_size string like "250 g", "1 kg").
 */
export function resolveJarGrams(lot: any): number {
  const direct = Number(lot?.jar_grams ?? lot?.jarGrams ?? 0);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const label = String(lot?.jar_size ?? lot?.jarSize ?? '').trim().toLowerCase();
  const kgMatch = label.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kgMatch) return Number(kgMatch[1]) * 1000;
  const gMatch = label.match(/(\d+(?:\.\d+)?)\s*g/);
  if (gMatch) return Number(gMatch[1]);
  return 500; // Standard 500 g pickle jar default when lot only stores jar count
}

export function resolveDateRange(
  preset: AnalyticsDatePreset,
  customFrom?: string | null,
  customTo?: string | null,
  now: Date = new Date()
): AnalyticsDateRange {
  const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));

  if (preset === 'today') {
    return {
      preset,
      fromIso: startOfToday.toISOString(),
      toIso: endOfToday.toISOString(),
      label: 'Today',
    };
  }
  if (preset === '7d') {
    const from = new Date(startOfToday.getTime() - 6 * 86400000);
    return { preset, fromIso: from.toISOString(), toIso: endOfToday.toISOString(), label: 'Last 7 Days' };
  }
  if (preset === '30d') {
    const from = new Date(startOfToday.getTime() - 29 * 86400000);
    return { preset, fromIso: from.toISOString(), toIso: endOfToday.toISOString(), label: 'Last 30 Days' };
  }
  if (preset === '3m') {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, now.getUTCDate(), 0, 0, 0, 0));
    return { preset, fromIso: from.toISOString(), toIso: endOfToday.toISOString(), label: 'Last 3 Months' };
  }
  if (preset === '6m') {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 6, now.getUTCDate(), 0, 0, 0, 0));
    return { preset, fromIso: from.toISOString(), toIso: endOfToday.toISOString(), label: 'Last 6 Months' };
  }
  if (preset === 'custom') {
    const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
    const safeFrom = customFrom && isoDateRe.test(customFrom.trim()) ? `${customFrom.trim()}T00:00:00.000Z` : null;
    const safeTo = customTo && isoDateRe.test(customTo.trim()) ? `${customTo.trim()}T23:59:59.999Z` : null;
    const label =
      safeFrom && safeTo
        ? `${customFrom!.trim()} → ${customTo!.trim()}`
        : safeFrom
        ? `From ${customFrom!.trim()}`
        : safeTo
        ? `Until ${customTo!.trim()}`
        : 'Custom Range';
    return { preset, fromIso: safeFrom, toIso: safeTo, label };
  }
  return { preset: 'all', fromIso: null, toIso: null, label: 'All Time' };
}

export function isTimestampInRange(ts: unknown, range: AnalyticsDateRange): boolean {
  if (!range.fromIso && !range.toIso) return true;
  if (!ts) return true;
  const raw = String(ts).trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? Date.parse(`${raw}T12:00:00.000Z`) : Date.parse(raw);
  if (Number.isNaN(parsed)) return true;
  if (range.fromIso && parsed < Date.parse(range.fromIso)) return false;
  if (range.toIso && parsed > Date.parse(range.toIso)) return false;
  return true;
}

function monthKeyFromIso(ts: unknown): string {
  const raw = String(ts ?? '').trim();
  if (/^\d{4}-\d{2}/.test(raw)) return raw.slice(0, 7);
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  return `${months[idx] ?? m} '${y.slice(2)}`;
}

function canonicalIngredientKey(name: unknown): string {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function parseWastageFromNotes(notes: unknown): number {
  const text = String(notes ?? '');
  const match = text.match(/wastage[:\s]+(\d+(?:\.\d+)?)\s*kg/i);
  return match ? Number(match[1]) : 0;
}

function isPoCancelled(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'CANCELLED' || s === 'REJECTED';
}

function isBatchActiveProduction(status: string): boolean {
  const s = status.toUpperCase();
  return (
    s === 'IN PRODUCTION' ||
    s === 'IN PROGRESS' ||
    s === 'PLANNED' ||
    s === 'MATERIALS RESERVED' ||
    s === 'QUALITY REVIEW' ||
    s === 'AWAITING APPROVAL' ||
    s === 'BLOCKED'
  );
}

function isBatchInProgressOnly(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'IN PRODUCTION' || s === 'IN PROGRESS' || s === 'MATERIALS RESERVED';
}

function isBatchProductionCompleted(status: string): boolean {
  const s = status.toUpperCase();
  return (
    s === 'PRODUCTION COMPLETED' ||
    s === 'PRESERVING' ||
    s === 'READY_FOR_QA' ||
    s === 'COMPLETED' ||
    s === 'RELEASED'
  );
}

function isBatchAwaitingQa(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'READY_FOR_QA' || s === 'QUALITY REVIEW' || s === 'AWAITING APPROVAL';
}

function isBatchReleased(batch: any): boolean {
  const s = String(batch?.status ?? '').toUpperCase();
  return s === 'RELEASED' || (s === 'COMPLETED' && Boolean(batch?.released_at || batch?.qa_approved_at));
}

export function computeManufacturerAnalytics(
  dataset: AnalyticsRawDataset,
  dateRange: AnalyticsDateRange
): ManufacturerAnalyticsDashboardData {
  const now = dataset.now ?? new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const dataGaps: string[] = [];

  // Filter time-scoped transactional datasets consistently by dateRange
  const requirementsInRange = (dataset.requirements ?? []).filter((r) =>
    isTimestampInRange(r.created_at ?? r.updated_at, dateRange)
  );
  const purchaseOrdersInRange = (dataset.purchaseOrders ?? []).filter((po) =>
    isTimestampInRange(po.created_at ?? po.updated_at, dateRange)
  );
  const receiptsInRange = (dataset.materialReceipts ?? []).filter((mr) =>
    isTimestampInRange(mr.received_at ?? mr.receipt_date ?? mr.created_at, dateRange)
  );
  const ledgerInRange = (dataset.rawLedger ?? []).filter((l) =>
    isTimestampInRange(l.created_at, dateRange)
  );
  const batchesInRange = (dataset.productionBatches ?? []).filter((b) =>
    isTimestampInRange(b.created_at ?? b.started_at, dateRange)
  );
  const preservationInRange = (dataset.preservationRecords ?? []).filter((pr) =>
    isTimestampInRange(pr.preservation_start_date ?? pr.created_at, dateRange)
  );

  // Inventory lots & finished lots represent current stock snapshot (all active lots for this Manufacturer)
  const inventoryLots = dataset.inventoryLots ?? [];
  const finishedLots = dataset.finishedLots ?? [];
  const customerProducts = dataset.customerProducts ?? [];
  const qualityChecks = dataset.qualityChecks ?? [];

  // =========================================================================
  // 1. PROCUREMENT ANALYTICS (Deduplicated Requirements + Purchase Orders)
  // =========================================================================
  const linkedReqIds = new Set<string>();
  const receiptsByPoId = new Map<string, any[]>();
  for (const mr of receiptsInRange) {
    const poId = String(mr.purchase_order_id ?? '');
    if (!poId) continue;
    const arr = receiptsByPoId.get(poId) ?? [];
    arr.push(mr);
    receiptsByPoId.set(poId, arr);
  }

  let totalOrderedKg = 0;
  let supplierAcceptedKg = 0;
  let dispatchedKg = 0;
  let inTransitKg = 0;
  let receivedFromProcurementKg = 0;
  let pendingDeliveryKg = 0;
  let activeOrderCount = 0;
  let procurementNonKgLiters = 0;

  const procurementRows: ProcurementRow[] = [];
  const procByIngredientMap = new Map<string, { label: string; ordered: number; received: number }>();
  const procBySupplierMap = new Map<string, { label: string; ordered: number }>();
  const procMonthlyMap = new Map<string, number>();

  for (const po of purchaseOrdersInRange) {
    const poId = String(po.id ?? '');
    const srcReqId = String(po.source_requirement_id ?? po.request_id ?? '').trim();
    if (srcReqId) linkedReqIds.add(srcReqId);

    const status = String(po.status ?? 'CONFIRMED').toUpperCase();
    const cancelled = isPoCancelled(status);
    const unit = String(po.unit ?? 'kg');
    const orderedNorm = normalizeMeasurement(
      po.quantity_ordered ?? po.quantity ?? 0,
      unit
    );
    const acceptedOrderNorm = normalizeMeasurement(
      po.accepted_quantity_ordered ?? po.quantity_ordered ?? po.quantity ?? 0,
      unit
    );

    const poReceipts = receiptsByPoId.get(poId) ?? [];
    let recKg = 0;
    let accKg = 0;
    let rejKg = 0;
    if (poReceipts.length > 0) {
      for (const mr of poReceipts) {
        recKg += normalizeMeasurement(mr.received_quantity ?? 0, mr.unit ?? unit).kg;
        accKg += normalizeMeasurement(mr.accepted_quantity ?? 0, mr.unit ?? unit).kg;
        rejKg += normalizeMeasurement(mr.rejected_quantity ?? 0, mr.unit ?? unit).kg;
      }
    } else {
      recKg = normalizeMeasurement(
        Math.max(Number(po.quantity_received ?? 0), Number(po.received_quantity ?? 0)),
        unit
      ).kg;
      accKg = normalizeMeasurement(
        Math.max(Number(po.quantity_accepted ?? 0), Number(po.accepted_quantity ?? 0)),
        unit
      ).kg;
      rejKg = normalizeMeasurement(
        Math.max(Number(po.quantity_rejected ?? 0), Number(po.rejected_quantity ?? 0)),
        unit
      ).kg;
    }

    const orderedKg = orderedNorm.kg;
    const suppAccKg = cancelled ? 0 : acceptedOrderNorm.kg;
    const isDispatchedOrBeyond =
      !cancelled &&
      (Boolean(po.dispatched_at) ||
        ['DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED'].includes(status));
    const isCurrentlyInTransit = !cancelled && (status === 'DISPATCHED' || status === 'IN_TRANSIT');
    const rowDispatchedKg = isDispatchedOrBeyond ? orderedKg : 0;
    const rowPendingKg = cancelled ? 0 : Math.max(0, orderedKg - recKg);

    if (!cancelled) {
      totalOrderedKg += orderedKg;
      procurementNonKgLiters += orderedNorm.liters;
      supplierAcceptedKg += suppAccKg;
      dispatchedKg += rowDispatchedKg;
      if (isCurrentlyInTransit) {
        inTransitKg += rowPendingKg;
      }
      receivedFromProcurementKg += recKg;
      pendingDeliveryKg += rowPendingKg;
      if (!['RECEIVED', 'COMPLETED'].includes(status)) {
        activeOrderCount += 1;
      }
    }

    const ingredientName = String(po.ingredient_name ?? po.raw_material ?? 'Raw Material').trim();
    const supplierName = String(po.fpo_name ?? 'Verified Supplier').trim();
    const createdAt = String(po.created_at ?? '');

    procurementRows.push({
      id: poId,
      referenceLabel: `#${poId}`,
      ingredientName,
      supplierName,
      requestedKg: round2(orderedKg),
      supplierAcceptedKg: round2(suppAccKg),
      dispatchedKg: round2(rowDispatchedKg),
      receivedKg: round2(recKg),
      acceptedKg: round2(accKg),
      rejectedKg: round2(rejKg),
      pendingKg: round2(rowPendingKg),
      unit,
      poStatus: status,
      createdAt,
    });

    if (!cancelled && orderedKg > 0) {
      const ingKey = canonicalIngredientKey(ingredientName);
      const prevIng = procByIngredientMap.get(ingKey) ?? { label: ingredientName, ordered: 0, received: 0 };
      prevIng.ordered += orderedKg;
      prevIng.received += recKg;
      procByIngredientMap.set(ingKey, prevIng);

      const supKey = supplierName.toLowerCase();
      const prevSup = procBySupplierMap.get(supKey) ?? { label: supplierName, ordered: 0 };
      prevSup.ordered += orderedKg;
      procBySupplierMap.set(supKey, prevSup);

      const mk = monthKeyFromIso(createdAt);
      procMonthlyMap.set(mk, (procMonthlyMap.get(mk) ?? 0) + orderedKg);
    }
  }

  // Include Supplier Hub requirements that do NOT yet have a linked PO (no double counting!)
  for (const req of requirementsInRange) {
    const reqId = String(req.id ?? '');
    if (linkedReqIds.has(reqId) || (req.purchase_order_id && purchaseOrdersInRange.some((p) => String(p.id) === String(req.purchase_order_id)))) {
      continue;
    }
    const status = String(req.status ?? 'pending').toLowerCase();
    const cancelled = status === 'cancelled' || status === 'rejected';
    const requestedKg = normalizeMeasurement(req.required_quantity_kg ?? 0, 'kg').kg;
    const isAccepted = status === 'confirmed' || status === 'fulfilled';
    const suppAccKg = isAccepted
      ? normalizeMeasurement(req.accepted_quantity_kg ?? req.required_quantity_kg ?? 0, 'kg').kg
      : 0;
    const rowPendingKg = cancelled ? 0 : isAccepted ? suppAccKg : requestedKg;

    if (!cancelled) {
      totalOrderedKg += requestedKg;
      supplierAcceptedKg += suppAccKg;
      pendingDeliveryKg += rowPendingKg;
      activeOrderCount += 1;
    }

    const ingredientName = String(req.ingredient_name ?? 'Raw Material').trim();
    const supplierName = String(req.supplier_name ?? req.godown_name ?? 'Selected Supplier').trim();
    const createdAt = String(req.created_at ?? '');

    procurementRows.push({
      id: reqId,
      referenceLabel: `REQ-${reqId.slice(0, 6)}`,
      ingredientName,
      supplierName,
      requestedKg: round2(requestedKg),
      supplierAcceptedKg: round2(suppAccKg),
      dispatchedKg: 0,
      receivedKg: 0,
      acceptedKg: 0,
      rejectedKg: 0,
      pendingKg: round2(rowPendingKg),
      unit: 'kg',
      poStatus: status === 'confirmed' ? 'SUPPLIER ACCEPTED' : status.toUpperCase(),
      createdAt,
    });

    if (!cancelled && requestedKg > 0) {
      const ingKey = canonicalIngredientKey(ingredientName);
      const prevIng = procByIngredientMap.get(ingKey) ?? { label: ingredientName, ordered: 0, received: 0 };
      prevIng.ordered += requestedKg;
      procByIngredientMap.set(ingKey, prevIng);

      const supKey = supplierName.toLowerCase();
      const prevSup = procBySupplierMap.get(supKey) ?? { label: supplierName, ordered: 0 };
      prevSup.ordered += requestedKg;
      procBySupplierMap.set(supKey, prevSup);

      const mk = monthKeyFromIso(createdAt);
      procMonthlyMap.set(mk, (procMonthlyMap.get(mk) ?? 0) + requestedKg);
    }
  }

  // =========================================================================
  // 2. RAW MATERIAL INVENTORY & LEDGER ANALYTICS
  // =========================================================================
  let rawAvailableKg = 0;
  let rawReservedKg = 0;
  let rawNonKgAvailableLiters = 0;

  interface IngredientAccumulator {
    label: string;
    availableKg: number;
    reservedKg: number;
    receivedKg: number;
    consumedKg: number;
    unit: string;
    suppliers: Set<string>;
    lotCodes: Set<string>;
  }

  const ingredientMap = new Map<string, IngredientAccumulator>();
  const ensureIng = (name: string, unit = 'kg'): IngredientAccumulator => {
    const key = canonicalIngredientKey(name || 'Unknown Material');
    const existing = ingredientMap.get(key);
    if (existing) return existing;
    const created: IngredientAccumulator = {
      label: name.trim() || 'Unknown Material',
      availableKg: 0,
      reservedKg: 0,
      receivedKg: 0,
      consumedKg: 0,
      unit,
      suppliers: new Set(),
      lotCodes: new Set(),
    };
    ingredientMap.set(key, created);
    return created;
  };

  for (const lot of inventoryLots) {
    const qStatus = String(lot.quality_status ?? 'Accepted').toLowerCase();
    const unit = String(lot.unit ?? 'kg');
    const availNorm = normalizeMeasurement(lot.available_qty ?? 0, unit);
    const resNorm = normalizeMeasurement(lot.reserved_qty ?? 0, unit);

    if (qStatus === 'accepted') {
      rawAvailableKg += availNorm.kg;
      rawReservedKg += resNorm.kg;
      rawNonKgAvailableLiters += availNorm.liters;
    }

    const acc = ensureIng(String(lot.material_name ?? 'Raw Material'), availNorm.isVolume ? 'L' : 'kg');
    if (qStatus === 'accepted') {
      acc.availableKg += availNorm.kg;
      acc.reservedKg += resNorm.kg;
    }
    if (lot.supplier_name) acc.suppliers.add(String(lot.supplier_name));
    if (lot.lot_id) acc.lotCodes.add(String(lot.lot_id));
  }

  // Receipt-derived accepted & rejected raw material (strictly pre-production inspection)
  let rawAcceptedFromReceiptsKg = 0;
  let rawRejectedFromReceiptsKg = 0;
  for (const mr of receiptsInRange) {
    const unit = String(mr.unit ?? 'kg');
    const accKg = normalizeMeasurement(mr.accepted_quantity ?? 0, unit).kg;
    const rejKg = normalizeMeasurement(mr.rejected_quantity ?? 0, unit).kg;
    rawAcceptedFromReceiptsKg += accKg;
    rawRejectedFromReceiptsKg += rejKg;

    const ing = ensureIng(String(mr.ingredient_name ?? 'Raw Material'));
    ing.receivedKg += accKg;
    if (mr.supplier_name) ing.suppliers.add(String(mr.supplier_name));
  }

  // Ledger-derived movements (authoritative stock movement history — avoids double subtraction)
  let ledgerReceivedKg = 0;
  let ledgerReservedKg = 0;
  let ledgerConsumedKg = 0;
  let ledgerReturnsKg = 0;
  let ledgerAdjustmentsKg = 0;
  const consumptionByBatchId = new Set<string>();
  const consumptionByIngredientMap = new Map<string, { label: string; consumedKg: number }>();

  for (const entry of ledgerInRange) {
    const txType = String(entry.transaction_type ?? '').trim();
    const norm = normalizeMeasurement(Math.abs(Number(entry.quantity ?? 0)), entry.unit ?? 'kg');
    const signedNorm = normalizeMeasurement(Number(entry.quantity ?? 0), entry.unit ?? 'kg');
    const ingName = String(entry.ingredient_name ?? 'Raw Material');
    const ing = ensureIng(ingName);

    if (txType === 'Purchase Receipt' || txType === 'Receipt') {
      ledgerReceivedKg += norm.kg;
      if (receiptsInRange.length === 0) {
        ing.receivedKg += norm.kg;
      }
    } else if (txType === 'Production Reservation') {
      ledgerReservedKg += norm.kg;
    } else if (txType === 'Production Consumption') {
      ledgerConsumedKg += norm.kg;
      ing.consumedKg += norm.kg;
      if (entry.reference_id) consumptionByBatchId.add(String(entry.reference_id));
      const key = canonicalIngredientKey(ingName);
      const prev = consumptionByIngredientMap.get(key) ?? { label: ingName, consumedKg: 0 };
      prev.consumedKg += norm.kg;
      consumptionByIngredientMap.set(key, prev);
    } else if (txType === 'Production Return' || txType === 'Supplier Return') {
      ledgerReturnsKg += signedNorm.kg;
    } else if (txType === 'Stock Adjustment' || txType === 'Damaged Stock' || txType === 'Expired Stock') {
      ledgerAdjustmentsKg += signedNorm.kg;
    }
  }

  // Fallback for lots that existed prior to receipt rows (without double counting!)
  for (const ing of ingredientMap.values()) {
    if (ing.receivedKg === 0 && (ing.availableKg + ing.reservedKg + ing.consumedKg) > 0) {
      ing.receivedKg = ing.availableKg + ing.reservedKg + ing.consumedKg;
    }
  }

  const totalAcceptedRawKg =
    rawAcceptedFromReceiptsKg > 0
      ? rawAcceptedFromReceiptsKg
      : ledgerReceivedKg > 0
      ? ledgerReceivedKg
      : rawAvailableKg + rawReservedKg + ledgerConsumedKg;

  // =========================================================================
  // 3. PRODUCTION ANALYTICS (Actual output NEVER replaced by target)
  // =========================================================================
  const recipeById = new Map<string, { recipeName?: string; version?: string; defaultCuringDays?: number }>();
  const recipeByProduct = new Map<string, { recipeName?: string; version?: string; defaultCuringDays?: number }>();
  for (const r of dataset.recipes ?? []) {
    if (r.id) recipeById.set(String(r.id), r);
    if (r.productName) recipeByProduct.set(r.productName.trim().toLowerCase(), r);
  }

  let activeBatchesCount = 0;
  let completedBatchesCount = 0;
  let plannedProductionKg = 0;
  let actualProductionOutputKg = 0;
  let productionInProgressKg = 0;
  let batchFallbackConsumedKg = 0;
  let totalRecipeRequirementInputKg = 0;
  let totalActualInputConsumedKg = 0;
  let totalProductionWastageKg = 0;
  let yieldInputSumKg = 0;
  let yieldOutputSumKg = 0;
  let yieldCalculableBatches = 0;

  const productionRows: ProductionRow[] = [];
  const prodByPickleMap = new Map<string, { label: string; actualKg: number; plannedKg: number }>();
  const prodMonthlyMap = new Map<string, number>();
  const prodStatusMap = new Map<string, number>();
  const producedByProductIdMap = new Map<string, number>();
  const producedByProductNameMap = new Map<string, number>();

  for (const b of batchesInRange) {
    const batchId = String(b.id ?? '');
    const status = String(b.status ?? 'PLANNED');
    const productName = String(b.product_name ?? 'Pickle Batch').trim();
    const productId = String(b.product_id ?? '').trim();
    const plannedOut = Math.max(0, Number(b.target_kg ?? 0));
    const actualOut = Math.max(0, Number(b.actual_kg ?? 0));
    const explicitWastage = Math.max(0, Number(b.wastage_kg ?? 0)) + parseWastageFromNotes(b.production_notes);

    const allocations = Array.isArray(b.allocations) ? b.allocations : [];
    let batchPlannedInputKg = 0;
    let batchAllocActualConsumedKg = 0;
    for (const a of allocations) {
      const unit = a.unit ?? 'kg';
      const reqKg = normalizeMeasurement(a.requiredQty ?? a.required_qty ?? a.planned_qty ?? 0, unit).kg;
      batchPlannedInputKg += reqKg;
      const allocConsumed = normalizeMeasurement(
        a.actualConsumedQty ?? a.actual_consumed_qty ?? (isBatchProductionCompleted(status) ? a.reservedQty ?? a.allocated_qty ?? 0 : 0),
        unit
      ).kg;
      batchAllocActualConsumedKg += allocConsumed;

      // Only attribute allocation consumption to ingredient chart if ledger did NOT already record Production Consumption for this batch
      if (!consumptionByBatchId.has(batchId) && allocConsumed > 0) {
        const matName = String(a.materialName ?? a.ingredient_name ?? 'Ingredient');
        const key = canonicalIngredientKey(matName);
        const prev = consumptionByIngredientMap.get(key) ?? { label: matName, consumedKg: 0 };
        prev.consumedKg += allocConsumed;
        consumptionByIngredientMap.set(key, prev);

        const invIng = ingredientMap.get(key);
        if (invIng) invIng.consumedKg += allocConsumed;
      }
    }

    if (!consumptionByBatchId.has(batchId)) {
      batchFallbackConsumedKg += batchAllocActualConsumedKg;
    }

    const batchActualConsumedKg = consumptionByBatchId.has(batchId)
      ? ledgerInRange
          .filter(
            (l) =>
              String(l.reference_id ?? '') === batchId &&
              String(l.transaction_type ?? '') === 'Production Consumption'
          )
          .reduce((s, l) => s + normalizeMeasurement(Math.abs(Number(l.quantity ?? 0)), l.unit ?? 'kg').kg, 0)
      : batchAllocActualConsumedKg;

    totalRecipeRequirementInputKg += batchPlannedInputKg;
    totalActualInputConsumedKg += batchActualConsumedKg;
    totalProductionWastageKg += explicitWastage;

    if (batchActualConsumedKg > 0 && actualOut > 0) {
      yieldInputSumKg += batchActualConsumedKg;
      yieldOutputSumKg += actualOut;
      yieldCalculableBatches += 1;
    }

    plannedProductionKg += plannedOut;
    actualProductionOutputKg += actualOut;

    if (isBatchActiveProduction(status)) activeBatchesCount += 1;
    if (isBatchInProgressOnly(status)) productionInProgressKg += plannedOut;
    if (isBatchProductionCompleted(status)) completedBatchesCount += 1;

    const recMeta = recipeById.get(String(b.recipe_id ?? '')) ?? recipeByProduct.get(productName.toLowerCase());
    const recipeVersion = String(b.recipe_version ?? recMeta?.version ?? '1.0');
    const recipeLabel = recMeta?.recipeName ? `${recMeta.recipeName} (v${recipeVersion})` : `Recipe v${recipeVersion}`;
    const startDate = String(b.started_at ?? b.created_at ?? '').slice(0, 10);
    const completionDate = isBatchProductionCompleted(status) ? String(b.updated_at ?? '').slice(0, 10) || null : null;

    productionRows.push({
      batchId,
      productName,
      recipeLabel,
      plannedInputKg: round2(batchPlannedInputKg),
      actualConsumptionKg: round2(batchActualConsumedKg),
      plannedOutputKg: round2(plannedOut),
      actualOutputKg: round2(actualOut),
      wastageKg: round2(explicitWastage),
      status,
      startDate,
      completionDate,
    });

    const pKey = productName.toLowerCase();
    const prevPickle = prodByPickleMap.get(pKey) ?? { label: productName, actualKg: 0, plannedKg: 0 };
    prevPickle.actualKg += actualOut;
    prevPickle.plannedKg += plannedOut;
    prodByPickleMap.set(pKey, prevPickle);

    if (actualOut > 0) {
      const mk = monthKeyFromIso(b.updated_at ?? b.created_at);
      prodMonthlyMap.set(mk, (prodMonthlyMap.get(mk) ?? 0) + actualOut);
    }

    prodStatusMap.set(status, (prodStatusMap.get(status) ?? 0) + 1);

    if (productId) {
      producedByProductIdMap.set(productId, (producedByProductIdMap.get(productId) ?? 0) + actualOut);
    }
    producedByProductNameMap.set(pKey, (producedByProductNameMap.get(pKey) ?? 0) + actualOut);
  }

  const totalRawConsumedKg = ledgerConsumedKg + batchFallbackConsumedKg;

  // Build final ingredient-wise raw inventory rows
  const rawInventoryRows: RawInventoryRow[] = Array.from(ingredientMap.values())
    .map((ing) => {
      const avail = round2(ing.availableKg);
      const status: RawInventoryRow['status'] =
        avail <= 0 ? 'Zero Stock' : avail < LOW_STOCK_RAW_THRESHOLD_KG ? 'Low Stock' : 'Healthy';
      return {
        ingredientName: ing.label,
        totalReceivedKg: round2(ing.receivedKg),
        reservedKg: round2(ing.reservedKg),
        consumedKg: round2(ing.consumedKg),
        availableKg: avail,
        unit: ing.unit,
        status,
        suppliers: Array.from(ing.suppliers),
        lotCodes: Array.from(ing.lotCodes),
      };
    })
    .sort((a, b) => a.ingredientName.localeCompare(b.ingredientName));

  const lowStockWarnings = rawInventoryRows.filter((r) => r.status === 'Low Stock');
  const zeroStockIngredients = rawInventoryRows.filter((r) => r.status === 'Zero Stock');

  const closingStockKg = round2(rawAvailableKg);
  const netMovementKg =
    rawAcceptedFromReceiptsKg +
    (rawAcceptedFromReceiptsKg === 0 ? ledgerReceivedKg : 0) -
    ledgerReservedKg -
    ledgerConsumedKg +
    ledgerReturnsKg +
    ledgerAdjustmentsKg;
  const openingStockKg = round2(Math.max(0, closingStockKg - netMovementKg));

  const recentMovements: RecentLedgerEntry[] = ledgerInRange.slice(0, 20).map((e) => ({
    id: String(e.id ?? ''),
    ingredientName: String(e.ingredient_name ?? 'Raw Material'),
    transactionType: String(e.transaction_type ?? 'Stock Adjustment'),
    quantity: round2(Number(e.quantity ?? 0)),
    unit: String(e.unit ?? 'kg'),
    referenceId: String(e.reference_id ?? ''),
    previousBalance: round2(Number(e.previous_balance ?? 0)),
    newBalance: round2(Number(e.new_balance ?? 0)),
    createdAt: String(e.created_at ?? ''),
  }));

  // =========================================================================
  // 4. PRESERVATION & MATURATION ANALYTICS
  // =========================================================================
  const presByBatchId = new Map<string, any>();
  const preservationRows: PreservationRow[] = [];
  let totalUnderPreservation = 0;
  let quantityMaturingKg = 0;
  let maturationCompletedKg = 0;
  let maturationPendingKg = 0;
  let overdueBatchesCount = 0;
  let presCompletedCount = 0;
  let presPendingCount = 0;

  for (const pr of preservationInRange) {
    const batchId = String(pr.batch_id ?? '');
    presByBatchId.set(batchId, pr);
    const status = String(pr.maturation_status ?? 'In Progress');
    const qtyKg = Math.max(0, Number(pr.actual_quantity_kg ?? 0));
    const startDate = String(pr.preservation_start_date ?? pr.created_at ?? '').slice(0, 10);
    const expectedDate = String(pr.expected_completion_date ?? '').slice(0, 10);
    const isCompleted = status === 'Ready for Quality Check' || status === 'Completed';
    const isMaturing = status === 'In Progress';
    const isPending = status === 'Not Started' || status === 'On Hold';
    const isOverdue = !isCompleted && Boolean(expectedDate) && expectedDate < todayIso;

    let durationDays: number | null = null;
    if (startDate && expectedDate) {
      const diffMs = Date.parse(`${expectedDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
      if (Number.isFinite(diffMs) && diffMs >= 0) {
        durationDays = Math.round(diffMs / 86400000);
      }
    }

    if (isMaturing) {
      totalUnderPreservation += 1;
      quantityMaturingKg += qtyKg;
    } else if (isCompleted) {
      presCompletedCount += 1;
      maturationCompletedKg += qtyKg;
    } else if (isPending) {
      if (status === 'On Hold') totalUnderPreservation += 1;
      presPendingCount += 1;
      maturationPendingKg += qtyKg;
    }

    if (isOverdue) overdueBatchesCount += 1;

    preservationRows.push({
      id: String(pr.id ?? batchId),
      batchId,
      pickleName: String(pr.product_name ?? 'Pickle Batch'),
      actualOutputKg: round2(qtyKg),
      quantityUnderPreservationKg: round2(isMaturing || status === 'On Hold' ? qtyKg : 0),
      startDate,
      expectedCompletionDate: expectedDate,
      actualCompletionDate: isCompleted ? String(pr.updated_at ?? '').slice(0, 10) || null : null,
      status,
      durationDays,
      isOverdue,
    });
  }

  // Completed production batches waiting to enter preservation count toward maturation pending
  for (const b of batchesInRange) {
    const st = String(b.status ?? '').toUpperCase();
    if (st === 'PRODUCTION COMPLETED' && !presByBatchId.has(String(b.id))) {
      const qtyKg = Math.max(0, Number(b.actual_kg ?? 0));
      maturationPendingKg += qtyKg;
      presPendingCount += 1;
    }
  }

  // =========================================================================
  // 5. QUALITY CHECK ANALYTICS (Strictly excludes pending/rejected/on-hold from saleable)
  // =========================================================================
  const qcChecksByBatch = new Map<string, any[]>();
  for (const qc of qualityChecks) {
    const bid = String(qc.batch_id ?? '');
    if (!bid) continue;
    const arr = qcChecksByBatch.get(bid) ?? [];
    arr.push(qc);
    qcChecksByBatch.set(bid, arr);
  }

  let awaitingInspectionKg = 0;
  let qaApprovedKg = 0;
  let qaRejectedKg = 0;
  let qaOnHoldKg = 0;
  let awaitingBatchesCount = 0;
  let approvedBatchesCount = 0;

  const qualityCheckRows: QualityCheckRow[] = [];

  for (const b of batchesInRange) {
    const batchId = String(b.id ?? '');
    const status = String(b.status ?? '');
    const upper = status.toUpperCase();
    const submittedKg = Math.max(0, Number(b.actual_kg ?? 0));
    const approved = Math.max(0, Number(b.approved_quantity ?? 0));
    const rejected = Math.max(0, Number(b.rejected_quantity ?? 0));
    const bChecks = qcChecksByBatch.get(batchId) ?? [];
    const hasReinspectionHold = bChecks.some(
      (c) => String(c.approval_status ?? '') === 'Reinspection Requested' || String(c.status ?? '') === 'Fail'
    );

    const released = isBatchReleased(b);
    const awaiting = isBatchAwaitingQa(status);
    const onHold = upper === 'BLOCKED' || (!released && hasReinspectionHold);

    if (!released && !awaiting && !onHold && approved === 0 && rejected === 0) {
      continue;
    }

    let rowApproved = 0;
    let rowRejected = rejected;
    let rowOnHold = 0;
    let qaStatusLabel = 'Awaiting Inspection';

    if (released) {
      rowApproved = approved > 0 ? approved : Math.max(0, submittedKg - rejected);
      qaStatusLabel = 'Approved & Released';
      approvedBatchesCount += 1;
    } else if (onHold) {
      rowOnHold = submittedKg;
      qaStatusLabel = 'On Hold';
    } else if (awaiting) {
      awaitingInspectionKg += submittedKg;
      awaitingBatchesCount += 1;
      qaStatusLabel = 'Awaiting Inspection';
    }

    qaApprovedKg += rowApproved;
    qaRejectedKg += rowRejected;
    qaOnHoldKg += rowOnHold;

    qualityCheckRows.push({
      batchId,
      productName: String(b.product_name ?? 'Pickle Batch'),
      submittedKg: round2(submittedKg),
      approvedKg: round2(rowApproved),
      rejectedKg: round2(rowRejected),
      onHoldKg: round2(rowOnHold),
      inspectionDate: b.qa_approved_at
        ? String(b.qa_approved_at).slice(0, 10)
        : released
        ? String(b.updated_at ?? '').slice(0, 10)
        : null,
      qualityStatus: qaStatusLabel,
    });
  }

  // =========================================================================
  // 6. FINISHED GOODS INVENTORY ANALYTICS (All 56 Existing Customer Products)
  // =========================================================================
  let totalFinishedQaApprovedKg = 0;
  let totalFinishedSaleableKg = 0;
  let totalFinishedReservedKg = 0;
  let totalFinishedSoldKg = 0;
  let totalAwaitingReleaseKg = 0;

  interface FinishedProductAcc {
    qaApprovedKg: number;
    reservedKg: number;
    soldKg: number;
    saleableKg: number;
    saleableJars: number;
    hasTrackedLots: boolean;
    awaitingReleaseKg: number;
  }

  const finishedByProductId = new Map<string, FinishedProductAcc>();
  const finishedByProductName = new Map<string, FinishedProductAcc>();

  const getOrCreateFinAcc = (map: Map<string, FinishedProductAcc>, key: string): FinishedProductAcc => {
    const prev = map.get(key);
    if (prev) return prev;
    const next: FinishedProductAcc = {
      qaApprovedKg: 0,
      reservedKg: 0,
      soldKg: 0,
      saleableKg: 0,
      saleableJars: 0,
      hasTrackedLots: false,
      awaitingReleaseKg: 0,
    };
    map.set(key, next);
    return next;
  };

  for (const lot of finishedLots) {
    const lotStatus = String(lot.status ?? 'Released');
    const isReleasedOrPublished = lotStatus === 'Released' || lotStatus === 'Published';
    const isPublished = lotStatus === 'Published' && lot.published_to_shop !== false;
    const isExpired = Boolean(lot.expiry_date) && String(lot.expiry_date).slice(0, 10) <= todayIso;
    const isOnHoldOrBlocked = ['On Hold', 'Blocked', 'Recalled', 'Withdrawn'].includes(lotStatus);

    const jarGrams = resolveJarGrams(lot);
    const kgPerJar = jarGrams / 1000;
    const acceptedJars = Math.max(0, Number(lot.accepted_jars ?? lot.total_jars ?? 0));
    const reservedJars = Math.max(0, Number(lot.reserved_jars ?? 0));
    const soldJars = Math.max(0, Number(lot.sold_jars ?? 0));
    const remainingJars = Math.max(0, acceptedJars - reservedJars - soldJars);

    const acceptedKg = acceptedJars * kgPerJar;
    const reservedKg = reservedJars * kgPerJar;
    const soldKg = soldJars * kgPerJar;
    const remainingKg = remainingJars * kgPerJar;

    if (isOnHoldOrBlocked) {
      qaOnHoldKg += remainingKg;
    }

    const pid = String(lot.product_id ?? '').trim();
    const pnameKey = String(lot.product_name ?? '').trim().toLowerCase();

    const applyToAcc = (acc: FinishedProductAcc) => {
      acc.hasTrackedLots = true;
      if (isReleasedOrPublished) {
        acc.qaApprovedKg += acceptedKg;
        acc.reservedKg += reservedKg;
        acc.soldKg += soldKg;
      }
      if (isPublished && !isExpired) {
        acc.saleableKg += remainingKg;
        acc.saleableJars += remainingJars;
      } else if (lotStatus === 'Released' && !isExpired) {
        acc.awaitingReleaseKg += remainingKg;
      }
    };

    if (pid) applyToAcc(getOrCreateFinAcc(finishedByProductId, pid));
    if (pnameKey) applyToAcc(getOrCreateFinAcc(finishedByProductName, pnameKey));

    if (isReleasedOrPublished) {
      totalFinishedQaApprovedKg += acceptedKg;
      totalFinishedReservedKg += reservedKg;
      totalFinishedSoldKg += soldKg;
    }
    if (isPublished && !isExpired) {
      totalFinishedSaleableKg += remainingKg;
    } else if (lotStatus === 'Released' && !isExpired) {
      totalAwaitingReleaseKg += remainingKg;
    }
  }

  // Reconcile against all 56 existing customer_products + Out-of-Stock Management rules
  const finishedProductRows: FinishedProductRow[] = [];
  let effectiveSaleableTotalKg = 0;

  for (const prod of customerProducts) {
    const pid = String(prod.id ?? '');
    const name = String(prod.name ?? '');
    const pKey = name.trim().toLowerCase();
    const acc = finishedByProductId.get(pid) ?? finishedByProductName.get(pKey);
    const producedKg = producedByProductIdMap.get(pid) ?? producedByProductNameMap.get(pKey) ?? 0;

    const manualOos = Boolean(prod.manual_out_of_stock) || prod.is_available === false;
    const hasTrackedLots = Boolean(acc?.hasTrackedLots);
    const rawSaleableKg = acc?.saleableKg ?? 0;
    const rawSaleableJars = acc?.saleableJars ?? 0;
    // Out-of-stock products are NOT customer-saleable
    const effectiveSaleableKg = manualOos ? 0 : rawSaleableKg;
    const effectiveSaleableJars = manualOos ? 0 : rawSaleableJars;
    effectiveSaleableTotalKg += effectiveSaleableKg;

    let availability: FinishedProductRow['availability'];
    if (manualOos || (hasTrackedLots && effectiveSaleableJars <= 0 && (acc?.awaitingReleaseKg ?? 0) <= 0)) {
      availability = 'Out of Stock';
    } else if (hasTrackedLots && effectiveSaleableJars <= 0 && (acc?.awaitingReleaseKg ?? 0) > 0) {
      availability = 'Awaiting Release';
    } else if (hasTrackedLots && effectiveSaleableKg > 0 && effectiveSaleableKg < LOW_STOCK_FINISHED_THRESHOLD_KG) {
      availability = 'Low Stock';
    } else {
      availability = 'Available';
    }

    finishedProductRows.push({
      productId: pid,
      pickleName: name,
      category: String(prod.category ?? ''),
      producedKg: round2(producedKg),
      qaApprovedKg: round2(acc?.qaApprovedKg ?? 0),
      reservedKg: round2(acc?.reservedKg ?? 0),
      soldKg: round2(acc?.soldKg ?? 0),
      saleableStockKg: round2(effectiveSaleableKg),
      saleableJars: effectiveSaleableJars,
      availability,
      manualOutOfStock: manualOos,
      hasTrackedLots,
    });
  }

  // If no customer_products rows were returned (e.g. unit test with only lots), still surface tracked lots
  if (customerProducts.length === 0 && finishedLots.length > 0) {
    for (const [pid, acc] of finishedByProductId.entries()) {
      const lotSample = finishedLots.find((l) => String(l.product_id) === pid);
      effectiveSaleableTotalKg += acc.saleableKg;
      finishedProductRows.push({
        productId: pid,
        pickleName: String(lotSample?.product_name ?? pid),
        category: '',
        producedKg: round2(producedByProductIdMap.get(pid) ?? 0),
        qaApprovedKg: round2(acc.qaApprovedKg),
        reservedKg: round2(acc.reservedKg),
        soldKg: round2(acc.soldKg),
        saleableStockKg: round2(acc.saleableKg),
        saleableJars: acc.saleableJars,
        availability: acc.saleableJars > 0 ? (acc.saleableKg < LOW_STOCK_FINISHED_THRESHOLD_KG ? 'Low Stock' : 'Available') : 'Out of Stock',
        manualOutOfStock: false,
        hasTrackedLots: true,
      });
    }
  }

  const outOfStockProducts = finishedProductRows.filter((p) => p.availability === 'Out of Stock');
  const lowStockProducts = finishedProductRows.filter((p) => p.availability === 'Low Stock');
  const awaitingReleaseProducts = finishedProductRows.filter((p) => p.availability === 'Awaiting Release');

  // =========================================================================
  // 7. 8-STAGE MANUFACTURING PIPELINE (Strict RAW vs FINISHED distinction)
  // =========================================================================
  const pipeline: PipelineStageMetric[] = [
    {
      id: 'stage-procurement',
      stepNumber: 1,
      title: 'Supplier Procurement',
      weightClass: 'RAW_MATERIAL',
      quantityKg: round2(totalOrderedKg),
      activeCount: activeOrderCount,
      completedKg: round2(receivedFromProcurementKg),
      pendingKg: round2(pendingDeliveryKg),
      route: '/manufacturer/newSupplierHub',
      note: 'Raw material ordered from selected suppliers',
    },
    {
      id: 'stage-receiving',
      stepNumber: 2,
      title: 'Material Receiving & Inspection',
      weightClass: 'RAW_MATERIAL',
      quantityKg: round2(receivedFromProcurementKg),
      activeCount: receiptsInRange.length,
      completedKg: round2(rawAcceptedFromReceiptsKg),
      pendingKg: round2(inTransitKg),
      route: '/manufacturer/newMaterialReceiving',
      note: 'Physically delivered vs accepted raw stock',
    },
    {
      id: 'stage-raw-inventory',
      stepNumber: 3,
      title: 'Raw Material Inventory',
      weightClass: 'RAW_MATERIAL',
      quantityKg: round2(rawAvailableKg),
      activeCount: rawInventoryRows.filter((r) => r.availableKg > 0).length,
      completedKg: round2(totalRawConsumedKg),
      pendingKg: round2(rawReservedKg),
      route: '/manufacturer/newRawMaterialInventory',
      note: 'Available usable store balance (excludes reserved)',
    },
    {
      id: 'stage-production',
      stepNumber: 4,
      title: 'Production',
      weightClass: 'FINISHED_PICKLE',
      quantityKg: round2(actualProductionOutputKg),
      activeCount: activeBatchesCount,
      completedKg: round2(actualProductionOutputKg),
      pendingKg: round2(productionInProgressKg),
      route: '/manufacturer/newProductionManagement',
      note: 'Actual recorded pickle output (not sum of raw inputs)',
    },
    {
      id: 'stage-preservation',
      stepNumber: 5,
      title: 'Preservation & Maturation',
      weightClass: 'FINISHED_PICKLE',
      quantityKg: round2(quantityMaturingKg),
      activeCount: totalUnderPreservation,
      completedKg: round2(maturationCompletedKg),
      pendingKg: round2(maturationPendingKg),
      route: '/manufacturer/newPreservationManagement',
      note: 'Batches curing under product-specific durations',
    },
    {
      id: 'stage-quality',
      stepNumber: 6,
      title: 'Quality Approval',
      weightClass: 'FINISHED_PICKLE',
      quantityKg: round2(qaApprovedKg),
      activeCount: awaitingBatchesCount,
      completedKg: round2(qaApprovedKg),
      pendingKg: round2(awaitingInspectionKg),
      route: '/manufacturer/newQualityFinishedStock',
      note: 'Only QA-approved released batches enter finished stock',
    },
    {
      id: 'stage-finished-inventory',
      stepNumber: 7,
      title: 'Finished Goods Inventory',
      weightClass: 'FINISHED_PICKLE',
      quantityKg: round2(totalFinishedQaApprovedKg),
      activeCount: finishedLots.filter((l) => ['Released', 'Published'].includes(String(l.status ?? ''))).length,
      completedKg: round2(totalFinishedSoldKg),
      pendingKg: round2(totalAwaitingReleaseKg),
      route: '/manufacturer/newQualityFinishedStock',
      note: 'Total QA-approved finished pickle lots',
    },
    {
      id: 'stage-customer-explore',
      stepNumber: 8,
      title: 'Customer Explore / Saleable Stock',
      weightClass: 'FINISHED_PICKLE',
      quantityKg: round2(effectiveSaleableTotalKg),
      activeCount: finishedProductRows.filter((p) => p.availability === 'Available' || p.availability === 'Low Stock').length,
      completedKg: round2(totalFinishedSoldKg),
      pendingKg: round2(totalFinishedReservedKg),
      route: '/manufacturer/newCustomerExploreStock',
      note: 'Published customer-buyable stock synced with Out-of-Stock rules',
    },
  ];

  // =========================================================================
  // 8. HISTORICAL TRENDS (Monthly / Time Bucket Aggregation)
  // =========================================================================
  const trendMap = new Map<string, HistoricalTrendPoint>();
  const ensureTrend = (ts: unknown): HistoricalTrendPoint => {
    const key = monthKeyFromIso(ts);
    const prev = trendMap.get(key);
    if (prev) return prev;
    const next: HistoricalTrendPoint = {
      bucketKey: key,
      label: formatMonthLabel(key),
      procurementKg: 0,
      receivingKg: 0,
      consumptionKg: 0,
      productionOutputKg: 0,
      finishedReleaseKg: 0,
      salesKg: 0,
      rejectedAndWastedKg: 0,
    };
    trendMap.set(key, next);
    return next;
  };

  for (const row of procurementRows) {
    if (!isPoCancelled(row.poStatus) && row.requestedKg > 0 && row.createdAt) {
      ensureTrend(row.createdAt).procurementKg += row.requestedKg;
    }
  }
  for (const mr of receiptsInRange) {
    const t = ensureTrend(mr.received_at ?? mr.receipt_date ?? mr.created_at);
    t.receivingKg += normalizeMeasurement(mr.received_quantity ?? 0, mr.unit ?? 'kg').kg;
    t.rejectedAndWastedKg += normalizeMeasurement(mr.rejected_quantity ?? 0, mr.unit ?? 'kg').kg;
  }
  for (const l of ledgerInRange) {
    if (String(l.transaction_type ?? '') === 'Production Consumption') {
      ensureTrend(l.created_at).consumptionKg += normalizeMeasurement(Math.abs(Number(l.quantity ?? 0)), l.unit ?? 'kg').kg;
    }
  }
  for (const b of batchesInRange) {
    const out = Math.max(0, Number(b.actual_kg ?? 0));
    const wast = Math.max(0, Number(b.wastage_kg ?? 0)) + parseWastageFromNotes(b.production_notes);
    const qaRej = Math.max(0, Number(b.rejected_quantity ?? 0));
    if (out > 0 || wast > 0 || qaRej > 0) {
      const t = ensureTrend(b.updated_at ?? b.created_at);
      t.productionOutputKg += out;
      t.rejectedAndWastedKg += wast + qaRej;
    }
  }
  for (const lot of finishedLots) {
    if (!isTimestampInRange(lot.released_at ?? lot.created_at, dateRange)) continue;
    const lotStatus = String(lot.status ?? '');
    if (!['Released', 'Published'].includes(lotStatus)) continue;
    const kgPerJar = resolveJarGrams(lot) / 1000;
    const t = ensureTrend(lot.released_at ?? lot.created_at);
    t.finishedReleaseKg += Math.max(0, Number(lot.accepted_jars ?? lot.total_jars ?? 0)) * kgPerJar;
    t.salesKg += Math.max(0, Number(lot.sold_jars ?? 0)) * kgPerJar;
  }

  const historicalTrends: HistoricalTrendPoint[] = Array.from(trendMap.values())
    .filter((t) => t.bucketKey !== 'Unknown')
    .sort((a, b) => a.bucketKey.localeCompare(b.bucketKey))
    .map((t) => ({
      ...t,
      procurementKg: round2(t.procurementKg),
      receivingKg: round2(t.receivingKg),
      consumptionKg: round2(t.consumptionKg),
      productionOutputKg: round2(t.productionOutputKg),
      finishedReleaseKg: round2(t.finishedReleaseKg),
      salesKg: round2(t.salesKg),
      rejectedAndWastedKg: round2(t.rejectedAndWastedKg),
    }));

  // =========================================================================
  // 9. WASTAGE & EFFICIENCY (Strictly separate categories!)
  // =========================================================================
  const wastageEfficiency: WastageEfficiencyMetrics = {
    rawMaterialRejectionKg: round2(rawRejectedFromReceiptsKg),
    productionWastageKg: round2(totalProductionWastageKg),
    finishedQaRejectionKg: round2(qaRejectedKg),
    recipeRequirementInputKg: round2(totalRecipeRequirementInputKg),
    actualInputConsumedKg: round2(totalActualInputConsumedKg),
    inputVarianceKg:
      totalRecipeRequirementInputKg > 0 && totalActualInputConsumedKg > 0
        ? round2(totalActualInputConsumedKg - totalRecipeRequirementInputKg)
        : null,
    plannedOutputKg: round2(plannedProductionKg),
    actualOutputKg: round2(actualProductionOutputKg),
    batchYieldPct:
      yieldInputSumKg > 0 && yieldOutputSumKg > 0
        ? round2((yieldOutputSumKg / yieldInputSumKg) * 100)
        : null,
    yieldCalculableBatches,
  };

  if (yieldCalculableBatches === 0 && batchesInRange.length > 0) {
    dataGaps.push('Batch yield % requires batches with both recorded actual input consumption and actual output kg.');
  }
  if (procurementNonKgLiters > 0 || rawNonKgAvailableLiters > 0) {
    dataGaps.push(
      `Liquid ingredients measured in litres (${round2(procurementNonKgLiters)} L ordered, ${round2(rawNonKgAvailableLiters)} L in store) are tracked separately from kilogram totals.`
    );
  }

  // Build sorted charts
  const procByIngredient: ChartBarPoint[] = Array.from(procByIngredientMap.values())
    .map((v) => ({ label: v.label, value: round2(v.ordered), secondaryValue: round2(v.received), unit: 'kg' }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const procBySupplier: ChartBarPoint[] = Array.from(procBySupplierMap.values())
    .map((v) => ({ label: v.label, value: round2(v.ordered), unit: 'kg' }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const procMonthlyTrend: ChartBarPoint[] = Array.from(procMonthlyMap.entries())
    .filter(([k]) => k !== 'Unknown')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ label: formatMonthLabel(k), value: round2(v), unit: 'kg' }));

  const prodByPickle: ChartBarPoint[] = Array.from(prodByPickleMap.values())
    .map((v) => ({ label: v.label, value: round2(v.actualKg), secondaryValue: round2(v.plannedKg), unit: 'kg' }))
    .sort((a, b) => b.value - a.value || (b.secondaryValue ?? 0) - (a.secondaryValue ?? 0))
    .slice(0, 8);

  const prodMonthlyOutput: ChartBarPoint[] = Array.from(prodMonthlyMap.entries())
    .filter(([k]) => k !== 'Unknown')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => ({ label: formatMonthLabel(k), value: round2(v), unit: 'kg' }));

  const consumptionByIngredient: ChartBarPoint[] = Array.from(consumptionByIngredientMap.values())
    .map((v) => ({ label: v.label, value: round2(v.consumedKg), unit: 'kg' }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const statusDistribution: ChartBarPoint[] = Array.from(prodStatusMap.entries())
    .map(([label, value]) => ({ label, value, unit: 'batches' }))
    .sort((a, b) => b.value - a.value);

  const qaSummaryChart: ChartBarPoint[] = [
    { label: 'Approved', value: round2(qaApprovedKg), unit: 'kg' },
    { label: 'Awaiting QA', value: round2(awaitingInspectionKg), unit: 'kg' },
    { label: 'On Hold', value: round2(qaOnHoldKg), unit: 'kg' },
    { label: 'Rejected', value: round2(qaRejectedKg), unit: 'kg' },
  ];

  return {
    generatedAt: now.toISOString(),
    dateRange,
    kpis: {
      procurement: {
        totalOrderedKg: round2(totalOrderedKg),
        supplierAcceptedKg: round2(supplierAcceptedKg),
        dispatchedKg: round2(dispatchedKg),
        inTransitKg: round2(inTransitKg),
        receivedKg: round2(receivedFromProcurementKg),
        pendingDeliveryKg: round2(pendingDeliveryKg),
        activeOrderCount,
        nonKgVolumeLiters: round2(procurementNonKgLiters),
      },
      rawInventory: {
        totalAcceptedKg: round2(totalAcceptedRawKg),
        reservedKg: round2(rawReservedKg),
        availableKg: round2(rawAvailableKg),
        consumedKg: round2(totalRawConsumedKg),
        rejectedKg: round2(rawRejectedFromReceiptsKg),
        lowStockIngredientCount: lowStockWarnings.length,
        zeroStockIngredientCount: zeroStockIngredients.length,
        nonKgAvailableLiters: round2(rawNonKgAvailableLiters),
      },
      production: {
        activeBatchesCount,
        plannedProductionKg: round2(plannedProductionKg),
        actualProductionOutputKg: round2(actualProductionOutputKg),
        rawMaterialsConsumedKg: round2(totalRawConsumedKg),
        productionInProgressKg: round2(productionInProgressKg),
        completedBatchesCount,
      },
      preservation: {
        totalUnderPreservation,
        quantityMaturingKg: round2(quantityMaturingKg),
        maturationCompletedKg: round2(maturationCompletedKg),
        maturationPendingKg: round2(maturationPendingKg),
        overdueBatchesCount,
      },
      qualityCheck: {
        awaitingInspectionKg: round2(awaitingInspectionKg),
        qaApprovedKg: round2(qaApprovedKg),
        rejectedKg: round2(qaRejectedKg),
        onHoldKg: round2(qaOnHoldKg),
        awaitingBatchesCount,
        approvedBatchesCount,
      },
      finishedGoods: {
        totalQaApprovedKg: round2(totalFinishedQaApprovedKg),
        saleableStockKg: round2(effectiveSaleableTotalKg),
        reservedForOrdersKg: round2(totalFinishedReservedKg),
        soldStockKg: round2(totalFinishedSoldKg),
        outOfStockProductCount: outOfStockProducts.length,
        lowStockProductCount: lowStockProducts.length,
        awaitingReleaseKg: round2(totalAwaitingReleaseKg),
        totalCatalogProducts: finishedProductRows.length,
      },
    },
    pipeline,
    procurement: {
      rows: procurementRows,
      byIngredient: procByIngredient,
      bySupplier: procBySupplier,
      orderedVsReceived: procByIngredient,
      monthlyTrend: procMonthlyTrend,
    },
    rawInventory: {
      rows: rawInventoryRows,
      lowStockWarnings,
      zeroStockIngredients,
      stockMovement: {
        openingStockKg,
        receivedKg: round2(rawAcceptedFromReceiptsKg > 0 ? rawAcceptedFromReceiptsKg : ledgerReceivedKg),
        reservedKg: round2(ledgerReservedKg > 0 ? ledgerReservedKg : rawReservedKg),
        consumedKg: round2(totalRawConsumedKg),
        returnsKg: round2(ledgerReturnsKg),
        adjustmentsKg: round2(ledgerAdjustmentsKg),
        closingStockKg,
      },
      recentMovements,
    },
    production: {
      rows: productionRows,
      byPickle: prodByPickle,
      monthlyOutput: prodMonthlyOutput,
      plannedVsActual: prodByPickle,
      consumptionByIngredient,
      statusDistribution,
    },
    preservation: {
      rows: preservationRows,
      maturingCount: totalUnderPreservation,
      completedCount: presCompletedCount,
      pendingCount: presPendingCount,
      overdueCount: overdueBatchesCount,
    },
    qualityCheck: {
      rows: qualityCheckRows,
      summaryChart: qaSummaryChart,
    },
    finishedGoods: {
      rows: finishedProductRows,
      outOfStockProducts,
      lowStockProducts,
      awaitingReleaseProducts,
    },
    historicalTrends,
    wastageEfficiency,
    dataGaps,
  };
}
