/**
 * Pure, React-Native-free FIFO Batch Management & Oldest-Batch Allocation Rules.
 * Shared deterministically across Supabase Edge Functions (new-preservation, new-customer-orders), Manufacturer UI, and unit tests.
 */

export type PreservationFifoStatus =
  | 'PRESERVING'
  | 'MATURATION_IN_PROGRESS'
  | 'READY_FOR_RELEASE'
  | 'RELEASED'
  | 'EXHAUSTED'
  | 'CANCELLED'
  | 'ON_HOLD';

export type BatchAllocationLifecycleStatus =
  | 'ALLOCATED'
  | 'DISPATCHED'
  | 'RESTORED'
  | 'CANCELLED';

export interface PreservationBatchRecord {
  id: string;
  batchCode: string; // Unique, never reused e.g. AVK-20261201-001
  batchSequence: number;
  manufacturerId: string;
  productionBatchId: string | null;
  productId: string;
  productName: string;
  recipeVersion: string;
  storageLocation: string;
  processDetails: string;
  remarks: string;
  preservationStartDate: string; // YYYY-MM-DD (UTC calendar date)
  expectedReleaseDate: string; // YYYY-MM-DD
  actualReleaseDate: string | null; // YYYY-MM-DD (set ONLY when confirmed RELEASED)
  releasedAt: string | null;
  preservationDurationDays: number;
  originalQuantityKg: number;
  allocatedQuantityKg: number;
  availableQuantityKg: number;
  unitLabel: string;
  fifoStatus: PreservationFifoStatus;
  maturationStatus: string; // Legacy status kept in sync for analytics & workflow compatibility
  holdOrCancelReason: string;
  createdAt: string;
  updatedAt: string;
}

export interface PreservationDurationMetrics {
  preservationStartDate: string;
  expectedReleaseDate: string;
  actualReleaseDate: string | null;
  totalPreservationDays: number;
  completedDays: number;
  remainingDays: number;
  progressPercent: number;
  isMaturationWindowComplete: boolean;
  isOverdueForRelease: boolean;
}

export interface BatchAllocationRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  manufacturerId: string | null;
  preservationRecordId: string;
  batchCode: string;
  productionBatchId: string | null;
  productId: string;
  productName: string;
  preservationStartDate: string;
  allocatedQuantityKg: number;
  unit: string;
  allocationStatus: BatchAllocationLifecycleStatus;
  dispatchReference: string;
  allocatedAt: string;
  dispatchedAt: string | null;
  restoredAt: string | null;
}

export interface FifoOrderItemRequest {
  productId: string;
  productName: string;
  requestedKg: number;
}

export interface PlannedBatchAllocationStep {
  preservationRecordId: string;
  batchCode: string;
  productionBatchId: string | null;
  productId: string;
  productName: string;
  preservationStartDate: string;
  allocatedQuantityKg: number;
  previousAvailableKg: number;
  remainingAvailableKg: number;
  nextAllocatedKg: number;
  nextFifoStatus: PreservationFifoStatus;
}

export type FifoAllocationPlanResult =
  | {
      ok: true;
      allocations: PlannedBatchAllocationStep[];
      skippedUntrackedProducts: string[];
    }
  | {
      ok: false;
      code: 'INSUFFICIENT_STOCK' | 'INVALID_REQUEST';
      productId?: string;
      productName?: string;
      requestedKg?: number;
      availableKg?: number;
      shortfallKg?: number;
      error: string;
    };

export interface PreservationDashboardSummary {
  totalBatches: number;
  currentlyPreserving: number;
  awaitingRelease: number;
  releasedAndAvailable: number;
  exhaustedBatches: number;
  cancelledOrOnHold: number;
  totalAvailableReleasedKg: number;
  totalAllocatedKg: number;
}

