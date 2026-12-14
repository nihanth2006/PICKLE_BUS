import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeManufacturerAnalytics,
  normalizeMeasurement,
  resolveDateRange,
  resolveJarGrams,
  type AnalyticsRawDataset,
} from './newManufacturerAnalyticsEngine';

const FIXED_NOW = new Date('2026-12-10T12:00:00.000Z');

function buildRealisticDataset(): AnalyticsRawDataset {
  return {
    now: FIXED_NOW,
    requirements: [
      {
        id: 'req-linked-1',
        ingredient_name: 'Guntur Mirchi',
        supplier_name: 'Rythu Seva FPO',
        required_quantity_kg: 100,
        accepted_quantity_kg: 100,
        status: 'confirmed',
        purchase_order_id: 'PO-101',
        created_at: '2026-12-02T09:00:00.000Z',
      },
      {
        id: 'req-open-2',
        ingredient_name: 'Raw Mango',
        supplier_name: 'Chittoor Mango Growers',
        required_quantity_kg: 150,
        accepted_quantity_kg: 120,
        status: 'confirmed',
        purchase_order_id: null,
        created_at: '2026-12-08T10:00:00.000Z',
      },
      {
        id: 'req-cancelled-3',
        ingredient_name: 'Rock Salt',
        supplier_name: 'Coastal Salt Co',
        required_quantity_kg: 500,
        status: 'cancelled',
        created_at: '2026-12-04T10:00:00.000Z',
      },
    ],
    purchaseOrders: [
      {
        id: 'PO-101',
        source_requirement_id: 'req-linked-1',
        ingredient_name: 'Guntur Mirchi',
        fpo_name: 'Rythu Seva FPO',
        quantity_ordered: 100,
        accepted_quantity_ordered: 100,
        unit: 'kg',
        status: 'RECEIVED',
        dispatched_at: '2026-12-03T08:00:00.000Z',
        created_at: '2026-12-02T11:00:00.000Z',
      },
      {
        id: 'PO-102',
        ingredient_name: 'Cold-Pressed Gingelly Oil',
        fpo_name: 'Anantapur Oil Mill',
        quantity_ordered: 50,
        unit: 'L',
        status: 'IN_TRANSIT',
        dispatched_at: '2026-12-09T08:00:00.000Z',
        created_at: '2026-12-09T07:00:00.000Z',
      },
      {
        id: 'PO-103',
        ingredient_name: 'Mustard Seeds',
        fpo_name: 'Rythu Seva FPO',
        quantity_ordered: 40,
        unit: 'kg',
        status: 'DISPATCHED',
        dispatched_at: '2026-12-09T11:00:00.000Z',
        created_at: '2026-12-09T09:00:00.000Z',
      },
    ],
    materialReceipts: [
      {
        id: 'mr-1',
        purchase_order_id: 'PO-101',
        ingredient_name: 'Guntur Mirchi',
        supplier_name: 'Rythu Seva FPO',
        received_quantity: 100,
        accepted_quantity: 92,
        rejected_quantity: 8,
        unit: 'kg',
        received_at: '2026-12-04T10:00:00.000Z',
      },
    ],
    inventoryLots: [
      {
        id: 'lot-1',
        lot_id: 'LOT-GM-01',
        material_name: 'Guntur Mirchi',
        supplier_name: 'Rythu Seva FPO',
        available_qty: 42,
        reserved_qty: 10,
        unit: 'kg',
        quality_status: 'Accepted',
      },
      {
        id: 'lot-2',
        lot_id: 'LOT-RM-01',
        material_name: 'Raw Mango',
        supplier_name: 'Chittoor Mango Growers',
        available_qty: 15,
        reserved_qty: 5,
        unit: 'kg',
        quality_status: 'Accepted',
      },
      {
        id: 'lot-3',
        lot_id: 'LOT-OIL-01',
        material_name: 'Cold-Pressed Gingelly Oil',
        supplier_name: 'Anantapur Oil Mill',
        available_qty: 20,
        reserved_qty: 0,
        unit: 'L',
        quality_status: 'Accepted',
      },
      {
        id: 'lot-4-rejected',
        lot_id: 'LOT-REJ-01',
        material_name: 'Guntur Mirchi',
        supplier_name: 'Rythu Seva FPO',
        available_qty: 8,
        reserved_qty: 0,
        unit: 'kg',
        quality_status: 'Rejected',
      },
    ],
    rawLedger: [
      {
        id: 'led-1',
        ingredient_name: 'Guntur Mirchi',
        transaction_type: 'Purchase Receipt',
        quantity: 92,
        unit: 'kg',
        reference_id: 'PO-101',
        previous_balance: 0,
        new_balance: 92,
        created_at: '2026-12-04T10:05:00.000Z',
      },
      {
        id: 'led-2',
        ingredient_name: 'Guntur Mirchi',
        transaction_type: 'Production Reservation',
        quantity: -10,
        unit: 'kg',
        reference_id: 'BATCH-2',
        previous_balance: 92,
        new_balance: 82,
        created_at: '2026-12-06T08:00:00.000Z',
      },
      {
        id: 'led-3',
        ingredient_name: 'Guntur Mirchi',
        transaction_type: 'Production Consumption',
        quantity: -40,
        unit: 'kg',
        reference_id: 'BATCH-1',
        previous_balance: 82,
        new_balance: 42,
        created_at: '2026-12-05T14:00:00.000Z',
      },
    ],
    productionBatches: [
      {
        id: 'BATCH-1',
        product_id: 'prod-avakaya',
        product_name: 'Andhra Avakaya',
        recipe_id: 'rec-avakaya',
        recipe_version: '2.1',
        target_kg: 50,
        actual_kg: 46,
        wastage_kg: 3,
        approved_quantity: 44,
        rejected_quantity: 2,
        allocations: [
          { materialName: 'Guntur Mirchi', requiredQty: 38, actualConsumedQty: 40, unit: 'kg' },
        ],
        status: 'RELEASED',
        started_at: '2026-12-05T09:00:00.000Z',
        updated_at: '2026-12-08T15:00:00.000Z',
        qa_approved_at: '2026-12-08T15:00:00.000Z',
        created_at: '2026-12-05T08:30:00.000Z',
      },
      {
        id: 'BATCH-2',
        product_id: 'prod-gongura',
        product_name: 'Gongura Pickle',
        recipe_version: '1.0',
        target_kg: 30,
        actual_kg: 0,
        allocations: [
          { materialName: 'Guntur Mirchi', requiredQty: 10, reservedQty: 10, unit: 'kg' },
        ],
        status: 'IN PRODUCTION',
        started_at: '2026-12-09T09:00:00.000Z',
        created_at: '2026-12-09T09:00:00.000Z',
      },
      {
        id: 'BATCH-3',
        product_id: 'prod-tomato',
        product_name: 'Andhra Tomato Pickle',
        recipe_version: '1.0',
        target_kg: 25,
        actual_kg: 24,
        status: 'READY_FOR_QA',
        started_at: '2026-12-06T09:00:00.000Z',
        updated_at: '2026-12-09T11:00:00.000Z',
        created_at: '2026-12-06T09:00:00.000Z',
      },
    ],
    preservationRecords: [
      {
        id: 'pres-1',
        batch_id: 'BATCH-3',
        product_name: 'Andhra Tomato Pickle',
        actual_quantity_kg: 24,
        preservation_start_date: '2026-12-06',
        expected_completion_date: '2026-12-09',
        maturation_status: 'Ready for Quality Check',
        updated_at: '2026-12-09T11:00:00.000Z',
      },
      {
        id: 'pres-2',
        batch_id: 'BATCH-OVERDUE',
        product_name: 'Amla Heritage Pickle',
        actual_quantity_kg: 18,
        preservation_start_date: '2026-12-01',
        expected_completion_date: '2026-12-08',
        maturation_status: 'In Progress',
      },
    ],
    finishedLots: [
      {
        id: 'fin-1',
        product_id: 'prod-avakaya',
        product_name: 'Andhra Avakaya',
        batch_id: 'BATCH-1',
        jar_size: '500 g',
        jar_grams: 500,
        accepted_jars: 88, // 44 kg
        reserved_jars: 10, // 5 kg
        sold_jars: 28, // 14 kg -> 50 jars = 25 kg remaining saleable
        status: 'Published',
        published_to_shop: true,
        expiry_date: '2027-06-08',
        released_at: '2026-12-08T16:00:00.000Z',
      },
      {
        id: 'fin-2-oos',
        product_id: 'prod-gongura',
        product_name: 'Gongura Pickle',
        batch_id: 'BATCH-OLD',
        jar_size: '500 g',
        jar_grams: 500,
        accepted_jars: 20, // 10 kg
        reserved_jars: 0,
        sold_jars: 0,
        status: 'Published',
        published_to_shop: true,
        expiry_date: '2027-06-08',
        released_at: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'fin-3-hold',
        product_id: 'prod-tomato',
        product_name: 'Andhra Tomato Pickle',
        batch_id: 'BATCH-3',
        jar_size: '500 g',
        jar_grams: 500,
        accepted_jars: 40, // 20 kg
        reserved_jars: 0,
        sold_jars: 0,
        status: 'On Hold',
        published_to_shop: false,
      },
    ],
    customerProducts: [
      {
        id: 'prod-avakaya',
        name: 'Andhra Avakaya',
        category: 'Classic Veg',
        is_available: true,
        manual_out_of_stock: false,
      },
      {
        id: 'prod-gongura',
        name: 'Gongura Pickle',
        category: 'Leafy',
        is_available: false,
        manual_out_of_stock: true,
      },
      {
        id: 'prod-tomato',
        name: 'Andhra Tomato Pickle',
        category: 'Classic Veg',
        is_available: true,
        manual_out_of_stock: false,
      },
    ],
    recipes: [
      {
        id: 'rec-avakaya',
        productId: 'prod-avakaya',
        productName: 'Andhra Avakaya',
        recipeName: 'Traditional Andhra Avakaya',
        version: '2.1',
        defaultCuringDays: 7,
      },
    ],
  };
}

