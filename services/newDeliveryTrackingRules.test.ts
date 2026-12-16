import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DELIVERY_STAGES,
  DeliveryShipmentRecord,
  buildDeliveryStageNotification,
  canActorViewDelivery,
  filterDeliveriesForActor,
  getNextDeliveryStage,
  getStageProgressPct,
  mapDeliveryStageToPurchaseOrderStatus,
  validateDeliveryTransition,
} from './newDeliveryTrackingRules';

const SUPPLIER_SRI_LAKSHMI = '11111111-1111-4111-8111-111111111111';
const OTHER_SUPPLIER = '99999999-9999-4999-8999-999999999999';
const MFG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MFG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MFG_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MFG_D = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

function makeShipment(
  overrides: Partial<DeliveryShipmentRecord> & {
    id: string;
    purchaseOrderId: string;
    manufacturerUserId: string;
    manufacturerBusinessName: string;
    productName: string;
    orderedQuantity: number;
  }
): DeliveryShipmentRecord {
  return {
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    supplierBusinessName: 'Sri Lakshmi Foods',
    unit: 'kg',
    currentStatus: 'ORDER_CONFIRMED',
    createdAt: '2026-06-12T08:00:00.000Z',
    updatedAt: '2026-06-12T08:00:00.000Z',
    confirmedAt: '2026-06-12T08:00:00.000Z',
    ...overrides,
  };
}

test('defines exactly 5 sequential delivery stages with ordered progress percentages', () => {
  assert.equal(DELIVERY_STAGES.length, 5);
  assert.deepEqual(
    DELIVERY_STAGES.map((s) => s.code),
    ['ORDER_CONFIRMED', 'PREPARING', 'READY_FOR_DISPATCH', 'IN_TRANSIT', 'DELIVERED']
  );
  assert.deepEqual(
    DELIVERY_STAGES.map((s) => getStageProgressPct(s.code)),
    [20, 40, 60, 80, 100]
  );
  assert.equal(getNextDeliveryStage('ORDER_CONFIRMED'), 'PREPARING');
  assert.equal(getNextDeliveryStage('PREPARING'), 'READY_FOR_DISPATCH');
  assert.equal(getNextDeliveryStage('READY_FOR_DISPATCH'), 'IN_TRANSIT');
  assert.equal(getNextDeliveryStage('IN_TRANSIT'), 'DELIVERED');
  assert.equal(getNextDeliveryStage('DELIVERED'), null);
});

test('allows owning Supplier to progress sequentially through all 5 stages and syncs PO statuses', () => {
  const sequence: Array<['ORDER_CONFIRMED' | 'PREPARING' | 'READY_FOR_DISPATCH' | 'IN_TRANSIT', 'PREPARING' | 'READY_FOR_DISPATCH' | 'IN_TRANSIT' | 'DELIVERED']> = [
    ['ORDER_CONFIRMED', 'PREPARING'],
    ['PREPARING', 'READY_FOR_DISPATCH'],
    ['READY_FOR_DISPATCH', 'IN_TRANSIT'],
    ['IN_TRANSIT', 'DELIVERED'],
  ];

  for (const [fromStage, toStage] of sequence) {
    const res = validateDeliveryTransition({
      currentStatus: fromStage,
      targetStatus: toStage,
      actorRole: 'supplier',
      actorUserId: SUPPLIER_SRI_LAKSHMI,
      supplierUserId: SUPPLIER_SRI_LAKSHMI,
      manufacturerUserId: MFG_A,
    });
    assert.equal(res.ok, true, `Expected ${fromStage} -> ${toStage} to succeed`);
    assert.equal(res.nextStatus, toStage);
  }

  assert.equal(mapDeliveryStageToPurchaseOrderStatus('ORDER_CONFIRMED'), 'CONFIRMED');
  assert.equal(mapDeliveryStageToPurchaseOrderStatus('PREPARING'), 'PREPARING');
  assert.equal(mapDeliveryStageToPurchaseOrderStatus('READY_FOR_DISPATCH'), 'PREPARING');
  assert.equal(mapDeliveryStageToPurchaseOrderStatus('IN_TRANSIT'), 'IN_TRANSIT');
  assert.equal(mapDeliveryStageToPurchaseOrderStatus('DELIVERED'), 'DELIVERED');
});