export const FIFO_STATUS_LABELS: Record<PreservationFifoStatus, string> = {
  PRESERVING: 'Preserving',
  MATURATION_IN_PROGRESS: 'Maturation In Progress',
  READY_FOR_RELEASE: 'Ready for Release',
  RELEASED: 'Released / Ready for Allocation',
  EXHAUSTED: 'Exhausted',
  CANCELLED: 'Cancelled',
  ON_HOLD: 'On Hold',
};

export function roundKg(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function normalizeIsoDate(input: string | Date | null | undefined): string {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return new Date().toISOString().slice(0, 10);
    return input.toISOString().slice(0, 10);
  }
  const raw = String(input ?? '').trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Adds whole UTC calendar days to a YYYY-MM-DD date string with zero DST drift.
 */
export function addCalendarDaysUtc(isoDate: string, days: number): string {
  const base = normalizeIsoDate(isoDate);
  const [y, m, d] = base.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d) + Math.round(days) * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Whole UTC calendar days between two YYYY-MM-DD dates (end - start).
 */
export function diffCalendarDaysUtc(endIso: string, startIso: string): number {
  const e = normalizeIsoDate(endIso);
  const s = normalizeIsoDate(startIso);
  const [ey, em, ed] = e.split('-').map(Number);
  const [sy, sm, sd] = s.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000);
}

/**
 * Computes expected release date from preservation start date and configured duration.
 * Uses UTC date math so durations stay consistent across time zones.
 */
export function computeExpectedReleaseDate(
  preservationStartDate: string,
  durationDays: number
): string {
  const safeDuration = Math.max(1, Math.round(Number(durationDays) || 14));
  // Inclusive calendar span or standard +days: e.g., Dec 1 + 10 days = Dec 10 (inclusive 10-day preservation)
  // Wait: if durationDays === 1, start Dec 1 -> Dec 1; durationDays === 10 -> Dec 1 to Dec 10 (10 calendar days).
  return addCalendarDaysUtc(preservationStartDate, Math.max(0, safeDuration - 1));
}

/**
 * Calculates exact preservation duration metrics using UTC calendar dates so
 * the same elapsed day is never double-counted and values remain consistent across time zones.
 */
export function calculatePreservationDuration(
  params: {
    preservationStartDate: string;
    expectedReleaseDate: string;
    actualReleaseDate?: string | null;
    configuredDurationDays?: number | null;
    fifoStatus?: PreservationFifoStatus;
  },
  asOfDate: string | Date = new Date()
): PreservationDurationMetrics {
  const startIso = normalizeIsoDate(params.preservationStartDate);
  const expectedIso = normalizeIsoDate(params.expectedReleaseDate);
  const actualIso = params.actualReleaseDate ? normalizeIsoDate(params.actualReleaseDate) : null;
  const todayIso = normalizeIsoDate(asOfDate);

  const inclusiveSpanDays = Math.max(1, diffCalendarDaysUtc(expectedIso, startIso) + 1);
  const configured = Number(params.configuredDurationDays ?? 0);
  const totalPreservationDays =
    Number.isFinite(configured) && configured > 0
      ? Math.round(configured)
      : inclusiveSpanDays;

  let completedDays = 0;
  if (todayIso < startIso) {
    completedDays = 0;
  } else if (todayIso >= expectedIso) {
    completedDays = totalPreservationDays;
  } else {
    // Strictly count completed whole calendar days since start without ever double-counting today
    const elapsedWholeDays = diffCalendarDaysUtc(todayIso, startIso);
    completedDays = Math.max(0, Math.min(totalPreservationDays, elapsedWholeDays));
  }

  const remainingDays = Math.max(0, totalPreservationDays - completedDays);
  const progressPercent =
    totalPreservationDays > 0
      ? Math.min(100, Math.round((completedDays / totalPreservationDays) * 100))
      : 100;

  const isMaturationWindowComplete = remainingDays === 0;
  const status = params.fifoStatus ?? 'PRESERVING';
  const isOverdueForRelease =
    isMaturationWindowComplete &&
    (status === 'PRESERVING' ||
      status === 'MATURATION_IN_PROGRESS' ||
      status === 'READY_FOR_RELEASE');

  return {
    preservationStartDate: startIso,
    expectedReleaseDate: expectedIso,
    actualReleaseDate: actualIso,
    totalPreservationDays,
    completedDays,
    remainingDays,
    progressPercent,
    isMaturationWindowComplete,
    isOverdueForRelease,
  };
}

