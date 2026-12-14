import {
  BatchCuringPlan,
  BatchDateHistoryEntry,
  BatchIngredientAllocation,
  BatchPackagingLine,
  BatchProcessStage,
  BatchQualityCheckItem,
  BatchReconciliationRecord,
  BatchTimelineEvent,
  CanonicalIngredientUnit,
  CartItem,
  CustomerProduct,
  CuringStatus,
  FinishedBatchInventoryLot,
  ManufacturerInventoryLot,
  PickleRecipe,
  PlantEmployee,
  ProductionBatch,
  ReleaseReadinessBlocker,
  ReleaseReadinessResult,
  Role,
  SelectedLotAllocation,
} from '@/types';

export const DEFAULT_MANUFACTURER_TIMEZONE = 'Asia/Kolkata';

export function generateBatchId(productName: string, existingIds: string[] = []): string {
  const cleaned = productName.replace(/[^A-Za-z]/g, '').toUpperCase();
  const code = (cleaned.slice(0, 3) || 'BAT').padEnd(3, 'X');
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const datePart = `${yy}${mm}${dd}`;
  let seq = 1;
  while (seq < 999) {
    const candidate = `BAT-${code}-${datePart}-${String(seq).padStart(2, '0')}`;
    if (!existingIds.includes(candidate)) return candidate;
    seq += 1;
  }
  return `BAT-${code}-${datePart}-${Math.floor(100 + Math.random() * 899)}`;
}

export function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function isSameUnitFamily(a: CanonicalIngredientUnit, b: CanonicalIngredientUnit): boolean {
  const mass = a === 'kg' || a === 'g';
  const bMass = b === 'kg' || b === 'g';
  return mass === bMass;
}

/**
 * Converts quantities strictly within compatible unit families (mass kg<->g, volume L<->ml).
 * Returns null if units are incompatible so cross-unit percentages are never calculated.
 */
export function convertWithinUnitFamily(
  qty: number,
  from: CanonicalIngredientUnit,
  to: CanonicalIngredientUnit
): number | null {
  if (from === to) return roundQty(qty);
  if (from === 'kg' && to === 'g') return roundQty(qty * 1000);
  if (from === 'g' && to === 'kg') return roundQty(qty / 1000);
  if (from === 'L' && to === 'ml') return roundQty(qty * 1000);
  if (from === 'ml' && to === 'L') return roundQty(qty / 1000);
  return null;
}