test('blocks skipping stages, reverting completed stages, and mutating after DELIVERED', () => {
  // Skip ORDER_CONFIRMED -> READY_FOR_DISPATCH
  const skip1 = validateDeliveryTransition({
    currentStatus: 'ORDER_CONFIRMED',
    targetStatus: 'READY_FOR_DISPATCH',
    actorRole: 'supplier',
    actorUserId: SUPPLIER_SRI_LAKSHMI,
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    manufacturerUserId: MFG_A,
  });
  assert.equal(skip1.ok, false);
  assert.equal(skip1.httpStatus, 409);

  // Skip PREPARING -> DELIVERED
  const skip2 = validateDeliveryTransition({
    currentStatus: 'PREPARING',
    targetStatus: 'DELIVERED',
    actorRole: 'supplier',
    actorUserId: SUPPLIER_SRI_LAKSHMI,
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    manufacturerUserId: MFG_A,
  });
  assert.equal(skip2.ok, false);
  assert.equal(skip2.httpStatus, 409);

  // Revert IN_TRANSIT -> PREPARING
  const revert = validateDeliveryTransition({
    currentStatus: 'IN_TRANSIT',
    targetStatus: 'PREPARING',
    actorRole: 'supplier',
    actorUserId: SUPPLIER_SRI_LAKSHMI,
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    manufacturerUserId: MFG_A,
  });
  assert.equal(revert.ok, false);
  assert.equal(revert.httpStatus, 409);

  // Advance after DELIVERED
  const afterDelivered = validateDeliveryTransition({
    currentStatus: 'DELIVERED',
    actorRole: 'supplier',
    actorUserId: SUPPLIER_SRI_LAKSHMI,
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    manufacturerUserId: MFG_A,
  });
  assert.equal(afterDelivered.ok, false);
  assert.equal(afterDelivered.httpStatus, 409);
});

test('blocks Manufacturer and unrelated Suppliers from modifying delivery status', () => {
  const mfgAttempt = validateDeliveryTransition({
    currentStatus: 'ORDER_CONFIRMED',
    targetStatus: 'PREPARING',
    actorRole: 'manufacturer',
    actorUserId: MFG_A,
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    manufacturerUserId: MFG_A,
  });
  assert.equal(mfgAttempt.ok, false);
  assert.equal(mfgAttempt.httpStatus, 403);

  const otherSupAttempt = validateDeliveryTransition({
    currentStatus: 'ORDER_CONFIRMED',
    targetStatus: 'PREPARING',
    actorRole: 'supplier',
    actorUserId: OTHER_SUPPLIER,
    supplierUserId: SUPPLIER_SRI_LAKSHMI,
    manufacturerUserId: MFG_A,
  });
  assert.equal(otherSupAttempt.ok, false);
  assert.equal(otherSupAttempt.httpStatus, 403);
});

