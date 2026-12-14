// Pure, deterministic business rules & state machine for the PicklePro
// Supplier Hub -> Purchase Order -> Material Receiving -> Raw Material Inventory
// -> Recipe & Production workflow chain.

export type PrivateRequirementStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'fulfilled';

export type PurchaseOrderLifecycleStatus =
  | 'ACCEPTED'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'IN_TRANSIT'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED';

export type ReceivingActionMode =
  | 'AWAITING_PO_CONFIRMATION'
  | 'AWAITING_SUPPLIER_DISPATCH'
  | 'IN_TRANSIT_CONFIRM_ARRIVAL'
  | 'READY_FOR_INSPECTION'
  | 'PARTIALLY_RECEIVED_CONTINUE'
  | 'FULLY_RECEIVED'
  | 'BLOCKED';

export interface PrivateRoutingCheckInput {
  callerUserId: string;
  selectedSupplierUserId: string;
  callerIsManufacturer: boolean;
  supplierExists: boolean;
  requiredQuantityKg: number;
  availableQuantityKg?: number;
  unitLabel?: string;
}

export function validatePrivateRequestRouting(
  input: PrivateRoutingCheckInput
): { ok: true } | { ok: false; error: string } {
  if (!input.callerUserId || !input.selectedSupplierUserId) {
    return { ok: false, error: 'Both Manufacturer and selected Supplier identities are required.' };
  }
  if (!input.callerIsManufacturer) {
    return { ok: false, error: 'Only an authorized Manufacturer account can submit ingredient requirements.' };
  }
  if (input.callerUserId === input.selectedSupplierUserId) {
    return { ok: false, error: 'Manufacturer cannot submit an ingredient requirement to their own account.' };
  }
  if (!input.supplierExists) {
    return { ok: false, error: 'Selected Supplier profile is invalid or no longer active.' };
  }
  if (!Number.isFinite(input.requiredQuantityKg) || input.requiredQuantityKg <= 0) {
    return { ok: false, error: 'Required quantity must be greater than zero.' };
  }
  const unit = input.unitLabel || 'kg';
  if (
    typeof input.availableQuantityKg === 'number' &&
    Number.isFinite(input.availableQuantityKg) &&
    input.requiredQuantityKg > input.availableQuantityKg + 0.001
  ) {
    return {
      ok: false,
      error: `Requested quantity (${input.requiredQuantityKg} ${unit}) exceeds supplier stock left (${input.availableQuantityKg} ${unit}).`,
    };
  }
  return { ok: true };
}

export function canUserAccessPrivateRequirement(
  callerUserId: string,
  requirement: { manufacturerUserId: string; supplierUserId: string }
): { allowed: boolean; role: 'manufacturer' | 'supplier' | 'none' } {
  if (!callerUserId) return { allowed: false, role: 'none' };
  if (callerUserId === requirement.manufacturerUserId) {
    return { allowed: true, role: 'manufacturer' };
  }
  if (callerUserId === requirement.supplierUserId) {
    return { allowed: true, role: 'supplier' };
  }
  return { allowed: false, role: 'none' };
}

export function validateRequirementStatusTransition(params: {
  callerRole: 'manufacturer' | 'supplier' | 'none';
  currentStatus: PrivateRequirementStatus;
  nextStatus: PrivateRequirementStatus;
}): { ok: true } | { ok: false; error: string } {
  const { callerRole, currentStatus, nextStatus } = params;
  if (callerRole === 'none') {
    return { ok: false, error: 'Forbidden: you are not a participant of this private requirement.' };
  }
  if (currentStatus === 'cancelled' || currentStatus === 'rejected') {
    return { ok: false, error: `Cannot modify a requirement that is already ${currentStatus}.` };
  }
  if (callerRole === 'manufacturer') {
    if (nextStatus === 'cancelled' && (currentStatus === 'pending' || currentStatus === 'confirmed')) {
      return { ok: true };
    }
    return { ok: false, error: 'Manufacturer may only cancel their own open requirement.' };
  }
  // Supplier transitions
  if (currentStatus === 'pending' && (nextStatus === 'confirmed' || nextStatus === 'rejected')) {
    return { ok: true };
  }
  if (currentStatus === 'confirmed' && nextStatus === 'fulfilled') {
    return { ok: true };
  }
  return {
    ok: false,
    error: `Invalid supplier status transition from "${currentStatus}" to "${nextStatus}".`,
  };
}