test('unit normalization converts mass to kg and keeps liquid volumes separate', () => {
  assert.equal(normalizeMeasurement(500, 'g').kg, 0.5);
  assert.equal(normalizeMeasurement(2, 'quintal').kg, 200);
  assert.equal(normalizeMeasurement(1.5, 'ton').kg, 1500);

  const oil = normalizeMeasurement(25, 'L');
  assert.equal(oil.kg, 0);
  assert.equal(oil.liters, 25);
  assert.equal(oil.isVolume, true);

  assert.equal(resolveJarGrams({ jar_size: '250 g' }), 250);
  assert.equal(resolveJarGrams({ jar_size: '1 kg' }), 1000);
  assert.equal(resolveJarGrams({ jar_grams: 750 }), 750);
});

test('procurement deduplicates linked requirements + POs, ignores cancelled orders, and separates liquid L', () => {
  const range = resolveDateRange('all', null, null, FIXED_NOW);
  const dash = computeManufacturerAnalytics(buildRealisticDataset(), range);

  // PO-101 (100 kg, linked to req-linked-1) + PO-103 (40 kg) + req-open-2 (150 kg) = 290 kg.
  // req-linked-1 is NOT double counted; req-cancelled-3 (500 kg) is excluded; PO-102 (50 L) is tracked in nonKgVolumeLiters.
  assert.equal(dash.kpis.procurement.totalOrderedKg, 290);
  assert.equal(dash.kpis.procurement.nonKgVolumeLiters, 50);
  assert.equal(dash.kpis.procurement.supplierAcceptedKg, 260); // 100 + 40 + 120
  assert.equal(dash.kpis.procurement.dispatchedKg, 140); // PO-101 (100) + PO-103 (40)
  assert.equal(dash.kpis.procurement.inTransitKg, 40); // PO-103 dispatched, not received yet
  assert.equal(dash.kpis.procurement.receivedKg, 100); // mr-1 received 100 kg
  assert.equal(dash.kpis.procurement.pendingDeliveryKg, 160); // PO-103 (40) + req-open-2 accepted pending (120)
  assert.equal(dash.procurement.rows.length, 5); // 3 POs + 2 unlinked requirements (incl. cancelled row for audit trail)
});