test('multi-manufacturer isolation: updating Manufacturer A delivery never affects Manufacturers B, C, or D', () => {
  const shipments: DeliveryShipmentRecord[] = [
    makeShipment({
      id: 'SHIP-2026-0021',
      purchaseOrderId: 'PO-2026-0084',
      manufacturerUserId: MFG_A,
      manufacturerBusinessName: 'Manufacturer A (ABC Pickle Manufacturing)',
      productName: 'Raw Mango',
      orderedQuantity: 1200,
    }),
    makeShipment({
      id: 'SHIP-2026-0022',
      purchaseOrderId: 'PO-2026-0085',
      manufacturerUserId: MFG_B,
      manufacturerBusinessName: 'Manufacturer B',
      productName: 'Guntur Mirchi',
      orderedQuantity: 500,
    }),
    makeShipment({
      id: 'SHIP-2026-0023',
      purchaseOrderId: 'PO-2026-0086',
      manufacturerUserId: MFG_C,
      manufacturerBusinessName: 'Manufacturer C',
      productName: 'Tamarind',
      orderedQuantity: 300,
    }),
    makeShipment({
      id: 'SHIP-2026-0024',
      purchaseOrderId: 'PO-2026-0087',
      manufacturerUserId: MFG_D,
      manufacturerBusinessName: 'Manufacturer D',
      productName: 'Garlic',
      orderedQuantity: 200,
    }),
  ];

  // Supplier Sri Lakshmi Foods sees all 4 separate deliveries
  const supplierView = filterDeliveriesForActor(shipments, 'supplier', SUPPLIER_SRI_LAKSHMI);
  assert.equal(supplierView.length, 4);

  // Advance ONLY Manufacturer A's shipment (SHIP-2026-0021) to PREPARING
  const updatedList = shipments.map((s) =>
    s.id === 'SHIP-2026-0021' ? { ...s, currentStatus: 'PREPARING' as const } : s
  );

  // Verify Manufacturer A sees ONLY their shipment in PREPARING
  const mfgAView = filterDeliveriesForActor(updatedList, 'manufacturer', MFG_A);
  assert.equal(mfgAView.length, 1);
  assert.equal(mfgAView[0].id, 'SHIP-2026-0021');
  assert.equal(mfgAView[0].currentStatus, 'PREPARING');

  // Verify Manufacturers B, C, D remain untouched in ORDER_CONFIRMED and cannot view A's shipment
  for (const [mfgId, expectedId, expectedProduct] of [
    [MFG_B, 'SHIP-2026-0022', 'Guntur Mirchi'],
    [MFG_C, 'SHIP-2026-0023', 'Tamarind'],
    [MFG_D, 'SHIP-2026-0024', 'Garlic'],
  ] as const) {
    const view = filterDeliveriesForActor(updatedList, 'manufacturer', mfgId);
    assert.equal(view.length, 1);
    assert.equal(view[0].id, expectedId);
    assert.equal(view[0].productName, expectedProduct);
    assert.equal(view[0].currentStatus, 'ORDER_CONFIRMED');

    assert.equal(
      canActorViewDelivery({
        actorUserId: mfgId,
        supplierUserId: SUPPLIER_SRI_LAKSHMI,
        manufacturerUserId: MFG_A,
      }),
      false
    );
  }
});

test('generates exact stage notification messages targeted exclusively to the owning manufacturer', () => {
  const shipA = makeShipment({
    id: 'SHIP-2026-0021',
    purchaseOrderId: 'PO-2026-0084',
    manufacturerUserId: MFG_A,
    manufacturerBusinessName: 'ABC Pickle Manufacturing',
    productName: 'Raw Mango',
    orderedQuantity: 1200,
    vehicleDetails: 'AP-07-TG-4421',
  });

  const expectedPhrases: Record<string, string> = {
    ORDER_CONFIRMED: 'Supplier confirmed your purchase order.',
    PREPARING: 'Your raw materials are being prepared.',
    READY_FOR_DISPATCH: 'Your materials are ready for dispatch.',
    IN_TRANSIT: 'Your shipment is on its way.',
    DELIVERED: 'Your materials have been delivered.',
  };

  for (const stage of DELIVERY_STAGES) {
    const notif = buildDeliveryStageNotification(shipA, stage.code);
    assert.equal(notif.recipientUserId, MFG_A);
    assert.equal(notif.recipientRole, 'manufacturer');
    assert.ok(notif.body.includes(expectedPhrases[stage.code]));
    assert.equal(
      notif.targetRoute,
      '/manufacturer/newDeliveryDetails?shipmentId=SHIP-2026-0021'
    );
  }
});