export function resolveReceivingActionMode(params: {
  hasPurchaseOrder: boolean;
  poStatus?: string | null;
  requirementStatus?: string | null;
}): {
  mode: ReceivingActionMode;
  canInspectAndReceive: boolean;
  canConfirmArrival: boolean;
  canConfirmPo: boolean;
  statusLabel: string;
} {
  if (!params.hasPurchaseOrder) {
    const reqStatus = String(params.requirementStatus || '').toLowerCase();
    if (reqStatus === 'confirmed' || reqStatus === 'fulfilled') {
      return {
        mode: 'AWAITING_PO_CONFIRMATION',
        canInspectAndReceive: false,
        canConfirmArrival: false,
        canConfirmPo: true,
        statusLabel: 'SUPPLIER ACCEPTED · CONFIRM PO',
      };
    }
    return {
      mode: 'BLOCKED',
      canInspectAndReceive: false,
      canConfirmArrival: false,
      canConfirmPo: false,
      statusLabel: reqStatus ? reqStatus.toUpperCase() : 'BLOCKED',
    };
  }

  const st = String(params.poStatus || '').toUpperCase() as PurchaseOrderLifecycleStatus;
  switch (st) {
    case 'ACCEPTED':
    case 'CONFIRMED':
    case 'PREPARING':
      return {
        mode: 'AWAITING_SUPPLIER_DISPATCH',
        canInspectAndReceive: false,
        canConfirmArrival: false,
        canConfirmPo: false,
        statusLabel: st === 'PREPARING' ? 'PREPARING DISPATCH' : 'AWAITING DISPATCH',
      };
    case 'DISPATCHED':
    case 'IN_TRANSIT':
      return {
        mode: 'IN_TRANSIT_CONFIRM_ARRIVAL',
        canInspectAndReceive: false,
        canConfirmArrival: true,
        canConfirmPo: false,
        statusLabel: 'IN TRANSIT',
      };
    case 'DELIVERED':
      return {
        mode: 'READY_FOR_INSPECTION',
        canInspectAndReceive: true,
        canConfirmArrival: false,
        canConfirmPo: false,
        statusLabel: 'DELIVERED · READY TO INSPECT',
      };
    case 'PARTIALLY_RECEIVED':
      return {
        mode: 'PARTIALLY_RECEIVED_CONTINUE',
        canInspectAndReceive: true,
        canConfirmArrival: false,
        canConfirmPo: false,
        statusLabel: 'PARTIALLY RECEIVED',
      };
    case 'RECEIVED':
    case 'COMPLETED':
      return {
        mode: 'FULLY_RECEIVED',
        canInspectAndReceive: false,
        canConfirmArrival: false,
        canConfirmPo: false,
        statusLabel: 'RECEIVED',
      };
    case 'REJECTED':
    case 'CANCELLED':
    default:
      return {
        mode: 'BLOCKED',
        canInspectAndReceive: false,
        canConfirmArrival: false,
        canConfirmPo: false,
        statusLabel: st || 'BLOCKED',
      };
  }
}

export interface MaterialReceiptCalculationInput {
  orderedQuantity: number;
  alreadyReceivedQuantity: number;
  alreadyAcceptedQuantity: number;
  alreadyRejectedQuantity: number;
  deliveredNowQuantity: number;
  acceptedNowQuantity: number;
  rejectedNowQuantity: number;
  currentPoStatus: string;
}

export interface MaterialReceiptCalculationResult {
  newTotalReceived: number;
  newTotalAccepted: number;
  newTotalRejected: number;
  remainingPendingQuantity: number;
  inventoryDeltaToAdd: number;
  nextPoStatus: 'PARTIALLY_RECEIVED' | 'RECEIVED';
  inspectionStatus: 'ACCEPTED' | 'REJECTED' | 'PARTIAL_ACCEPT';
}

