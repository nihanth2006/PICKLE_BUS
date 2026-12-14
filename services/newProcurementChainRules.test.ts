import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReceiptIdempotencyKey,
  calculateMaterialReceiptUpdate,
  canUserAccessPrivateRequirement,
  evaluateRecipeStockReadiness,
  resolveReceivingActionMode,
  validatePrivateRequestRouting,
  validateRequirementStatusTransition,
} from './newProcurementChainRules';

test('private request routing allows Manufacturer A -> Supplier A and blocks self/non-manufacturer/invalid supplier', () => {
  assert.deepEqual(
    validatePrivateRequestRouting({
      callerUserId: 'mfg-a',
      selectedSupplierUserId: 'sup-a',
      callerIsManufacturer: true,
      supplierExists: true,
      requiredQuantityKg: 500,
      availableQuantityKg: 800,
    }),
    { ok: true }
  );

  const selfRes = validatePrivateRequestRouting({
    callerUserId: 'mfg-a',
    selectedSupplierUserId: 'mfg-a',
    callerIsManufacturer: true,
    supplierExists: true,
    requiredQuantityKg: 500,
  });
  assert.equal(selfRes.ok, false);

  const nonMfg = validatePrivateRequestRouting({
    callerUserId: 'cust-1',
    selectedSupplierUserId: 'sup-a',
    callerIsManufacturer: false,
    supplierExists: true,
    requiredQuantityKg: 500,
  });
  assert.equal(nonMfg.ok, false);

  const overStock = validatePrivateRequestRouting({
    callerUserId: 'mfg-a',
    selectedSupplierUserId: 'sup-a',
    callerIsManufacturer: true,
    supplierExists: true,
    requiredQuantityKg: 900,
    availableQuantityKg: 500,
  });
  assert.equal(overStock.ok, false);
});

test('strict private requirement visibility blocks Supplier B, Manufacturer B, and Customer', () => {
  const req = { manufacturerUserId: 'mfg-a', supplierUserId: 'sup-a' };

  assert.deepEqual(canUserAccessPrivateRequirement('mfg-a', req), {
    allowed: true,
    role: 'manufacturer',
  });
  assert.deepEqual(canUserAccessPrivateRequirement('sup-a', req), {
    allowed: true,
    role: 'supplier',
  });
  assert.deepEqual(canUserAccessPrivateRequirement('sup-b', req), {
    allowed: false,
    role: 'none',
  });
  assert.deepEqual(canUserAccessPrivateRequirement('mfg-b', req), {
    allowed: false,
    role: 'none',
  });
  assert.deepEqual(canUserAccessPrivateRequirement('cust-1', req), {
    allowed: false,
    role: 'none',
  });
});

test('status transitions prevent Manufacturer from self-accepting and prevent Supplier from cancelling', () => {
  assert.equal(
    validateRequirementStatusTransition({
      callerRole: 'supplier',
      currentStatus: 'pending',
      nextStatus: 'confirmed',
    }).ok,
    true
  );

  assert.equal(
    validateRequirementStatusTransition({
      callerRole: 'manufacturer',
      currentStatus: 'pending',
      nextStatus: 'confirmed',
    }).ok,
    false
  );

  assert.equal(
    validateRequirementStatusTransition({
      callerRole: 'supplier',
      currentStatus: 'pending',
      nextStatus: 'cancelled',
    }).ok,
    false
  );

  assert.equal(
    validateRequirementStatusTransition({
      callerRole: 'none',
      currentStatus: 'pending',
      nextStatus: 'confirmed',
    }).ok,
    false
  );
});

test('Material Receiving status gating distinguishes Accepted/Confirmed/Dispatched/Delivered/Partial/Received/Rejected', () => {
  assert.equal(
    resolveReceivingActionMode({ hasPurchaseOrder: false, requirementStatus: 'confirmed' }).mode,
    'AWAITING_PO_CONFIRMATION'
  );
  assert.equal(
    resolveReceivingActionMode({ hasPurchaseOrder: true, poStatus: 'CONFIRMED' }).canInspectAndReceive,
    false
  );
  assert.equal(
    resolveReceivingActionMode({ hasPurchaseOrder: true, poStatus: 'DISPATCHED' }).canConfirmArrival,
    true
  );
  assert.equal(
    resolveReceivingActionMode({ hasPurchaseOrder: true, poStatus: 'DELIVERED' }).canInspectAndReceive,
    true
  );
  assert.equal(
    resolveReceivingActionMode({ hasPurchaseOrder: true, poStatus: 'PARTIALLY_RECEIVED' }).canInspectAndReceive,
    true
  );
  assert.equal(
    resolveReceivingActionMode({ hasPurchaseOrder: true, poStatus: 'REJECTED' }).mode,
    'BLOCKED'
  );
});