export function formatQtyWithUnit(qty: number, unit: CanonicalIngredientUnit): string {
  const rounded = roundQty(qty);
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(2).replace(/\.?0+$/, '')} ${unit}`;
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = isoDate && /^\d{4}-\d{2}-\d{2}/.test(isoDate)
    ? new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)
    : new Date();
  if (Number.isNaN(base.getTime())) return getTodayIsoDate();
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate) || months <= 0) {
    return getTodayIsoDate();
  }
  const [yStr, mStr, dStr] = isoDate.slice(0, 10).split('-');
  const year = Number(yStr);
  const monthIndex = Number(mStr) - 1;
  const day = Number(dStr);
  const targetMonthIndex = monthIndex + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInTargetMonth);
  const result = new Date(Date.UTC(targetYear, normalizedMonth, clampedDay));
  return result.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${toIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(isoOrTimestamp?: string, timezone = DEFAULT_MANUFACTURER_TIMEZONE): string {
  if (!isoOrTimestamp) return 'Not recorded';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrTimestamp)) {
    const dt = new Date(`${isoOrTimestamp}T00:00:00Z`);
    if (Number.isNaN(dt.getTime())) return isoOrTimestamp;
    return dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  const dt = new Date(isoOrTimestamp);
  if (Number.isNaN(dt.getTime())) return isoOrTimestamp;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  });
}

export interface LotEligibilityCheck {
  eligible: boolean;
  reason?: string;
  isExpired: boolean;
  effectiveAvailable: number;
}

export function evaluateLotEligibility(
  lot: ManufacturerInventoryLot,
  todayIso = getTodayIsoDate()
): LotEligibilityCheck {
  const effectiveAvailable = Math.max(0, roundQty(lot.availableQty - lot.reservedQty));
  const isExpired = Boolean(lot.expiryDate && lot.expiryDate < todayIso) || lot.qualityStatus === 'Expired';

  if (lot.qualityStatus === 'Rejected') {
    return { eligible: false, reason: 'Rejected lot cannot be allocated.', isExpired, effectiveAvailable };
  }
  if (lot.qualityStatus === 'Quarantined') {
    return { eligible: false, reason: 'Quarantined lot is on QA hold.', isExpired, effectiveAvailable };
  }
  if (lot.qualityStatus === 'Pending Inspection') {
    return { eligible: false, reason: 'Awaiting incoming QA acceptance.', isExpired, effectiveAvailable };
  }
  if (isExpired) {
    return { eligible: false, reason: `Expired (${lot.expiryDate ?? 'past best-before'}).`, isExpired: true, effectiveAvailable };
  }
  if (effectiveAvailable <= 0) {
    return { eligible: false, reason: 'No unreserved stock available.', isExpired: false, effectiveAvailable: 0 };
  }
  return { eligible: true, isExpired: false, effectiveAvailable };
}

export function buildScaledAllocations(
  recipe: PickleRecipe,
  targetKg: number,
  lotPicksByIngredient: Record<string, SelectedLotAllocation[]>,
  existingAllocations: BatchIngredientAllocation[] = [],
  lots: ManufacturerInventoryLot[] = []
): BatchIngredientAllocation[] {
  const scalingFactor = targetKg / Math.max(recipe.baseYieldKg, 1);

  return recipe.ingredients.map((req) => {
    const existing = existingAllocations.find((a) => a.ingredientName === req.ingredientName);
    const requiredQty = roundQty(req.quantity * scalingFactor);
    const plannedQty = existing?.plannedQty && existing.plannedQty > 0 ? existing.plannedQty : requiredQty;
    const picks = lotPicksByIngredient[req.ingredientName] ?? [];

    let allocatedQty = 0;
    for (const pick of picks) {
      const converted = convertWithinUnitFamily(pick.allocatedQty, pick.unit, req.unit);
      if (converted !== null) allocatedQty += converted;
    }
    allocatedQty = roundQty(allocatedQty);

    const matchingLots = lots.filter(
      (l) =>
        l.materialName.toLowerCase() === req.ingredientName.toLowerCase() &&
        evaluateLotEligibility(l).eligible
    );
    const totalAvailableForMaterial = roundQty(
      matchingLots.reduce((sum, l) => {
        const eff = Math.max(0, l.availableQty - l.reservedQty);
        const conv = convertWithinUnitFamily(eff, l.unit, req.unit);
        return sum + (conv ?? 0);
      }, 0)
    );

    const varianceQty = roundQty(allocatedQty - requiredQty);
    const isDeviated = Math.abs(varianceQty) > 0.001 && picks.length > 0;
    let allocationStatus: BatchIngredientAllocation['allocationStatus'] = 'Pending';
    if (picks.length === 0) {
      allocationStatus = totalAvailableForMaterial < requiredQty ? 'Insufficient' : 'Pending';
    } else if (Math.abs(varianceQty) <= 0.001) {
      allocationStatus = 'Exact';
    } else if (allocatedQty < requiredQty && totalAvailableForMaterial < requiredQty) {
      allocationStatus = 'Insufficient';
    } else if (isDeviated) {
      allocationStatus = 'Deviated';
    }

    return {
      id: existing?.id ?? `alloc-${req.id}`,
      ingredientName: req.ingredientName,
      requiredQty,
      plannedQty,
      allocatedQty,
      actualConsumedQty: existing?.actualConsumedQty,
      returnedQty: existing?.returnedQty,
      returnReason: existing?.returnReason,
      returnedAt: existing?.returnedAt,
      returnedBy: existing?.returnedBy,
      unit: req.unit,
      selectedLots: picks,
      varianceQty,
      allocationStatus,
      deviationReason: existing?.deviationReason ?? '',
      deviationApproved: existing?.deviationApproved ?? false,
      deviationApprovedBy: existing?.deviationApprovedBy ?? '',
    };
  });
}

export function buildStagesFromRecipe(
  recipe: PickleRecipe,
  plannedStartDate: string,
  leadOperator: string,
  supportingOperators: string[]
): BatchProcessStage[] {
  let cursorMs = new Date(`${plannedStartDate}T08:00:00`).getTime();
  if (Number.isNaN(cursorMs)) cursorMs = Date.now();

  return recipe.stages.map((st, idx) => {
    const startIso = new Date(cursorMs).toISOString();
    const durationMs = Math.max(1, st.defaultDurationHours) * 60 * 60 * 1000;
    const endIso = new Date(cursorMs + durationMs).toISOString();
    cursorMs += durationMs;

    const assignedOperator =
      idx === 0 || idx >= recipe.stages.length - 3
        ? leadOperator
        : supportingOperators[idx % Math.max(supportingOperators.length, 1)] || leadOperator;

    return {
      id: `stg-${st.stageNumber}`,
      stageNumber: st.stageNumber,
      title: st.title,
      assignedOperator,
      plannedStartAt: startIso,
      expectedCompletionAt: endIso,
      status: 'Not Started',
      observations: '',
      supervisorVerified: false,
      requiresSupervisorVerification: st.requiresSupervisorVerification,
    };
  });
}

export function buildQualityChecklistFromRecipe(recipe: PickleRecipe): BatchQualityCheckItem[] {
  return recipe.qualityChecks.map((checkName, idx) => ({
    id: `qc-item-${idx + 1}`,
    name: checkName,
    applicable: true,
    acceptanceCriteria: `Verified per ${recipe.recipeName} (${recipe.version}) plant SOP`,
    expectedCriteria: `Meets ${recipe.recipeName} (${recipe.version}) manufacturer specification`,
    actualResult: '',
    status: 'Pending',
    approvalStatus: 'Pending',
  }));
}

export function calculateExpectedCuringCompletion(startDateTime: string, durationDays: number): string {
  const startDatePart = startDateTime.slice(0, 10);
  return addDaysToIsoDate(startDatePart, Math.max(0, durationDays));
}

export function buildPlannedCuringInspections(startDateTime: string, durationDays: number): string[] {
  if (durationDays <= 0) return [];
  const startDate = startDateTime.slice(0, 10);
  const dates: string[] = [];
  const interval = durationDays >= 10 ? 5 : Math.max(2, Math.floor(durationDays / 2));
  for (let d = interval; d < durationDays; d += interval) {
    dates.push(addDaysToIsoDate(startDate, d));
  }
  dates.push(addDaysToIsoDate(startDate, durationDays));
  return Array.from(new Set(dates));
}

export interface ComputedCuringMetrics {
  currentDay: number;
  totalDays: number;
  daysRemaining: number;
  nextInspectionDate: string | null;
  effectiveExpectedCompletion: string;
  derivedStatus: CuringStatus;
}

/**
 * Computes live curing timeline metrics.
 * Reaching expected completion date NEVER auto-approves the batch for sale.
 */
export function computeCuringMetrics(
  curing: BatchCuringPlan,
  todayIso = getTodayIsoDate()
): ComputedCuringMetrics {
  if (!curing.curingRequired) {
    return {
      currentDay: 0,
      totalDays: 0,
      daysRemaining: 0,
      nextInspectionDate: null,
      effectiveExpectedCompletion: 'Not Applicable',
      derivedStatus: 'Not Applicable',
    };
  }

  const startIso = curing.startDateTime.slice(0, 10);
  const effectiveExpectedCompletion = curing.revisedCompletionDate || curing.expectedCompletionDate;
  const totalDays = Math.max(1, diffDaysIso(startIso, effectiveExpectedCompletion) || curing.expectedDurationDays);

  if (curing.status === 'Completed' && curing.actualCompletionDate) {
    return {
      currentDay: totalDays,
      totalDays,
      daysRemaining: 0,
      nextInspectionDate: null,
      effectiveExpectedCompletion,
      derivedStatus: curing.finalApprovalDate ? 'Completed' : 'Quality Review Required',
    };
  }

  const elapsed = diffDaysIso(startIso, todayIso);
  const currentDay = Math.max(0, Math.min(totalDays, elapsed));
  const daysRemaining = Math.max(0, diffDaysIso(todayIso, effectiveExpectedCompletion));

  const uncompletedInspections = curing.plannedInspectionDates.filter(
    (d) => !curing.actualInspectionDates.includes(d)
  );
  const nextInspectionDate = uncompletedInspections[0] ?? null;

  let derivedStatus: CuringStatus = curing.status;
  if (curing.status === 'Not Started' && elapsed < 0) {
    derivedStatus = 'Not Started';
  } else if (curing.revisedCompletionDate && todayIso < curing.revisedCompletionDate) {
    derivedStatus = 'Extended';
  } else if (todayIso >= effectiveExpectedCompletion) {
    derivedStatus = curing.finalApprovalDate ? 'Completed' : 'Expected Completion Reached';
  } else if (nextInspectionDate && todayIso >= nextInspectionDate) {
    derivedStatus = 'Inspection Due';
  } else if (elapsed >= 0) {
    derivedStatus = 'In Progress';
  }

  return {
    currentDay,
    totalDays,
    daysRemaining,
    nextInspectionDate,
    effectiveExpectedCompletion,
    derivedStatus,
  };
}

export function parseJarGrams(jarSizeLabel: string): number {
  const lower = (jarSizeLabel || '').toLowerCase();
  const match = lower.match(/(\d+(?:\.\d+)?)\s*(kg|g)/);
  if (match) {
    const val = Number(match[1]);
    return Math.max(50, Math.round(match[2] === 'kg' ? val * 1000 : val));
  }
  return 500;
}

export function estimatePlannedJars(targetKg: number, jarSizeLabel: string): number {
  const gramsPerJar = parseJarGrams(jarSizeLabel);
  return Math.max(1, Math.floor((targetKg * 1000) / Math.max(gramsPerJar, 50)));
}

export function buildInitialDateHistory(params: {
  createdAt: string;
  plannedStartDate: string;
  expectedCompletionDate: string;
  allocations: BatchIngredientAllocation[];
  curing: BatchCuringPlan;
  packagingPlannedDate: string;
  actorName: string;
}): BatchDateHistoryEntry[] {
  const entries: BatchDateHistoryEntry[] = [
    {
      id: `dh-batch-create-${Date.now()}`,
      domain: 'batch',
      eventLabel: 'Batch record created',
      dateKind: 'actual',
      recordedAt: params.createdAt,
      actorName: params.actorName,
    },
    {
      id: `dh-batch-pstart-${Date.now()}`,
      domain: 'batch',
      eventLabel: 'Planned production start',
      dateKind: 'planned',
      recordedAt: params.plannedStartDate,
      actorName: params.actorName,
    },
    {
      id: `dh-batch-pend-${Date.now()}`,
      domain: 'batch',
      eventLabel: 'Expected production completion',
      dateKind: 'planned',
      recordedAt: params.expectedCompletionDate,
      actorName: params.actorName,
    },
  ];

  params.allocations.forEach((alloc, idx) => {
    alloc.selectedLots.forEach((lot, lIdx) => {
      entries.push({
        id: `dh-lot-${idx}-${lIdx}-${Date.now()}`,
        domain: 'raw_material',
        eventLabel: `${alloc.ingredientName} (${lot.lotId}) allocated`,
        dateKind: 'actual',
        recordedAt: lot.allocatedAt || params.createdAt,
        actorName: params.actorName,
        note: `Received ${lot.receivedDate} · Inspected ${lot.inspectionDate}`,
      });
    });
  });

  if (params.curing.curingRequired) {
    entries.push({
      id: `dh-cure-start-${Date.now()}`,
      domain: 'curing',
      eventLabel: `Planned curing start (${params.curing.expectedDurationDays} days)`,
      dateKind: 'planned',
      recordedAt: params.curing.startDateTime,
      actorName: params.actorName,
      note: params.curing.method,
    });
    entries.push({
      id: `dh-cure-end-${Date.now()}`,
      domain: 'curing',
      eventLabel: 'Expected curing completion',
      dateKind: 'planned',
      recordedAt: params.curing.expectedCompletionDate,
      actorName: params.actorName,
      note: 'Requires final QA approval before release',
    });
  }

  entries.push({
    id: `dh-pkg-plan-${Date.now()}`,
    domain: 'packaging',
    eventLabel: 'Planned packaging & jar filling',
    dateKind: 'planned',
    recordedAt: params.packagingPlannedDate,
    actorName: params.actorName,
  });

  return entries;
}

// ============================================================================
// PHASE 2 ENGINE: ROLE GATES, PACKAGING, RECONCILIATION, DATES, RELEASE & FEFO
// ============================================================================

export function isAuthorizedQaApprover(
  staffRole?: PlantEmployee['role'] | string,
  portalRole?: Role
): { authorized: boolean; reason?: string } {
  if (portalRole && portalRole !== 'manufacturer' && portalRole !== 'verification_admin') {
    return {
      authorized: false,
      reason: 'Authenticated Manufacturer or Admin session is required for QA approval and release.',
    };
  }
  if (staffRole !== 'QA Inspector' && staffRole !== 'Supervisor') {
    return {
      authorized: false,
      reason: `Active staff role "${staffRole || 'Operator'}" cannot approve QC, release batches, or publish stock. Switch to an active QA Inspector or Supervisor.`,
    };
  }
  return { authorized: true };
}

export function calculatePackagedKgFromLines(lines: BatchPackagingLine[] = []): number {
  const totalGrams = lines.reduce(
    (sum, line) => sum + Math.max(0, line.acceptedJars || 0) * Math.max(50, line.jarGrams || parseJarGrams(line.jarSize)),
    0
  );
  return roundQty(totalGrams / 1000);
}

export function computeBatchReconciliation(params: {
  targetKg: number;
  preparedKg: number;
  finishedKg: number;
  samplesKg: number;
  processWastageKg: number;
  packagingLossKg: number;
  rejectedKg: number;
  packagingLines: BatchPackagingLine[];
  varianceExplanation?: string;
}): BatchReconciliationRecord {
  const targetKg = Math.max(0, roundQty(params.targetKg));
  const preparedKg = Math.max(0, roundQty(params.preparedKg));
  const finishedKg = Math.max(0, roundQty(params.finishedKg));
  const samplesKg = Math.max(0, roundQty(params.samplesKg));
  const processWastageKg = Math.max(0, roundQty(params.processWastageKg));
  const packagingLossFromLines = roundQty(
    (params.packagingLines ?? []).reduce((sum, l) => sum + Math.max(0, l.packagingWastageKg || 0), 0)
  );
  const packagingLossKg = Math.max(packagingLossFromLines, Math.max(0, roundQty(params.packagingLossKg)));
  const rejectedKg = Math.max(0, roundQty(params.rejectedKg));
  const packagedKg = calculatePackagedKgFromLines(params.packagingLines);

  const acceptedKg = Math.max(0, roundQty(finishedKg - rejectedKg - samplesKg));
  const remainingUnpackagedKg = Math.max(0, roundQty(acceptedKg - packagedKg));
  const varianceKg = roundQty(finishedKg - targetKg);
  const variancePct = targetKg > 0 ? roundQty((varianceKg / targetKg) * 100) : 0;
  const thresholdKg = Math.max(0.5, roundQty(targetKg * 0.05));
  const overPackaged = packagedKg > roundQty(acceptedKg + 0.05);
  const requiresExplanation = Math.abs(varianceKg) > thresholdKg || overPackaged;

  return {
    targetKg,
    preparedKg,
    finishedKg,
    samplesKg,
    processWastageKg,
    packagingLossKg,
    rejectedKg,
    acceptedKg,
    packagedKg,
    remainingUnpackagedKg,
    varianceKg,
    variancePct,
    requiresExplanation,
    varianceExplanation: (params.varianceExplanation || '').trim(),
    updatedAt: new Date().toISOString(),
  };
}

export function deriveBatchDatesFromPackaging(
  batch: ProductionBatch,
  recipe?: PickleRecipe
): {
  packagingDate?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  shelfLifeLabel?: string;
} {
  const lines = batch.packagingLines ?? [];
  const completedDates = lines
    .map((l) => l.packagingCompletionDate || l.fillingDate)
    .filter((d): d is string => Boolean(d))
    .map((d) => d.slice(0, 10))
    .sort();

  const fallbackPlanCompletion = batch.packagingPlan?.completionDate?.slice(0, 10);
  const packagingDate = completedDates.length > 0
    ? completedDates[completedDates.length - 1]
    : fallbackPlanCompletion;

  if (!packagingDate || !recipe || !recipe.shelfLifeMonths || recipe.shelfLifeMonths <= 0) {
    return {
      packagingDate,
      manufacturingDate: batch.manufacturingDate,
      expiryDate: batch.expiryDate,
      shelfLifeLabel: recipe?.shelfLifeLabel,
    };
  }

  const manufacturingDate = packagingDate;
  const expiryDate = addMonthsToIsoDate(manufacturingDate, recipe.shelfLifeMonths);
  return {
    packagingDate,
    manufacturingDate,
    expiryDate,
    shelfLifeLabel: recipe.shelfLifeLabel,
  };
}

export function isQualityCheckResolvedPass(item: BatchQualityCheckItem): boolean {
  if (!item.applicable) return true;
  if (item.approvalStatus === 'Rejected' || item.approvalStatus === 'Reinspection Requested') {
    return false;
  }
  if (item.status === 'Pending') return false;
  if (item.status === 'Fail') {
    return Boolean(
      item.correctiveAction?.trim() &&
      item.reinspectionResult?.toLowerCase().includes('pass') &&
      item.approvalStatus === 'Approved'
    );
  }
  if (item.status === 'Warning') {
    return item.approvalStatus === 'Approved';
  }
  return item.status === 'Pass';
}

export function evaluateBatchReleaseReadiness(
  batch: ProductionBatch,
  recipe?: PickleRecipe,
  actorStaffRole?: PlantEmployee['role'] | string
): ReleaseReadinessResult {
  const blockers: ReleaseReadinessBlocker[] = [];
  const totalChecks = 7;

  if (batch.releasedAt || batch.status === 'COMPLETED') {
    blockers.push({
      code: 'ALREADY_RELEASED',
      title: 'Batch already released',
      detail: 'Duplicate release and duplicate stock creation are blocked.',
    });
  }

  // 1. Required process stages incomplete
  const stages = batch.stages ?? [];
  const incompleteStages = stages.filter(
    (s) =>
      (s.status !== 'Completed' && s.status !== 'Verified') ||
      (s.requiresSupervisorVerification && !s.supervisorVerified)
  );
  if (stages.length === 0 || incompleteStages.length > 0) {
    blockers.push({
      code: 'STAGES_INCOMPLETE',
      title: 'Required process stages incomplete',
      detail:
        stages.length === 0
          ? 'No execution stages found for this batch.'
          : `${incompleteStages.length} stage(s) still require completion or supervisor verification.`,
    });
  }

  // 2. Required materials unverified
  const allocations = batch.allocations ?? [];
  const requiredNames = new Set(
    (recipe?.ingredients ?? [])
      .filter((i) => !i.isOptional)
      .map((i) => i.ingredientName.toLowerCase())
  );
  const unverifiedAllocations = allocations.filter((a) => {
    const isReq = requiredNames.size === 0 || requiredNames.has(a.ingredientName.toLowerCase());
    if (!isReq) return false;
    const hasLotOrConsumption = a.selectedLots.length > 0 || (a.actualConsumedQty ?? 0) > 0;
    const hasUnapprovedDeviation = a.allocationStatus === 'Deviated' && !a.deviationApproved;
    return !hasLotOrConsumption || a.allocationStatus === 'Pending' || a.allocationStatus === 'Insufficient' || hasUnapprovedDeviation;
  });
  if (unverifiedAllocations.length > 0) {
    blockers.push({
      code: 'MATERIALS_UNVERIFIED',
      title: 'Required materials unverified',
      detail: `${unverifiedAllocations.map((a) => a.ingredientName).join(', ')} require lot verification or deviation approval.`,
    });
  }

  // 3. Required curing incomplete or unapproved
  if (batch.curing?.curingRequired) {
    const curingDone =
      batch.curing.status === 'Completed' &&
      Boolean(batch.curing.actualCompletionDate) &&
      Boolean(batch.curing.finalApprovalDate);
    if (!curingDone) {
      blockers.push({
        code: 'CURING_INCOMPLETE',
        title: 'Required curing incomplete or awaiting QA approval',
        detail: 'Record actual curing completion and authorised final curing QA sign-off.',
      });
    }
  }

  // 4. Mandatory inspections missing
  const qcChecks = (batch.qualityPlan ?? []).filter((q) => q.applicable);
  const missingQc = qcChecks.filter((q) => q.status === 'Pending');
  if (qcChecks.length === 0 || missingQc.length > 0) {
    blockers.push({
      code: 'MANDATORY_QC_MISSING',
      title: 'Mandatory quality inspections missing',
      detail:
        qcChecks.length === 0
          ? 'No applicable quality checks configured.'
          : `${missingQc.length} mandatory quality inspection(s) remain Pending.`,
    });
  }

  // 5. Failed quality checks unresolved
  const unresolvedFailedQc = qcChecks.filter((q) => q.status !== 'Pending' && !isQualityCheckResolvedPass(q));
  if (unresolvedFailedQc.length > 0) {
    blockers.push({
      code: 'QC_FAILURES_UNRESOLVED',
      title: 'Quality check failures or holds unresolved',
      detail: `${unresolvedFailedQc.map((q) => q.name).join(', ')} require corrective action, passing reinspection, and QA approval.`,
    });
  }

  // 6. Packaging requirements & reconciliation incomplete
  const lines = batch.packagingLines ?? [];
  const completedAcceptedLines = lines.filter(
    (l) => l.acceptedJars > 0 && Boolean(l.packagingCompletionDate) && l.finalInspectionPassed
  );
  const derivedDates = deriveBatchDatesFromPackaging(batch, recipe);
  const recon = batch.reconciliation;
  const reconBlocked =
    Boolean(recon && recon.requiresExplanation && recon.varianceExplanation.trim().length < 5) ||
    Boolean(recon && recon.packagedKg > recon.acceptedKg + 0.05);

  if (
    completedAcceptedLines.length === 0 ||
    !derivedDates.manufacturingDate ||
    !derivedDates.expiryDate ||
    reconBlocked
  ) {
    blockers.push({
      code: 'PACKAGING_INCOMPLETE',
      title: 'Packaging, date records, or reconciliation incomplete',
      detail: reconBlocked
        ? 'Reconciliation has an unexplained variance or packaged kg exceeds accepted yield.'
        : 'At least one packaging line must complete filling, pass final packaging inspection, and derive recipe Mfg/Expiry dates.',
    });
  }

  // 7. Authorised final approval gate
  if (actorStaffRole) {
    const authCheck = isAuthorizedQaApprover(actorStaffRole);
    if (!authCheck.authorized) {
      blockers.push({
        code: 'APPROVER_UNAUTHORIZED',
        title: 'Authorised QA / Supervisor role required',
        detail: authCheck.reason || 'Switch active staff role to QA Inspector or Supervisor.',
      });
    }
  }

  return {
    canRelease: blockers.length === 0,
    blockers,
    checksPassed: Math.max(0, totalChecks - blockers.length),
    checksTotal: totalChecks,
  };
}

export function createTimelineEvent(params: {
  batchId: string;
  eventType: string;
  actorName: string;
  actorRole: string;
  previousValue: string;
  newValue: string;
  reason: string;
}): BatchTimelineEvent {
  return {
    id: `evt-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`,
    batchId: params.batchId,
    eventType: params.eventType,
    actorName: params.actorName,
    actorRole: params.actorRole,
    recordedAt: new Date().toISOString(),
    previousValue: params.previousValue,
    newValue: params.newValue,
    reason: params.reason,
  };
}

export function getSellableLotsForProductSize(
  lots: FinishedBatchInventoryLot[],
  productId: string,
  sizeLabel: string,
  todayIso = getTodayIsoDate()
): FinishedBatchInventoryLot[] {
  return lots
    .filter((lot) => {
      if (lot.productId !== productId) return false;
      if (lot.jarSize.toLowerCase() !== sizeLabel.toLowerCase()) return false;
      if (!lot.publishedToShop || lot.status !== 'Published') return false;
      if (lot.expiryDate && lot.expiryDate <= todayIso) return false;
      const remaining = lot.acceptedJars - lot.reservedJars - lot.soldJars;
      return remaining > 0;
    })
    .sort((a, b) => {
      const expCmp = (a.expiryDate || '').localeCompare(b.expiryDate || '');
      if (expCmp !== 0) return expCmp;
      return (a.releasedAt || '').localeCompare(b.releasedAt || '');
    });
}

export function getRemainingJarsInLot(lot: FinishedBatchInventoryLot): number {
  return Math.max(0, lot.acceptedJars - lot.reservedJars - lot.soldJars);
}

/**
 * Projects live Customer Shop availability from released+published FEFO batch lots
 * WITHOUT exposing internal manufacturing notes, staff names, supplier costs, or QA data.
 */
export function projectCustomerProductAvailability(
  products: CustomerProduct[],
  finishedInventoryLots: FinishedBatchInventoryLot[],
  todayIso = getTodayIsoDate()
): CustomerProduct[] {
  return products.map((product) => {
    const productLots = finishedInventoryLots.filter((l) => l.productId === product.id);
    if (productLots.length === 0) {
      return product;
    }

    const sizeStockMap: Record<string, number> = {};
    let totalSellableJars = 0;
    let earliestExpiry: string | undefined;
    let bestShelfLife: string | undefined;
    let bestBatchCode: string | undefined;
    let bestStorage: string | undefined;

    for (const sizeOpt of product.sizes) {
      const sellable = getSellableLotsForProductSize(productLots, product.id, sizeOpt.label, todayIso);
      const count = sellable.reduce((s, lot) => s + getRemainingJarsInLot(lot), 0);
      sizeStockMap[sizeOpt.label] = count;
      totalSellableJars += count;
      if (sellable[0]) {
        const first = sellable[0];
        if (!earliestExpiry || first.expiryDate < earliestExpiry) {
          earliestExpiry = first.expiryDate;
          bestShelfLife = first.shelfLifeLabel || product.shelfLifeInfo;
          bestBatchCode = first.batchCode;
          bestStorage = first.storageInstructions || product.storage;
        }
      }
    }

    const manuallyUnavailable = product.manualOutOfStock === true || product.isAvailable === false;

    return {
      ...product,
      isAvailable: manuallyUnavailable ? false : totalSellableJars > 0,
      activeBatchStockJars: totalSellableJars,
      sizeStockMap,
      shelfLifeInfo: bestShelfLife || product.shelfLifeInfo,
      nextBestBefore: earliestExpiry,
      activeBatchRef: bestBatchCode,
      storage: bestStorage || product.storage,
      traceability: bestBatchCode
        ? `Batch ${bestBatchCode}${earliestExpiry ? ` · Best before ${formatDisplayDate(earliestExpiry)}` : ''}`
        : product.traceability,
    };
  });
}

export function allocateFefoDeductions(
  lots: FinishedBatchInventoryLot[],
  cartItems: CartItem[],
  todayIso = getTodayIsoDate()
): {
  ok: boolean;
  error?: string;
  updatedLots: FinishedBatchInventoryLot[];
  deductions: Array<{ batchId: string; lotId: string; productId: string; jarSize: string; qty: number; expiryDate: string }>;
} {
  const cloned = lots.map((l) => ({ ...l }));
  const deductions: Array<{ batchId: string; lotId: string; productId: string; jarSize: string; qty: number; expiryDate: string }> = [];

  for (const item of cartItems) {
    const productLotsExist = cloned.some((l) => l.productId === item.productId);
    if (!productLotsExist) {
      continue;
    }

    const sellable = getSellableLotsForProductSize(cloned, item.productId, item.sizeLabel, todayIso);
    const totalAvailable = sellable.reduce((s, l) => s + getRemainingJarsInLot(l), 0);
    if (item.quantity <= 0 || totalAvailable < item.quantity) {
      return {
        ok: false,
        error: `${item.name} (${item.sizeLabel}) only has ${totalAvailable} released jar(s) available in Customer Shop.`,
        updatedLots: lots,
        deductions: [],
      };
    }

    let remainingNeeded = item.quantity;
    for (const candidate of sellable) {
      if (remainingNeeded <= 0) break;
      const idx = cloned.findIndex((l) => l.id === candidate.id);
      if (idx < 0) continue;
      const avail = getRemainingJarsInLot(cloned[idx]);
      const take = Math.min(avail, remainingNeeded);
      if (take > 0) {
        cloned[idx] = {
          ...cloned[idx],
          soldJars: cloned[idx].soldJars + take,
        };
        remainingNeeded -= take;
        deductions.push({
          batchId: cloned[idx].batchId,
          lotId: cloned[idx].id,
          productId: item.productId,
          jarSize: item.sizeLabel,
          qty: take,
          expiryDate: cloned[idx].expiryDate,
        });
      }
    }
  }

  return {
    ok: true,
    updatedLots: cloned,
    deductions,
  };
}