export function calculateMaterialReceiptUpdate(
  input: MaterialReceiptCalculationInput
): { ok: true; data: MaterialReceiptCalculationResult } | { ok: false; error: string } {
  const st = String(input.currentPoStatus || '').toUpperCase();
  if (st === 'REJECTED' || st === 'CANCELLED') {
    return { ok: false, error: 'Cannot receive stock for a rejected or cancelled order.' };
  }
  if (st === 'RECEIVED' || st === 'COMPLETED') {
    return { ok: false, error: 'This purchase order is already fully received.' };
  }
  if (st !== 'DELIVERED' && st !== 'PARTIALLY_RECEIVED') {
    return {
      ok: false,
      error: `Order must be DELIVERED before physical inspection can be recorded (current status: ${st}).`,
    };
  }

  const ordered = Number(input.orderedQuantity);
  const prevReceived = Math.max(0, Number(input.alreadyReceivedQuantity) || 0);
  const prevAccepted = Math.max(0, Number(input.alreadyAcceptedQuantity) || 0);
  const prevRejected = Math.max(0, Number(input.alreadyRejectedQuantity) || 0);

  const deliveredNow = Number(input.deliveredNowQuantity);
  const acceptedNow = Number(input.acceptedNowQuantity);
  const rejectedNow = Number(input.rejectedNowQuantity);

  if (!Number.isFinite(ordered) || ordered <= 0) {
    return { ok: false, error: 'Ordered quantity on the purchase order is invalid.' };
  }
  if (!Number.isFinite(deliveredNow) || deliveredNow <= 0) {
    return { ok: false, error: 'Physically delivered quantity must be greater than zero.' };
  }
  if (!Number.isFinite(acceptedNow) || acceptedNow < 0 || !Number.isFinite(rejectedNow) || rejectedNow < 0) {
    return { ok: false, error: 'Accepted and rejected quantities must be zero or greater.' };
  }
  if (acceptedNow + rejectedNow > deliveredNow + 0.001) {
    return {
      ok: false,
      error: `Accepted (${acceptedNow}) + Rejected (${rejectedNow}) cannot exceed delivered quantity (${deliveredNow}).`,
    };
  }
  if (acceptedNow + rejectedNow < deliveredNow - 0.001) {
    return {
      ok: false,
      error: `Accepted (${acceptedNow}) + Rejected (${rejectedNow}) must account for the full delivered quantity (${deliveredNow}).`,
    };
  }

  const remainingBefore = Math.max(0, round3(ordered - prevReceived));
  if (deliveredNow > remainingBefore + 0.001) {
    return {
      ok: false,
      error: `Delivered quantity (${deliveredNow}) exceeds remaining pending quantity (${remainingBefore}).`,
    };
  }

  const newTotalReceived = round3(prevReceived + deliveredNow);
  const newTotalAccepted = round3(prevAccepted + acceptedNow);
  const newTotalRejected = round3(prevRejected + rejectedNow);
  const remainingPendingQuantity = Math.max(0, round3(ordered - newTotalReceived));
  const nextPoStatus: 'PARTIALLY_RECEIVED' | 'RECEIVED' =
    remainingPendingQuantity <= 0.001 ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

  let inspectionStatus: 'ACCEPTED' | 'REJECTED' | 'PARTIAL_ACCEPT' = 'PARTIAL_ACCEPT';
  if (acceptedNow > 0 && rejectedNow === 0) inspectionStatus = 'ACCEPTED';
  else if (acceptedNow === 0 && rejectedNow > 0) inspectionStatus = 'REJECTED';

  return {
    ok: true,
    data: {
      newTotalReceived,
      newTotalAccepted,
      newTotalRejected,
      remainingPendingQuantity,
      inventoryDeltaToAdd: round3(acceptedNow),
      nextPoStatus,
      inspectionStatus,
    },
  };
}

export function buildReceiptIdempotencyKey(params: {
  purchaseOrderId: string;
  alreadyReceivedQuantity: number;
  deliveredNowQuantity: number;
  acceptedNowQuantity: number;
  rejectedNowQuantity: number;
  submissionNonce?: string;
}): string {
  const nonce = (params.submissionNonce || '').trim() || 'v1';
  return [
    'RCPKEY',
    params.purchaseOrderId.trim(),
    round3(params.alreadyReceivedQuantity),
    round3(params.deliveredNowQuantity),
    round3(params.acceptedNowQuantity),
    round3(params.rejectedNowQuantity),
    nonce,
  ].join(':');
}

export interface InventoryLotStock {
  id: string;
  materialName: string;
  availableQty: number;
  unit?: string;
}

export interface RecipeIngredientRequirement {
  name: string;
  quantity: number;
  unit: string;
}

export interface RecipeStockReadiness {
  ready: boolean;
  matchedCount: number;
  totalRequiredCount: number;
  shortages: Array<{
    ingredientName: string;
    requiredQty: number;
    availableQty: number;
    shortageQty: number;
  }>;
}

function normalizeMaterialToken(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchInventoryQuantityForIngredient(
  ingredientName: string,
  lots: InventoryLotStock[]
): number {
  const target = normalizeMaterialToken(ingredientName);
  if (!target) return 0;
  const targetWords = target.split(' ').filter((w) => w.length >= 3);

  let total = 0;
  for (const lot of lots) {
    const qty = Math.max(0, Number(lot.availableQty) || 0);
    if (qty <= 0) continue;
    const mat = normalizeMaterialToken(lot.materialName);
    if (!mat) continue;
    if (
      mat === target ||
      mat.includes(target) ||
      target.includes(mat) ||
      (targetWords.length > 0 && targetWords.some((w) => mat.includes(w)))
    ) {
      total += qty;
    }
  }
  return round3(total);
}

export function evaluateRecipeStockReadiness(
  ingredients: RecipeIngredientRequirement[],
  lots: InventoryLotStock[],
  scaleFactor = 1
): RecipeStockReadiness {
  const safeScale = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const shortages: RecipeStockReadiness['shortages'] = [];
  let matchedCount = 0;

  for (const ing of ingredients) {
    const requiredQty = round3(Math.max(0, Number(ing.quantity) || 0) * safeScale);
    const availableQty = matchInventoryQuantityForIngredient(ing.name, lots);
    if (availableQty >= requiredQty - 0.001) {
      matchedCount += 1;
    } else {
      shortages.push({
        ingredientName: ing.name,
        requiredQty,
        availableQty,
        shortageQty: round3(Math.max(0, requiredQty - availableQty)),
      });
    }
  }

  return {
    ready: shortages.length === 0 && ingredients.length > 0,
    matchedCount,
    totalRequiredCount: ingredients.length,
    shortages,
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