/**
 * Derives a clear 3-letter product prefix for unique FIFO Batch IDs (e.g., AVK-20261201-001).
 */
export function deriveProductBatchPrefix(productName: string): string {
  const upper = String(productName ?? '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (upper.includes('AVAKAYA')) return 'AVK';
  if (upper.includes('GONGURA')) return 'GNG';
  if (upper.includes('LEMON') || upper.includes('NIMMA')) return 'LMN';
  if (upper.includes('TOMATO')) return 'TMT';
  if (upper.includes('GARLIC')) return 'GRL';
  if (upper.includes('GINGER') || upper.includes('ALLAM')) return 'GNR';
  if (upper.includes('RED CHILLI') || upper.includes('PANDU MIRCHI') || upper.includes('MIRCHI')) {
    return 'RCH';
  }
  if (upper.includes('AMLA') || upper.includes('USIRI')) return 'AML';
  if (upper.includes('TAMARIND') || upper.includes('CHINTAKAYA')) return 'TMR';
  if (upper.includes('MANGO')) return 'MNG';

  const letters = upper.replace(/[^A-Z]/g, '');
  return (letters + 'PKL').slice(0, 3);
}

/**
 * Formats a unique, human-readable, non-reusable preservation Batch ID:
 * `<PREFIX>-<YYYYMMDD>-<001>` (e.g., `AVK-20261201-001`).
 */
export function formatPreservationBatchCode(
  productName: string,
  preservationStartDate: string,
  sequenceNumber: number
): string {
  const prefix = deriveProductBatchPrefix(productName);
  const datePart = normalizeIsoDate(preservationStartDate).replace(/-/g, '');
  const safeSeq = Math.max(1, Math.floor(Number(sequenceNumber) || 1));
  const seqPart = String(safeSeq).padStart(3, '0');
  return `${prefix}-${datePart}-${seqPart}`;
}

/**
 * Maps canonical FIFO status to existing legacy `maturation_status` so existing
 * Analytics and 8-Step Manufacturer Workflow metrics stay 100% intact.
 */
export function mapFifoStatusToLegacyMaturationStatus(
  status: PreservationFifoStatus
): 'Not Started' | 'In Progress' | 'Ready for Quality Check' | 'On Hold' | 'Completed' {
  switch (status) {
    case 'PRESERVING':
    case 'MATURATION_IN_PROGRESS':
      return 'In Progress';
    case 'READY_FOR_RELEASE':
      return 'Ready for Quality Check';
    case 'RELEASED':
    case 'EXHAUSTED':
      return 'Completed';
    case 'ON_HOLD':
    case 'CANCELLED':
      return 'On Hold';
    default:
      return 'In Progress';
  }
}

export function normalizeFifoStatus(
  rawFifoStatus: unknown,
  legacyMaturationStatus?: unknown,
  availableKg?: number,
  allocatedKg?: number
): PreservationFifoStatus {
  const raw = String(rawFifoStatus ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');

  const valid: Set<PreservationFifoStatus> = new Set([
    'PRESERVING',
    'MATURATION_IN_PROGRESS',
    'READY_FOR_RELEASE',
    'RELEASED',
    'EXHAUSTED',
    'CANCELLED',
    'ON_HOLD',
  ]);

  if (valid.has(raw as PreservationFifoStatus)) {
    return raw as PreservationFifoStatus;
  }

  const legacy = String(legacyMaturationStatus ?? '').trim().toLowerCase();
  if (legacy === 'completed') {
    if (typeof availableKg === 'number' && availableKg <= 0 && (allocatedKg ?? 0) > 0) {
      return 'EXHAUSTED';
    }
    return 'RELEASED';
  }
  if (legacy === 'ready for quality check') return 'READY_FOR_RELEASE';
  if (legacy === 'on hold') return 'ON_HOLD';
  return 'PRESERVING';
}

export function normalizeProductKey(value: string): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Ensures FIFO allocation strictly isolates products (e.g., Mango Pickle never
 * allocates from Lemon Pickle batches).
 */
export function doesBatchMatchProduct(
  batch: Pick<PreservationBatchRecord, 'productId' | 'productName'>,
  request: Pick<FifoOrderItemRequest, 'productId' | 'productName'>
): boolean {
  const batchPid = String(batch.productId ?? '').trim().toLowerCase();
  const reqPid = String(request.productId ?? '').trim().toLowerCase();

  if (batchPid && reqPid) {
    return batchPid === reqPid;
  }

  const batchName = normalizeProductKey(batch.productName);
  const reqName = normalizeProductKey(request.productName);
  return Boolean(batchName && reqName && batchName === reqName);
}

/**
 * Strict eligibility check:
 * - Batch MUST be explicitly confirmed RELEASED
 * - Batch MUST have a recorded actualReleaseDate (never auto-allocated merely because expectedReleaseDate passed)
 * - Batch MUST have remaining availableQuantityKg > 0
 * - Blocks PRESERVING, MATURATION_IN_PROGRESS, READY_FOR_RELEASE, EXHAUSTED, CANCELLED, ON_HOLD
 */
export function isBatchEligibleForFifo(
  batch: Pick<
    PreservationBatchRecord,
    'fifoStatus' | 'actualReleaseDate' | 'availableQuantityKg'
  >
): boolean {
  if (batch.fifoStatus !== 'RELEASED') return false;
  if (!batch.actualReleaseDate || !String(batch.actualReleaseDate).trim()) return false;
  if (!Number.isFinite(batch.availableQuantityKg) || batch.availableQuantityKg <= 0) return false;
  return true;
}

/**
 * Deterministic FIFO comparator:
 * 1. Oldest original preservation start date first
 * 2. Monotonic batchSequence ascending (tie-breaker for same-day batches)
 * 3. Creation timestamp ascending
 * 4. Unique batchCode ascending
 */
export function compareBatchesFifo(
  a: Pick<
    PreservationBatchRecord,
    'preservationStartDate' | 'batchSequence' | 'createdAt' | 'batchCode'
  >,
  b: Pick<
    PreservationBatchRecord,
    'preservationStartDate' | 'batchSequence' | 'createdAt' | 'batchCode'
  >
): number {
  const dateA = normalizeIsoDate(a.preservationStartDate);
  const dateB = normalizeIsoDate(b.preservationStartDate);
  if (dateA !== dateB) return dateA < dateB ? -1 : 1;

  const seqA = Number(a.batchSequence ?? 0);
  const seqB = Number(b.batchSequence ?? 0);
  if (seqA !== seqB) return seqA - seqB;

  const tsA = Date.parse(a.createdAt || '') || 0;
  const tsB = Date.parse(b.createdAt || '') || 0;
  if (tsA !== tsB) return tsA - tsB;

  return String(a.batchCode || '').localeCompare(String(b.batchCode || ''));
}

/**
 * Computes an atomic, all-or-nothing FIFO allocation plan across one or more
 * customer order items without mutating the input array.
 *
 * - Always selects oldest eligible RELEASED batch per product first
 * - Automatically spans multiple batches when an order exceeds the oldest batch's remaining stock
 * - Never allocates unreleased, cancelled, on-hold, or exhausted batches
 * - Never allocates across different pickle products
 * - Fails atomically with `INSUFFICIENT_STOCK` if total eligible stock is short (zero partial commits)
 */
export function planFifoBatchAllocation(
  batches: PreservationBatchRecord[],
  items: FifoOrderItemRequest[],
  options: { requireTrackedBatches?: boolean } = {}
): FifoAllocationPlanResult {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      ok: false,
      code: 'INVALID_REQUEST',
      error: 'At least one order item is required for FIFO batch allocation.',
    };
  }

  // Work on a deep-enough working copy of remaining available stock so multi-item
  // orders sharing the same product deduct accurately before committing.
  const workingById = new Map<
    string,
    {
      batch: PreservationBatchRecord;
      availableKg: number;
      allocatedKg: number;
      fifoStatus: PreservationFifoStatus;
    }
  >();

  for (const b of batches) {
    workingById.set(b.id, {
      batch: b,
      availableKg: roundKg(Math.max(0, b.availableQuantityKg)),
      allocatedKg: roundKg(Math.max(0, b.allocatedQuantityKg)),
      fifoStatus: b.fifoStatus,
    });
  }

  const plannedSteps: PlannedBatchAllocationStep[] = [];
  const skippedUntrackedProducts: string[] = [];

  for (const item of items) {
    const requestedKg = roundKg(Number(item.requestedKg));
    if (!Number.isFinite(requestedKg) || requestedKg <= 0) {
      return {
        ok: false,
        code: 'INVALID_REQUEST',
        productId: item.productId,
        productName: item.productName,
        error: `Requested quantity for ${item.productName || item.productId} must be greater than 0 kg.`,
      };
    }

    const matchingAll = Array.from(workingById.values()).filter(
      (w) => w.fifoStatus !== 'CANCELLED' && doesBatchMatchProduct(w.batch, item)
    );

    if (matchingAll.length === 0 && !options.requireTrackedBatches) {
      skippedUntrackedProducts.push(item.productId || item.productName);
      continue;
    }

    const eligibleSorted = matchingAll
      .filter((w) =>
        isBatchEligibleForFifo({
          fifoStatus: w.fifoStatus,
          actualReleaseDate: w.batch.actualReleaseDate,
          availableQuantityKg: w.availableKg,
        })
      )
      .sort((a, b) => compareBatchesFifo(a.batch, b.batch));

    const totalAvailableKg = roundKg(
      eligibleSorted.reduce((sum, w) => sum + w.availableKg, 0)
    );

    if (totalAvailableKg < requestedKg) {
      return {
        ok: false,
        code: 'INSUFFICIENT_STOCK',
        productId: item.productId,
        productName: item.productName,
        requestedKg,
        availableKg: totalAvailableKg,
        shortfallKg: roundKg(requestedKg - totalAvailableKg),
        error: `Insufficient released FIFO stock for ${item.productName || item.productId}: requested ${requestedKg} kg, only ${totalAvailableKg} kg available across eligible released batches.`,
      };
    }

    let remainingKg = requestedKg;
    for (const candidate of eligibleSorted) {
      if (remainingKg <= 0) break;
      const takeKg = roundKg(Math.min(candidate.availableKg, remainingKg));
      if (takeKg <= 0) continue;

      const prevAvail = candidate.availableKg;
      const nextAvail = roundKg(Math.max(0, prevAvail - takeKg));
      const nextAlloc = roundKg(candidate.allocatedKg + takeKg);
      const nextStatus: PreservationFifoStatus = nextAvail <= 0 ? 'EXHAUSTED' : 'RELEASED';

      candidate.availableKg = nextAvail;
      candidate.allocatedKg = nextAlloc;
      candidate.fifoStatus = nextStatus;

      plannedSteps.push({
        preservationRecordId: candidate.batch.id,
        batchCode: candidate.batch.batchCode,
        productionBatchId: candidate.batch.productionBatchId,
        productId: item.productId || candidate.batch.productId,
        productName: item.productName || candidate.batch.productName,
        preservationStartDate: candidate.batch.preservationStartDate,
        allocatedQuantityKg: takeKg,
        previousAvailableKg: prevAvail,
        remainingAvailableKg: nextAvail,
        nextAllocatedKg: nextAlloc,
        nextFifoStatus: nextStatus,
      });

      remainingKg = roundKg(Math.max(0, remainingKg - takeKg));
    }
  }

  return {
    ok: true,
    allocations: plannedSteps,
    skippedUntrackedProducts,
  };
}

