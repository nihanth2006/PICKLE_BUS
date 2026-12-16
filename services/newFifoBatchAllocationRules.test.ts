import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FifoAllocationMutex,
  applyFifoAllocationPlan,
  calculatePreservationDuration,
  computeFifoQueueRanks,
  computePreservationDashboardSummary,
  filterPreservationBatches,
  formatPreservationBatchCode,
  planFifoBatchAllocation,
  restoreFifoAllocationsOnCancel,
  type BatchAllocationRecord,
  type PreservationBatchRecord,
} from './newFifoBatchAllocationRules';

function makeBatch(overrides: Partial<PreservationBatchRecord> & {
  id: string;
  batchCode: string;
  batchSequence: number;
  preservationStartDate: string;
  availableQuantityKg: number;
}): PreservationBatchRecord {
  const orig = overrides.originalQuantityKg ?? overrides.availableQuantityKg;
  const allocated = overrides.allocatedQuantityKg ?? Math.max(0, orig - overrides.availableQuantityKg);
  const status = overrides.fifoStatus ?? 'RELEASED';
  return {
    id: overrides.id,
    batchCode: overrides.batchCode,
    batchSequence: overrides.batchSequence,
    manufacturerId: overrides.manufacturerId ?? 'mfg-1',
    productionBatchId: overrides.productionBatchId ?? `PROD-${overrides.batchSequence}`,
    productId: overrides.productId ?? 'prod-avakaya',
    productName: overrides.productName ?? 'Avakaya Mango Pickle',
    recipeVersion: overrides.recipeVersion ?? '1.0',
    storageLocation: overrides.storageLocation ?? 'Traditional Oil Seal Vat #1',
    processDetails: overrides.processDetails ?? 'Ceramic Barni Oil Immersion Curing',
    remarks: overrides.remarks ?? '',
    preservationStartDate: overrides.preservationStartDate,
    expectedReleaseDate: overrides.expectedReleaseDate ?? '2026-12-10',
    actualReleaseDate:
      overrides.actualReleaseDate !== undefined
        ? overrides.actualReleaseDate
        : status === 'RELEASED' || status === 'EXHAUSTED'
        ? '2026-12-10'
        : null,
    releasedAt: status === 'RELEASED' ? '2026-12-10T08:00:00.000Z' : null,
    preservationDurationDays: overrides.preservationDurationDays ?? 10,
    originalQuantityKg: orig,
    allocatedQuantityKg: allocated,
    availableQuantityKg: overrides.availableQuantityKg,
    unitLabel: 'kg',
    fifoStatus: status,
    maturationStatus: status === 'RELEASED' ? 'Completed' : 'In Progress',
    holdOrCancelReason: overrides.holdOrCancelReason ?? '',
    createdAt: overrides.createdAt ?? `${overrides.preservationStartDate}T06:00:00.000Z`,
    updatedAt: overrides.updatedAt ?? `${overrides.preservationStartDate}T06:00:00.000Z`,
  };
}

test('Test A – Oldest Batch First: allocates 30 kg exclusively from Dec 1 Batch 001 before Dec 11 Batch 002', () => {
  const b1 = makeBatch({
    id: 'pres-1',
    batchCode: 'AVK-20261201-001',
    batchSequence: 1,
    preservationStartDate: '2026-12-01',
    availableQuantityKg: 50,
    fifoStatus: 'RELEASED',
  });
  const b2 = makeBatch({
    id: 'pres-2',
    batchCode: 'AVK-20261211-002',
    batchSequence: 2,
    preservationStartDate: '2026-12-11',
    expectedReleaseDate: '2026-12-20',
    actualReleaseDate: '2026-12-20',
    availableQuantityKg: 100,
    fifoStatus: 'RELEASED',
  });

  // Pass intentionally out of order to verify sorting always enforces oldest-first
  const plan = planFifoBatchAllocation([b2, b1], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 30 },
  ]);

  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.allocations.length, 1);
  assert.equal(plan.allocations[0].batchCode, 'AVK-20261201-001');
  assert.equal(plan.allocations[0].allocatedQuantityKg, 30);
  assert.equal(plan.allocations[0].remainingAvailableKg, 20);
  assert.equal(plan.allocations[0].nextFifoStatus, 'RELEASED');
});