test('Test E partial receiving math: 500 ordered -> 450 delivered -> 430 accepted, 20 rejected -> 50 remaining, 430 stock', () => {
  const partialRes = calculateMaterialReceiptUpdate({
    orderedQuantity: 500,
    alreadyReceivedQuantity: 0,
    alreadyAcceptedQuantity: 0,
    alreadyRejectedQuantity: 0,
    deliveredNowQuantity: 450,
    acceptedNowQuantity: 430,
    rejectedNowQuantity: 20,
    currentPoStatus: 'DELIVERED',
  });

  assert.equal(partialRes.ok, true);
  if (partialRes.ok) {
    assert.equal(partialRes.data.newTotalReceived, 450);
    assert.equal(partialRes.data.newTotalAccepted, 430);
    assert.equal(partialRes.data.newTotalRejected, 20);
    assert.equal(partialRes.data.remainingPendingQuantity, 50);
    assert.equal(partialRes.data.inventoryDeltaToAdd, 430);
    assert.equal(partialRes.data.nextPoStatus, 'PARTIALLY_RECEIVED');
    assert.equal(partialRes.data.inspectionStatus, 'PARTIAL_ACCEPT');
  }

  // Remaining 50 kg arrives next and is fully accepted -> PO becomes RECEIVED
  const secondRes = calculateMaterialReceiptUpdate({
    orderedQuantity: 500,
    alreadyReceivedQuantity: 450,
    alreadyAcceptedQuantity: 430,
    alreadyRejectedQuantity: 20,
    deliveredNowQuantity: 50,
    acceptedNowQuantity: 50,
    rejectedNowQuantity: 0,
    currentPoStatus: 'PARTIALLY_RECEIVED',
  });

  assert.equal(secondRes.ok, true);
  if (secondRes.ok) {
    assert.equal(secondRes.data.newTotalReceived, 500);
    assert.equal(secondRes.data.newTotalAccepted, 480);
    assert.equal(secondRes.data.remainingPendingQuantity, 0);
    assert.equal(secondRes.data.inventoryDeltaToAdd, 50);
    assert.equal(secondRes.data.nextPoStatus, 'RECEIVED');
  }

  // Over-receiving beyond remaining is blocked
  const overRes = calculateMaterialReceiptUpdate({
    orderedQuantity: 500,
    alreadyReceivedQuantity: 450,
    alreadyAcceptedQuantity: 430,
    alreadyRejectedQuantity: 20,
    deliveredNowQuantity: 60,
    acceptedNowQuantity: 60,
    rejectedNowQuantity: 0,
    currentPoStatus: 'PARTIALLY_RECEIVED',
  });
  assert.equal(overRes.ok, false);

  // Receiving before DELIVERED is blocked
  const beforeDelivered = calculateMaterialReceiptUpdate({
    orderedQuantity: 500,
    alreadyReceivedQuantity: 0,
    alreadyAcceptedQuantity: 0,
    alreadyRejectedQuantity: 0,
    deliveredNowQuantity: 450,
    acceptedNowQuantity: 430,
    rejectedNowQuantity: 20,
    currentPoStatus: 'CONFIRMED',
  });
  assert.equal(beforeDelivered.ok, false);
});

test('idempotency key is deterministic for duplicate submission retries', () => {
  const k1 = buildReceiptIdempotencyKey({
    purchaseOrderId: 'PO-2026-001',
    alreadyReceivedQuantity: 0,
    deliveredNowQuantity: 450,
    acceptedNowQuantity: 430,
    rejectedNowQuantity: 20,
    submissionNonce: 'submit-1',
  });
  const k2 = buildReceiptIdempotencyKey({
    purchaseOrderId: 'PO-2026-001',
    alreadyReceivedQuantity: 0,
    deliveredNowQuantity: 450,
    acceptedNowQuantity: 430,
    rejectedNowQuantity: 20,
    submissionNonce: 'submit-1',
  });
  assert.equal(k1, k2);
});

test('recipe stock readiness matches real manufacturer_inventory_lots accurately', () => {
  const lots = [
    { id: 'lot-1', materialName: 'Guntur Mirchi', availableQty: 430 },
    { id: 'lot-2', materialName: 'Cold-Pressed Groundnut Oil', availableQty: 120 },
  ];
  const readiness = evaluateRecipeStockReadiness(
    [
      { name: 'Guntur Mirchi', quantity: 50, unit: 'kg' },
      { name: 'Groundnut Oil', quantity: 20, unit: 'L' },
      { name: 'Rock Salt', quantity: 10, unit: 'kg' },
    ],
    lots
  );
  assert.equal(readiness.ready, false);
  assert.equal(readiness.matchedCount, 2);
  assert.equal(readiness.shortages.length, 1);
  assert.equal(readiness.shortages[0].ingredientName, 'Rock Salt');
  assert.equal(readiness.shortages[0].shortageQty, 10);
});