/**
 * Applies a validated FIFO plan atomically to an in-memory batch collection and
 * returns updated batches + allocation ledger rows.
 */
export function applyFifoAllocationPlan(params: {
  batches: PreservationBatchRecord[];
  plan: Extract<FifoAllocationPlanResult, { ok: true }>;
  orderId: string;
  orderNumber: string;
  nowIso?: string;
}): {
  updatedBatches: PreservationBatchRecord[];
  allocationRecords: BatchAllocationRecord[];
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const batchById = new Map<string, PreservationBatchRecord>(
    params.batches.map((b) => [b.id, { ...b }])
  );
  const allocationRecords: BatchAllocationRecord[] = [];

  for (let i = 0; i < params.plan.allocations.length; i += 1) {
    const step = params.plan.allocations[i];
    const target = batchById.get(step.preservationRecordId);
    if (!target) continue;

    target.allocatedQuantityKg = step.nextAllocatedKg;
    target.availableQuantityKg = step.remainingAvailableKg;
    target.fifoStatus = step.nextFifoStatus;
    target.maturationStatus = mapFifoStatusToLegacyMaturationStatus(step.nextFifoStatus);
    target.updatedAt = nowIso;

    allocationRecords.push({
      id: `alloc-${params.orderId}-${step.batchCode}-${i + 1}`,
      orderId: params.orderId,
      orderNumber: params.orderNumber,
      manufacturerId: target.manufacturerId || null,
      preservationRecordId: target.id,
      batchCode: step.batchCode,
      productionBatchId: step.productionBatchId,
      productId: step.productId,
      productName: step.productName,
      preservationStartDate: step.preservationStartDate,
      allocatedQuantityKg: step.allocatedQuantityKg,
      unit: target.unitLabel || 'kg',
      allocationStatus: 'ALLOCATED',
      dispatchReference: '',
      allocatedAt: nowIso,
      dispatchedAt: null,
      restoredAt: null,
    });
  }

  return {
    updatedBatches: params.batches.map((b) => batchById.get(b.id) ?? b),
    allocationRecords,
  };
}