test('Test B – Oldest Batch Exhausted: allocates 20 kg from Batch 001 (becomes EXHAUSTED) and 5 kg from Batch 002', () => {
  const b1 = makeBatch({
    id: 'pres-1',
    batchCode: 'AVK-20261201-001',
    batchSequence: 1,
    preservationStartDate: '2026-12-01',
    originalQuantityKg: 50,
    allocatedQuantityKg: 30,
    availableQuantityKg: 20,
    fifoStatus: 'RELEASED',
  });
  const b2 = makeBatch({
    id: 'pres-2',
    batchCode: 'AVK-20261211-002',
    batchSequence: 2,
    preservationStartDate: '2026-12-11',
    availableQuantityKg: 100,
    fifoStatus: 'RELEASED',
  });

  const plan = planFifoBatchAllocation([b1, b2], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 25 },
  ]);

  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.allocations.length, 2);
  assert.equal(plan.allocations[0].batchCode, 'AVK-20261201-001');
  assert.equal(plan.allocations[0].allocatedQuantityKg, 20);
  assert.equal(plan.allocations[0].nextFifoStatus, 'EXHAUSTED');
  assert.equal(plan.allocations[1].batchCode, 'AVK-20261211-002');
  assert.equal(plan.allocations[1].allocatedQuantityKg, 5);
  assert.equal(plan.allocations[1].remainingAvailableKg, 95);

  const applied = applyFifoAllocationPlan({
    batches: [b1, b2],
    plan,
    orderId: 'ORD-2026-002',
    orderNumber: 'ORD-2026-002',
  });
  assert.equal(applied.updatedBatches[0].fifoStatus, 'EXHAUSTED');
  assert.equal(applied.updatedBatches[0].availableQuantityKg, 0);
  assert.equal(applied.updatedBatches[1].availableQuantityKg, 95);
});

test('Test C – Multiple Batches: splits 70 kg order across Batch 001 (20 kg), Batch 002 (30 kg), and Batch 003 (20 kg)', () => {
  const b1 = makeBatch({
    id: 'pres-1',
    batchCode: 'AVK-20261201-001',
    batchSequence: 1,
    preservationStartDate: '2026-12-01',
    availableQuantityKg: 20,
  });
  const b2 = makeBatch({
    id: 'pres-2',
    batchCode: 'AVK-20261211-002',
    batchSequence: 2,
    preservationStartDate: '2026-12-11',
    availableQuantityKg: 30,
  });
  const b3 = makeBatch({
    id: 'pres-3',
    batchCode: 'AVK-20261221-003',
    batchSequence: 3,
    preservationStartDate: '2026-12-21',
    availableQuantityKg: 50,
  });

  const plan = planFifoBatchAllocation([b3, b1, b2], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 70 },
  ]);

  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.allocations.length, 3);
  assert.deepEqual(
    plan.allocations.map((a) => ({ code: a.batchCode, qty: a.allocatedQuantityKg, rem: a.remainingAvailableKg })),
    [
      { code: 'AVK-20261201-001', qty: 20, rem: 0 },
      { code: 'AVK-20261211-002', qty: 30, rem: 0 },
      { code: 'AVK-20261221-003', qty: 20, rem: 30 },
    ]
  );
});

test('Test D – Different Products: Mango Pickle order never allocates from older Lemon Pickle batch', () => {
  const lemonOld = makeBatch({
    id: 'pres-lemon-1',
    batchCode: 'LMN-20261101-001',
    batchSequence: 1,
    productId: 'prod-lemon',
    productName: 'Lemon Pickle',
    preservationStartDate: '2026-11-01',
    availableQuantityKg: 100,
  });
  const mangoNewer = makeBatch({
    id: 'pres-mango-2',
    batchCode: 'AVK-20261205-002',
    batchSequence: 2,
    productId: 'prod-avakaya',
    productName: 'Avakaya Mango Pickle',
    preservationStartDate: '2026-12-05',
    availableQuantityKg: 40,
  });

  const plan = planFifoBatchAllocation([lemonOld, mangoNewer], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 15 },
  ]);

  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.allocations.length, 1);
  assert.equal(plan.allocations[0].batchCode, 'AVK-20261205-002');
  assert.equal(plan.allocations[0].productId, 'prod-avakaya');
});

test('Test E – Unreleased Batch: skips older PRESERVING/READY_FOR_RELEASE batch (even past expected date) and allocates oldest RELEASED batch', () => {
  const olderUnreleased = makeBatch({
    id: 'pres-1',
    batchCode: 'AVK-20261201-001',
    batchSequence: 1,
    preservationStartDate: '2026-12-01',
    expectedReleaseDate: '2026-12-10',
    actualReleaseDate: null,
    availableQuantityKg: 50,
    fifoStatus: 'READY_FOR_RELEASE',
  });
  const olderPreserving = makeBatch({
    id: 'pres-2',
    batchCode: 'AVK-20261203-002',
    batchSequence: 2,
    preservationStartDate: '2026-12-03',
    actualReleaseDate: null,
    availableQuantityKg: 60,
    fifoStatus: 'PRESERVING',
  });
  const newerReleased = makeBatch({
    id: 'pres-3',
    batchCode: 'AVK-20261211-003',
    batchSequence: 3,
    preservationStartDate: '2026-12-11',
    actualReleaseDate: '2026-12-20',
    availableQuantityKg: 80,
    fifoStatus: 'RELEASED',
  });

  const plan = planFifoBatchAllocation([olderUnreleased, olderPreserving, newerReleased], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 25 },
  ]);

  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.allocations.length, 1);
  assert.equal(plan.allocations[0].batchCode, 'AVK-20261211-003');
  assert.equal(plan.allocations[0].allocatedQuantityKg, 25);
});