test('raw material inventory excludes reserved & rejected lots and never double-subtracts consumption', () => {
  const range = resolveDateRange('all', null, null, FIXED_NOW);
  const dash = computeManufacturerAnalytics(buildRealisticDataset(), range);

  // Accepted lots only: Guntur Mirchi (42 avail, 10 res) + Raw Mango (15 avail, 5 res).
  // Rejected lot (8 kg) excluded from available; Oil (20 L) tracked in nonKgAvailableLiters.
  assert.equal(dash.kpis.rawInventory.availableKg, 57);
  assert.equal(dash.kpis.rawInventory.reservedKg, 15);
  assert.equal(dash.kpis.rawInventory.nonKgAvailableLiters, 20);
  assert.equal(dash.kpis.rawInventory.totalAcceptedKg, 92); // from mr-1 accepted_quantity
  assert.equal(dash.kpis.rawInventory.rejectedKg, 8); // from mr-1 rejected_quantity
  // Consumption recorded in BOTH ledger (40 kg for BATCH-1) AND batch allocations (40 kg for BATCH-1) must equal 40, NOT 80!
  assert.equal(dash.kpis.rawInventory.consumedKg, 40);
  assert.equal(dash.kpis.rawInventory.lowStockIngredientCount, 1); // Raw Mango 15 kg < 25 kg threshold
});