/**
 * Restores pre-dispatch (`ALLOCATED`) quantities back to their original batches
 * on order cancellation. Never restores already `DISPATCHED` stock.
 */
export function restoreFifoAllocationsOnCancel(params: {
  batches: PreservationBatchRecord[];
  allocations: BatchAllocationRecord[];
  orderId: string;
  nowIso?: string;
}): {
  updatedBatches: PreservationBatchRecord[];
  updatedAllocations: BatchAllocationRecord[];
  restoredCount: number;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const batchById = new Map<string, PreservationBatchRecord>(
    params.batches.map((b) => [b.id, { ...b }])
  );
  let restoredCount = 0;

  const updatedAllocations = params.allocations.map((alloc) => {
    if (alloc.orderId !== params.orderId || alloc.allocationStatus !== 'ALLOCATED') {
      return alloc;
    }
    const target = batchById.get(alloc.preservationRecordId);
    if (target) {
      const nextAlloc = roundKg(Math.max(0, target.allocatedQuantityKg - alloc.allocatedQuantityKg));
      const nextAvail = roundKg(
        Math.min(target.originalQuantityKg, target.availableQuantityKg + alloc.allocatedQuantityKg)
      );
      target.allocatedQuantityKg = nextAlloc;
      target.availableQuantityKg = nextAvail;
      if (target.fifoStatus === 'EXHAUSTED' && nextAvail > 0) {
        target.fifoStatus = 'RELEASED';
      }
      target.updatedAt = nowIso;
    }
    restoredCount += 1;
    return {
      ...alloc,
      allocationStatus: 'RESTORED' as const,
      restoredAt: nowIso,
    };
  });

  return {
    updatedBatches: params.batches.map((b) => batchById.get(b.id) ?? b),
    updatedAllocations,
    restoredCount,
  };
}