test('Test F – Cancelled and On-Hold Batches: skipped cleanly in favor of next eligible released batch', () => {
  const cancelledOld = makeBatch({
    id: 'pres-1',
    batchCode: 'AVK-20261201-001',
    batchSequence: 1,
    preservationStartDate: '2026-12-01',
    availableQuantityKg: 50,
    fifoStatus: 'CANCELLED',
  });
  const onHoldOld = makeBatch({
    id: 'pres-2',
    batchCode: 'AVK-20261205-002',
    batchSequence: 2,
    preservationStartDate: '2026-12-05',
    availableQuantityKg: 40,
    fifoStatus: 'ON_HOLD',
  });
  const eligible = makeBatch({
    id: 'pres-3',
    batchCode: 'AVK-20261211-003',
    batchSequence: 3,
    preservationStartDate: '2026-12-11',
    availableQuantityKg: 60,
    fifoStatus: 'RELEASED',
  });

  const plan = planFifoBatchAllocation([cancelledOld, onHoldOld, eligible], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 35 },
  ]);

  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.allocations.length, 1);
  assert.equal(plan.allocations[0].batchCode, 'AVK-20261211-003');
  assert.equal(plan.allocations[0].allocatedQuantityKg, 35);
});

test('Test G – Insufficient Stock: rejects atomically with shortfall details and zero partial mutation', () => {
  const b1 = makeBatch({
    id: 'pres-1',
    batchCode: 'AVK-20261201-001',
    batchSequence: 1,
    preservationStartDate: '2026-12-01',
    availableQuantityKg: 20,
  });
  const b2 = makeBatch({
    id: 'pres-2',
    batchCode: 'AVK-20261211-002',
    batchSequence: 2,
    preservationStartDate: '2026-12-11',
    availableQuantityKg: 15,
  });

  const plan = planFifoBatchAllocation([b1, b2], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 50 },
  ]);

  assert.equal(plan.ok, false);
  if (plan.ok) return;
  assert.equal(plan.code, 'INSUFFICIENT_STOCK');
  assert.equal(plan.availableKg, 35);
  assert.equal(plan.shortfallKg, 15);
  // Original batches remain untouched
  assert.equal(b1.availableQuantityKg, 20);
  assert.equal(b2.availableQuantityKg, 15);
});

test('Test H – Concurrent Orders: two simultaneous orders cannot double-allocate remaining stock', async () => {
  let liveBatches: PreservationBatchRecord[] = [
    makeBatch({
      id: 'pres-1',
      batchCode: 'AVK-20261201-001',
      batchSequence: 1,
      preservationStartDate: '2026-12-01',
      availableQuantityKg: 40,
    }),
  ];

  const mutex = new FifoAllocationMutex();

  async function placeConcurrentOrder(orderId: string, requestedKg: number) {
    return mutex.runExclusive(async () => {
      // Simulate async DB read/write latency inside the critical section
      await new Promise((r) => setTimeout(r, 10));
      const plan = planFifoBatchAllocation(liveBatches, [
        { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg },
      ]);
      if (!plan.ok) {
        return { orderId, ok: false as const, error: plan.error };
      }
      const applied = applyFifoAllocationPlan({
        batches: liveBatches,
        plan,
        orderId,
        orderNumber: orderId,
      });
      liveBatches = applied.updatedBatches;
      return { orderId, ok: true as const, allocations: applied.allocationRecords };
    });
  }

  // Two simultaneous orders each requesting 30 kg against 40 kg total stock
  const [res1, res2] = await Promise.all([
    placeConcurrentOrder('ORD-CONC-1', 30),
    placeConcurrentOrder('ORD-CONC-2', 30),
  ]);

  const successes = [res1, res2].filter((r) => r.ok);
  const failures = [res1, res2].filter((r) => !r.ok);
  assert.equal(successes.length, 1);
  assert.equal(failures.length, 1);
  assert.equal(liveBatches[0].availableQuantityKg, 10);
  assert.equal(liveBatches[0].allocatedQuantityKg, 30);
});