test('production separates planned vs actual output, computes real yield %, and preserves stage boundaries', () => {
  const range = resolveDateRange('all', null, null, FIXED_NOW);
  const dash = computeManufacturerAnalytics(buildRealisticDataset(), range);

  // Planned: 50 + 30 + 25 = 105 kg; Actual: 46 + 0 + 24 = 70 kg (BATCH-2 actual is 0, NEVER replaced by target 30!)
  assert.equal(dash.kpis.production.plannedProductionKg, 105);
  assert.equal(dash.kpis.production.actualProductionOutputKg, 70);
  assert.equal(dash.kpis.production.productionInProgressKg, 30); // BATCH-2 in production
  assert.equal(dash.kpis.production.activeBatchesCount, 1); // BATCH-2 (IN PRODUCTION) only; BATCH-3 (READY_FOR_QA) already completed production
  assert.equal(dash.kpis.production.completedBatchesCount, 2); // BATCH-1 + BATCH-3

  // Yield % computed ONLY from BATCH-1 (46 kg actual output / 40 kg actual input = 115%)
  assert.equal(dash.wastageEfficiency.yieldCalculableBatches, 1);
  assert.equal(dash.wastageEfficiency.batchYieldPct, 115);

  // Strict 3-way wastage separation
  assert.equal(dash.wastageEfficiency.rawMaterialRejectionKg, 8);
  assert.equal(dash.wastageEfficiency.productionWastageKg, 3);
  assert.equal(dash.wastageEfficiency.finishedQaRejectionKg, 2);
});

test('preservation tracks maturing, completed, and product-specific overdue batches', () => {
  const range = resolveDateRange('all', null, null, FIXED_NOW);
  const dash = computeManufacturerAnalytics(buildRealisticDataset(), range);

  assert.equal(dash.kpis.preservation.totalUnderPreservation, 1);
  assert.equal(dash.kpis.preservation.quantityMaturingKg, 18);
  assert.equal(dash.kpis.preservation.maturationCompletedKg, 24);
  assert.equal(dash.kpis.preservation.overdueBatchesCount, 1); // expected 2026-12-08 < today 2026-12-10
});