/**
 * Lightweight promise-chain mutex to serialize concurrent FIFO allocations in-process
 * (complements PostgreSQL FOR UPDATE row locking).
 */
export class FifoAllocationMutex {
  private tail: Promise<void> = Promise.resolve();

  async runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await task();
    } finally {
      release();
    }
  }
}

export function computePreservationDashboardSummary(
  batches: PreservationBatchRecord[]
): PreservationDashboardSummary {
  let currentlyPreserving = 0;
  let awaitingRelease = 0;
  let releasedAndAvailable = 0;
  let exhaustedBatches = 0;
  let cancelledOrOnHold = 0;
  let totalAvailableReleasedKg = 0;
  let totalAllocatedKg = 0;

  for (const b of batches) {
    totalAllocatedKg += Math.max(0, b.allocatedQuantityKg);
    switch (b.fifoStatus) {
      case 'PRESERVING':
      case 'MATURATION_IN_PROGRESS':
        currentlyPreserving += 1;
        break;
      case 'READY_FOR_RELEASE':
        awaitingRelease += 1;
        break;
      case 'RELEASED':
        if (b.availableQuantityKg > 0) {
          releasedAndAvailable += 1;
          totalAvailableReleasedKg += b.availableQuantityKg;
        } else {
          exhaustedBatches += 1;
        }
        break;
      case 'EXHAUSTED':
        exhaustedBatches += 1;
        break;
      case 'CANCELLED':
      case 'ON_HOLD':
        cancelledOrOnHold += 1;
        break;
    }
  }

  return {
    totalBatches: batches.length,
    currentlyPreserving,
    awaitingRelease,
    releasedAndAvailable,
    exhaustedBatches,
    cancelledOrOnHold,
    totalAvailableReleasedKg: roundKg(totalAvailableReleasedKg),
    totalAllocatedKg: roundKg(totalAllocatedKg),
  };
}