test('Test I – Traceability, Duration Calculation, Unique Batch IDs & Safe Cancellation Restoration', () => {
  // Unique non-reusable batch IDs
  const code1 = formatPreservationBatchCode('Avakaya Mango Pickle', '2026-12-01', 1);
  const code2 = formatPreservationBatchCode('Avakaya Mango Pickle', '2026-12-11', 2);
  const code3 = formatPreservationBatchCode('Avakaya Mango Pickle', '2026-12-21', 3);
  assert.equal(code1, 'AVK-20261201-001');
  assert.equal(code2, 'AVK-20261211-002');
  assert.equal(code3, 'AVK-20261221-003');

  // Duration calculation (Dec 1 -> Dec 10, 10 days, zero double-counting)
  const durMid = calculatePreservationDuration(
    {
      preservationStartDate: '2026-12-01',
      expectedReleaseDate: '2026-12-10',
      configuredDurationDays: 10,
      fifoStatus: 'PRESERVING',
    },
    '2026-12-05'
  );
  assert.equal(durMid.totalPreservationDays, 10);
  assert.equal(durMid.completedDays, 4);
  assert.equal(durMid.remainingDays, 6);

  const durComplete = calculatePreservationDuration(
    {
      preservationStartDate: '2026-12-01',
      expectedReleaseDate: '2026-12-10',
      actualReleaseDate: '2026-12-10',
      configuredDurationDays: 10,
      fifoStatus: 'RELEASED',
    },
    '2026-12-10'
  );
  assert.equal(durComplete.completedDays, 10);
  assert.equal(durComplete.remainingDays, 0);

  // Order traceability preserves all 3 batches even after Batch 1 & 2 become EXHAUSTED
  const b1 = makeBatch({ id: 'p1', batchCode: code1, batchSequence: 1, preservationStartDate: '2026-12-01', availableQuantityKg: 20 });
  const b2 = makeBatch({ id: 'p2', batchCode: code2, batchSequence: 2, preservationStartDate: '2026-12-11', availableQuantityKg: 30 });
  const b3 = makeBatch({ id: 'p3', batchCode: code3, batchSequence: 3, preservationStartDate: '2026-12-21', availableQuantityKg: 50 });

  const ranks = computeFifoQueueRanks([b3, b2, b1]);
  assert.equal(ranks.get('p1'), 1);
  assert.equal(ranks.get('p2'), 2);
  assert.equal(ranks.get('p3'), 3);

  const plan = planFifoBatchAllocation([b1, b2, b3], [
    { productId: 'prod-avakaya', productName: 'Avakaya Mango Pickle', requestedKg: 70 },
  ]);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;

  const applied = applyFifoAllocationPlan({
    batches: [b1, b2, b3],
    plan,
    orderId: 'ORD-2026-001',
    orderNumber: 'ORD-2026-001',
  });

  // Verify complete traceability for ORD-2026-001
  assert.equal(applied.allocationRecords.length, 3);
  assert.deepEqual(
    applied.allocationRecords.map((r) => [r.batchCode, r.allocatedQuantityKg, r.preservationStartDate]),
    [
      ['AVK-20261201-001', 20, '2026-12-01'],
      ['AVK-20261211-002', 30, '2026-12-11'],
      ['AVK-20261221-003', 20, '2026-12-21'],
    ]
  );

  // Dashboard summary & search filtering
  const summary = computePreservationDashboardSummary(applied.updatedBatches);
  assert.equal(summary.totalBatches, 3);
  assert.equal(summary.exhaustedBatches, 2);
  assert.equal(summary.releasedAndAvailable, 1);
  assert.equal(summary.totalAvailableReleasedKg, 30);
  assert.equal(summary.totalAllocatedKg, 70);

  const searchHits = filterPreservationBatches(applied.updatedBatches, {
    status: 'EXHAUSTED',
    query: '20261211',
  });
  assert.equal(searchHits.length, 1);
  assert.equal(searchHits[0].batchCode, 'AVK-20261211-002');

  // Safe cancellation restoration: restores ALLOCATED rows back to original batches
  const restored = restoreFifoAllocationsOnCancel({
    batches: applied.updatedBatches,
    allocations: applied.allocationRecords,
    orderId: 'ORD-2026-001',
  });
  assert.equal(restored.restoredCount, 3);
  assert.equal(restored.updatedBatches[0].availableQuantityKg, 20);
  assert.equal(restored.updatedBatches[0].fifoStatus, 'RELEASED');
  assert.equal(restored.updatedBatches[1].availableQuantityKg, 30);
  assert.equal(restored.updatedBatches[2].availableQuantityKg, 50);

  // Already DISPATCHED allocations must NEVER be auto-restored
  const dispatchedAllocs: BatchAllocationRecord[] = applied.allocationRecords.map((a) => ({
    ...a,
    allocationStatus: 'DISPATCHED',
  }));
  const noRestore = restoreFifoAllocationsOnCancel({
    batches: applied.updatedBatches,
    allocations: dispatchedAllocs,
    orderId: 'ORD-2026-001',
  });
  assert.equal(noRestore.restoredCount, 0);
  assert.equal(noRestore.updatedBatches[0].availableQuantityKg, 0);
});
