import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SingleFlightBatchGuard,
  buildBatchDetailsRoute,
  buildConfirmedSimulatorBatchPayload,
  generateCanonicalBatchId,
  validateSimulatorBatchConfirmation,
} from './newCostSimulatorBatch';

test('Cost Simulator Batch Confirmation Rules', async (t) => {
  await t.test('generates valid canonical batch ID and validates recipe & yield fields', () => {
    const batchId = generateCanonicalBatchId('Andhra Avakaya Mango Pickle', 1765000004321, () => 0.5);
    assert.match(batchId, /^BATCH-AND-\d{7}$/);

    const badTarget = validateSimulatorBatchConfirmation({
      productId: 'prod-avakaya',
      productName: 'Andhra Avakaya Mango Pickle',
      category: 'Fruit & vegetables',
      recipeVersion: 'Recipe v3.2',
      targetKg: 0,
      packageGrams: 500,
      finishedJars: 160,
      manufacturingLocation: 'Jeedimetla Plant',
      ingredients: [],
      expenses: [],
      totalRawCost: 1000,
      totalExpenseCost: 500,
      totalProductionCost: 1500,
      costPerKg: 0,
      costPerJar: 9.38,
      selectedMarginPct: 40,
      recommendedSellingPricePerJar: 15.63,
      approvalNotes: '',
      verifiedBy: 'Chef',
    });
    assert.equal(badTarget.valid, false);

    const good = validateSimulatorBatchConfirmation({
      productId: 'prod-avakaya',
      productName: 'Andhra Avakaya Mango Pickle',
      category: 'Fruit & vegetables',
      recipeVersion: 'Recipe v3.2',
      targetKg: 80,
      packageGrams: 500,
      finishedJars: 160,
      manufacturingLocation: 'Jeedimetla Plant',
      ingredients: [],
      expenses: [],
      totalRawCost: 8225,
      totalExpenseCost: 12800,
      totalProductionCost: 21025,
      costPerKg: 262.81,
      costPerJar: 131.41,
      selectedMarginPct: 40,
      recommendedSellingPricePerJar: 219.01,
      approvalNotes: 'Approved at 40% target margin',
      verifiedBy: 'HEMAVATHI STORES',
    });
    assert.equal(good.valid, true);
  });

  await t.test('builds payload and Expo Router destination targeting existing /manufacturer/newBatchDetails', () => {
    const payload = buildConfirmedSimulatorBatchPayload(
      {
        productId: 'prod-avakaya',
        productName: 'Andhra Avakaya Mango Pickle',
        category: 'Fruit & vegetables',
        recipeVersion: 'Recipe v3.2',
        targetKg: 80,
        packageGrams: 500,
        finishedJars: 160,
        manufacturingLocation: 'Jeedimetla Plant, Hyderabad',
        ingredients: [
          {
            id: 'ing-1',
            name: 'Raw Totapuri Mango',
            quantity: 50,
            unit: 'kg',
            costPerUnit: 42,
            supplier: 'RYTHU SEVA (FPO)',
          },
        ],
        expenses: [{ id: 'exp-1', name: 'Glass Jars (500g)', amount: 3200 }],
        totalRawCost: 2100,
        totalExpenseCost: 3200,
        totalProductionCost: 5300,
        costPerKg: 66.25,
        costPerJar: 33.125,
        selectedMarginPct: 40,
        recommendedSellingPricePerJar: 55.21,
        approvalNotes: 'Summer 2026 run',
        verifiedBy: 'HEMAVATHI STORES',
      },
      'BATCH-AND-1234567'
    );

    assert.equal(payload.batchId, 'BATCH-AND-1234567');
    assert.equal(payload.recipeId, 'REC-AVAKAYA-001');
    assert.equal(payload.targetKg, 80);
    assert.equal(payload.finishedJars, 160);
    assert.equal(payload.ingredientSnapshot.length, 1);
    assert.equal(payload.ingredientSnapshot[0].lineTotal, 2100);

    const route = buildBatchDetailsRoute(payload, true);
    assert.equal(route.pathname, '/manufacturer/newBatchDetails');
    assert.notEqual(route.pathname, '/manufacturer/purchase-orders');
    assert.equal(route.params.batchId, 'BATCH-AND-1234567');
    assert.equal(route.params.recipeVersion, 'Recipe v3.2');
    assert.equal(route.params.targetKg, '80');
    assert.equal(route.params.finishedJars, '160');
    assert.equal(route.params.persistedToSupabase, '1');
  });

  await t.test('SingleFlightBatchGuard prevents duplicate batch creation on rapid or repeated presses', async () => {
    const guard = new SingleFlightBatchGuard<{ batchId: string }>();
    let executions = 0;

    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const p1 = guard.runOnce(async () => {
      executions += 1;
      await firstGate;
      return { batchId: 'BATCH-AND-9999001' };
    });

    // Rapid second tap while first request is still in-flight
    const r2 = await guard.runOnce(async () => {
      executions += 1;
      return { batchId: 'BATCH-AND-9999002' };
    });
    assert.equal(r2.status, 'skipped_in_flight');

    releaseFirst();
    const r1 = await p1;
    assert.equal(r1.status, 'executed');
    assert.equal(r1.result?.batchId, 'BATCH-AND-9999001');

    // Third tap after completion reuses confirmed batch rather than creating another
    const r3 = await guard.runOnce(async () => {
      executions += 1;
      return { batchId: 'BATCH-AND-9999003' };
    });
    assert.equal(r3.status, 'reused_confirmed');
    assert.equal(r3.result?.batchId, 'BATCH-AND-9999001');
    assert.equal(executions, 1);

    // Resetting allows starting a genuinely new batch later
    guard.reset();
    const r4 = await guard.runOnce(async () => {
      executions += 1;
      return { batchId: 'BATCH-AND-9999004' };
    });
    assert.equal(r4.status, 'executed');
    assert.equal(r4.result?.batchId, 'BATCH-AND-9999004');
    assert.equal(executions, 2);
  });
});