export type PreservationStatusFilter = 'ALL' | PreservationFifoStatus;

export function filterPreservationBatches(
  batches: PreservationBatchRecord[],
  options: { status?: PreservationStatusFilter; query?: string }
): PreservationBatchRecord[] {
  const statusFilter = options.status && options.status !== 'ALL' ? options.status : null;
  const q = String(options.query ?? '').trim().toLowerCase();

  return batches
    .filter((b) => {
      if (statusFilter) {
        if (statusFilter === 'PRESERVING') {
          if (b.fifoStatus !== 'PRESERVING' && b.fifoStatus !== 'MATURATION_IN_PROGRESS') {
            return false;
          }
        } else if (b.fifoStatus !== statusFilter) {
          return false;
        }
      }
      if (q) {
        const haystack = [
          b.batchCode,
          b.productionBatchId ?? '',
          b.productName,
          b.preservationStartDate,
          b.expectedReleaseDate,
          b.actualReleaseDate ?? '',
          b.storageLocation,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort(compareBatchesFifo);
}

/**
 * Computes 1-based FIFO allocation queue rank per product among currently eligible
 * RELEASED batches (Rank #1 = next batch that will be allocated automatically).
 */
export function computeFifoQueueRanks(
  batches: PreservationBatchRecord[]
): Map<string, number> {
  const rankMap = new Map<string, number>();
  const byProduct = new Map<string, PreservationBatchRecord[]>();

  for (const b of batches) {
    if (!isBatchEligibleForFifo(b)) continue;
    const key = (b.productId || normalizeProductKey(b.productName)).toLowerCase();
    const list = byProduct.get(key) ?? [];
    list.push(b);
    byProduct.set(key, list);
  }

  for (const list of byProduct.values()) {
    list.sort(compareBatchesFifo);
    list.forEach((b, idx) => {
      rankMap.set(b.id, idx + 1);
    });
  }

  return rankMap;
}