test('quality check & finished goods enforce QA approval and Out-of-Stock Management sync', () => {
  const range = resolveDateRange('all', null, null, FIXED_NOW);
  const dash = computeManufacturerAnalytics(buildRealisticDataset(), range);

  // Quality Check: BATCH-1 approved 44 kg / rejected 2 kg; BATCH-3 awaiting inspection 24 kg; fin-3 On Hold 20 kg
  assert.equal(dash.kpis.qualityCheck.qaApprovedKg, 44);
  assert.equal(dash.kpis.qualityCheck.rejectedKg, 2);
  assert.equal(dash.kpis.qualityCheck.awaitingInspectionKg, 24);
  assert.equal(dash.kpis.qualityCheck.onHoldKg, 20);

  // Finished Goods:
  // fin-1 (Andhra Avakaya, Published): 44 kg QA approved, 5 kg reserved, 14 kg sold, 25 kg saleable.
  // fin-2 (Gongura Pickle, Published but manual_out_of_stock=true): 10 kg QA approved, 0 kg customer-saleable!
  // fin-3 (On Hold): NEVER counted in QA-approved or saleable stock!
  assert.equal(dash.kpis.finishedGoods.totalQaApprovedKg, 54); // 44 + 10 (excludes On Hold 20 kg)
  assert.equal(dash.kpis.finishedGoods.saleableStockKg, 25); // excludes Gongura (manual OOS) and Tomato (On Hold)
  assert.equal(dash.kpis.finishedGoods.reservedForOrdersKg, 5);
  assert.equal(dash.kpis.finishedGoods.soldStockKg, 14);
  assert.equal(dash.kpis.finishedGoods.outOfStockProductCount, 2); // Gongura (manual OOS) + Tomato (tracked On Hold lot with 0 saleable)

  // Pipeline strictly labels RAW_MATERIAL (steps 1-3) vs FINISHED_PICKLE (steps 4-8)
  assert.equal(dash.pipeline.length, 8);
  assert.deepEqual(
    dash.pipeline.map((p) => p.weightClass),
    [
      'RAW_MATERIAL',
      'RAW_MATERIAL',
      'RAW_MATERIAL',
      'FINISHED_PICKLE',
      'FINISHED_PICKLE',
      'FINISHED_PICKLE',
      'FINISHED_PICKLE',
      'FINISHED_PICKLE',
    ]
  );
});

test('date range presets and custom filters scope transactional records accurately', () => {
  const customRange = resolveDateRange('custom', '2026-12-08', '2026-12-10', FIXED_NOW);
  const dash = computeManufacturerAnalytics(buildRealisticDataset(), customRange);

  // Only PO-103 (Dec 9, 40 kg) + req-open-2 (Dec 8, 150 kg) fall in Dec 8–10; PO-101 (Dec 2) is outside range!
  assert.equal(dash.kpis.procurement.totalOrderedKg, 190);
  // Only BATCH-2 (Dec 9) falls in Dec 8–10; BATCH-1 (Dec 5) and BATCH-3 (Dec 6) are outside range
  assert.equal(dash.kpis.production.plannedProductionKg, 30);
  assert.equal(dash.kpis.production.actualProductionOutputKg, 0);
  // Current inventory snapshot remains accurate regardless of transactional date range
  assert.equal(dash.kpis.rawInventory.availableKg, 57);
});

test('empty dataset returns clean zero state without NaN or fabricated data', () => {
  const range = resolveDateRange('30d', null, null, FIXED_NOW);
  const dash = computeManufacturerAnalytics(
    {
      now: FIXED_NOW,
      requirements: [],
      purchaseOrders: [],
      materialReceipts: [],
      inventoryLots: [],
      rawLedger: [],
      productionBatches: [],
      preservationRecords: [],
      finishedLots: [],
      customerProducts: [],
    },
    range
  );

  assert.equal(dash.kpis.procurement.totalOrderedKg, 0);
  assert.equal(dash.kpis.rawInventory.availableKg, 0);
  assert.equal(dash.kpis.production.actualProductionOutputKg, 0);
  assert.equal(dash.kpis.finishedGoods.saleableStockKg, 0);
  assert.equal(dash.wastageEfficiency.batchYieldPct, null);
  assert.equal(dash.wastageEfficiency.inputVarianceKg, null);
  assert.equal(dash.historicalTrends.length, 0);
});
