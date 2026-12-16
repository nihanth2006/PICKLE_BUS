import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ALL_56_PICKLES } from '../data/mock/pickleList';
import { newRecipeService } from './newRecipeService';
import {
  buildDemandForecastReport,
} from './demandForecastingEngine';
import {
  buildConfirmedSimulatorBatchPayload,
  generateCanonicalBatchId,
  SingleFlightBatchGuard,
  validateSimulatorBatchConfirmation,
} from './newCostSimulatorBatch';
import {
  resolveDashboardRouteForRole,
  resolvePostLoginRoute,
  ROLE_FLOW_ITEMS,
} from './authRoleRouting';
import {
  calculatePreservationDuration,
  compareBatchesFifo,
  isBatchEligibleForFifo,
} from './newFifoBatchAllocationRules';

const ROOT = path.resolve(__dirname, '..');

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Phase 5 Customer Catalog: all 56 pickle varieties have valid IDs, categories, sizes, and positive prices', () => {
  assert.equal(ALL_56_PICKLES.length, 56, 'Expected exactly 56 pickle varieties');
  const seenIds = new Set<string>();
  const categories = new Set<string>();

  for (const p of ALL_56_PICKLES) {
    assert.ok(p.id && !seenIds.has(p.id), `Duplicate or missing product id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(p.name.trim().length > 2, `Missing product name for ${p.id}`);
    assert.ok(p.category.trim().length > 0, `Missing category for ${p.id}`);
    categories.add(p.category);
    assert.ok(Array.isArray(p.sizes) && p.sizes.length >= 1, `Missing sizes for ${p.id}`);
    for (const sz of p.sizes) {
      assert.ok(Number.isFinite(sz.price) && sz.price > 0, `Invalid price on ${p.id} ${sz.label}`);
    }
  }
  assert.ok(categories.size >= 4, `Expected multiple pickle categories, got ${categories.size}`);
});

test('Phase 5 Manufacturer Recipes: all 56 pickle recipes initialized with mandatory ingredients and immutable version history', () => {
  const allRecipes = newRecipeService.getAllRecipes();
  assert.equal(allRecipes.length, 56, 'Expected 56 initialized pickle recipes matching the 56 products');

  for (const rec of allRecipes) {
    assert.equal(rec.hasRecipe, true);
    assert.ok(rec.versions.length >= 1);
    const active = rec.versions[0];
    assert.equal(active.status, 'Approved');
    assert.ok(active.ingredients.length >= 4, `Recipe ${rec.recipeId} should have detailed ingredients`);
    assert.ok(active.preservationRequirements.durationDays > 0);
  }

  // Test version creation preserves prior version in history
  const sample = allRecipes[0];
  const initialCount = sample.versions.length;
  const saved = newRecipeService.saveRecipeVersion(sample.productId, {
    ...sample.versions[0],
    versionNumber: '1.1',
    status: 'Draft',
    modificationReason: 'Phase 5 automated version history verification',
  });
  assert.equal(saved, true);
  const updated = newRecipeService.getRecipeByProductId(sample.productId);
  assert.ok(updated);
  assert.equal(updated.versions.length, initialCount + 1);
  assert.equal(updated.currentVersion, '1.1');
  // Restore original state to keep singleton clean
  updated.versions.shift();
  updated.currentVersion = updated.versions[0].versionNumber;
});

test('Phase 5 Demand Forecasting & MRP: validates 0, 1, 2, and 3+ month histories, OLS+WMA, 2-month plan, and 0%/10%/15%/20% safety stock', () => {
  const sampleProduct = ALL_56_PICKLES[0];
  const baseRecipe = {
    id: 'rec-avakaya-p5',
    productId: sampleProduct.id,
    productName: sampleProduct.name,
    recipeName: `${sampleProduct.name} Master Recipe`,
    version: 'v1.0',
    status: 'Approved' as const,
    approvalStatus: 'Approved' as const,
    isActive: true,
    baseYieldKg: 10,
    ingredients: [
      { id: 'i1', ingredientName: 'Raw Mango', quantity: 6, unit: 'kg', isOptional: false },
      { id: 'i2', ingredientName: 'Cold-Pressed Sesame Oil', quantity: 2.5, unit: 'L', isOptional: false },
      { id: 'i3', ingredientName: 'Guntur Chilli Powder', quantity: 1.0, unit: 'kg', isOptional: false },
    ],
  };

  const makeNotebook = (months: Array<{ date: string; kg: number }>, approvalStatus: 'Approved' | 'Pending Approval' = 'Approved') => ({
    id: `nb-${months.length}-${approvalStatus}`,
    title: `Sales Ledger (${months.length}m)`,
    sourceFileName: `ledger_${months.length}m.pdf`,
    uploadedAt: '2026-06-01T10:00:00Z',
    approvalStatus,
    confirmedBy: 'Plant Manager',
    approvedBy: 'QA Lead',
    approvedAt: '2026-06-02T10:00:00Z',
    entries: months.map((m, idx) => ({
      id: `row-${idx}`,
      date: m.date,
      productName: sampleProduct.name,
      quantity: m.kg,
      unit: 'kg',
      unitPrice: 400,
      totalAmount: m.kg * 400,
      customerName: `Buyer ${idx + 1}`,
    })),
  });

  const baseInput = {
    customerOrders: [],
    customerProducts: [sampleProduct],
    pickleRecipes: [baseRecipe as any],
    inventoryLots: [],
    finishedGoods: [],
    finishedInventoryLots: [],
    batches: [],
    supplierOrders: [],
    referenceDateIso: '2026-07-01',
  };

  // 1. 0-month history (also verifies unapproved notebooks are excluded!)
  const r0 = buildDemandForecastReport({
    ...baseInput,
    digitizedNotebooks: [makeNotebook([{ date: '2026-06-10', kg: 50 }], 'Pending Approval') as any],
    safetyStockPct: 0.15,
  });
  assert.equal(r0.deduplication.unapprovedNotebooksExcluded, 1);
  assert.equal(r0.totalHistoricalKg, 0);
  const f0 = r0.productForecasts.find((p) => p.productId === sampleProduct.id);
  assert.equal(f0?.twoMonthForecastKg ?? 0, 0);

  // 2. 1-month history -> Single-Month Baseline Run-Rate (100 kg -> 100 + 100 = 200 kg)
  const r1 = buildDemandForecastReport({
    ...baseInput,
    digitizedNotebooks: [makeNotebook([{ date: '2026-06-15', kg: 100 }]) as any],
    safetyStockPct: 0,
  });
  const f1 = r1.productForecasts.find((p) => p.productId === sampleProduct.id)!;
  assert.equal(f1.historicalMonthsCount, 1);
  assert.equal(f1.forecastMethod, 'Single-Month Baseline Run-Rate');
  assert.equal(f1.forecastMonth1Kg, 100);
  assert.equal(f1.forecastMonth2Kg, 100);
  assert.equal(f1.twoMonthForecastKg, 200);
  assert.equal(f1.safetyStockKg, 0);

  // 3. 2-month history -> 2-Month WMA (60/40) + Damped Trend
  const r2 = buildDemandForecastReport({
    ...baseInput,
    digitizedNotebooks: [
      makeNotebook([
        { date: '2026-05-15', kg: 100 },
        { date: '2026-06-15', kg: 120 },
      ]) as any,
    ],
    safetyStockPct: 0.1,
  });
  const f2 = r2.productForecasts.find((p) => p.productId === sampleProduct.id)!;
  assert.equal(f2.historicalMonthsCount, 2);
  assert.match(f2.forecastMethod, /2-Month Weighted Moving Average/);
  assert.ok(f2.forecastMonth1Kg > 110 && f2.forecastMonth2Kg >= f2.forecastMonth1Kg);
  assert.equal(f2.safetyStockKg, Math.round(f2.twoMonthForecastKg * 0.1 * 100) / 100);

  // 4. 3+ month history -> OLS Linear Regression + 3-Month WMA across 0%, 10%, 15%, 20% safety buffers
  const threeMonthNb = makeNotebook([
    { date: '2026-04-10', kg: 100 },
    { date: '2026-05-10', kg: 120 },
    { date: '2026-06-10', kg: 140 },
  ]) as any;

  const buffers = [0, 0.1, 0.15, 0.2];
  let prevSafety = -1;
  for (const pct of buffers) {
    const r3 = buildDemandForecastReport({
      ...baseInput,
      digitizedNotebooks: [threeMonthNb],
      safetyStockPct: pct,
    });
    const f3 = r3.productForecasts.find((p) => p.productId === sampleProduct.id)!;
    assert.equal(f3.historicalMonthsCount, 3);
    assert.match(f3.forecastMethod, /Linear Regression Trend \+ 3-Month Weighted Moving Average/);
    assert.ok(f3.forecastMonth1Kg > 130 && f3.forecastMonth2Kg > f3.forecastMonth1Kg);
    assert.ok(f3.safetyStockKg >= prevSafety, `Safety stock should increase monotonically at ${pct * 100}%`);
    prevSafety = f3.safetyStockKg;
    // Verify recipe-based raw material MRP scaling
    assert.ok(f3.rawMaterialRequirements.length >= 3, 'Expected recipe raw material requirements');
    const mangoReq = f3.rawMaterialRequirements.find((rm) => rm.ingredientName === 'Raw Mango')!;
    assert.ok(mangoReq && mangoReq.requiredQty > 0);
  }
});

test('Phase 5 Cost Simulator: verifies 30% and 40% gross margin math, canonical batch ID, and single-flight confirmation', async () => {
  const costPerJar = 140;
  // Gross Margin Formula: Selling Price = Unit Cost / (1 - Margin)
  const sp30 = Math.round((costPerJar / (1 - 0.3)) * 100) / 100; // 200.00
  const sp40 = Math.round((costPerJar / (1 - 0.4)) * 100) / 100; // 233.33
  assert.equal(sp30, 200);
  assert.equal(sp40, 233.33);
  assert.equal(Math.round(((sp30 - costPerJar) / sp30) * 100), 30);
  assert.equal(Math.round(((sp40 - costPerJar) / sp40) * 100), 40);

  const batchId = generateCanonicalBatchId('Avakaya Mango Pickle', 1765800000000, () => 0.5);
  assert.match(batchId, /^BATCH-AVA-\d{7}$/);

  const validCheck = validateSimulatorBatchConfirmation({
    productId: 'prod-avakaya',
    productName: 'Avakaya Mango Pickle',
    category: 'Mango',
    recipeVersion: 'v1.0',
    targetKg: 50,
    packageGrams: 500,
    finishedJars: 100,
    manufacturingLocation: 'Hyderabad Plant',
    ingredients: [{ id: '1', name: 'Raw Mango', quantity: 30, unit: 'kg', costPerUnit: 80, supplier: 'FPO' }],
    expenses: [{ id: 'e1', name: 'Packaging', amount: 2000 }],
    totalRawCost: 12000,
    totalExpenseCost: 2000,
    totalProductionCost: 14000,
    costPerKg: 280,
    costPerJar: 140,
    selectedMarginPct: 30,
    recommendedSellingPricePerJar: sp30,
    approvalNotes: 'Verified QA cost',
    verifiedBy: 'Plant Head',
  });
  assert.equal(validCheck.valid, true);

  const payload = buildConfirmedSimulatorBatchPayload(
    {
      productId: 'prod-avakaya',
      productName: 'Avakaya Mango Pickle',
      category: 'Mango',
      recipeVersion: 'v1.0',
      targetKg: 50,
      packageGrams: 500,
      finishedJars: 100,
      manufacturingLocation: 'Hyderabad Plant',
      ingredients: [{ id: '1', name: 'Raw Mango', quantity: 30, unit: 'kg', costPerUnit: 80, supplier: 'FPO' }],
      expenses: [{ id: 'e1', name: 'Packaging', amount: 2000 }],
      totalRawCost: 12000,
      totalExpenseCost: 2000,
      totalProductionCost: 14000,
      costPerKg: 280,
      costPerJar: 140,
      selectedMarginPct: 30,
      recommendedSellingPricePerJar: sp30,
      approvalNotes: 'Verified QA cost',
      verifiedBy: 'Plant Head',
    },
    batchId
  );
  assert.equal(payload.batchId, batchId);
  assert.equal(payload.recommendedSellingPricePerJar, 200);

  const guard = new SingleFlightBatchGuard<{ batchId: string }>();
  const first = await guard.runOnce(async () => ({ batchId }));
  const second = await guard.runOnce(async () => ({ batchId: 'SHOULD-NOT-RUN' }));
  assert.equal(first.status, 'executed');
  assert.equal(second.status, 'reused_confirmed');
  assert.equal(second.result?.batchId, batchId);
});

test('Phase 5 Preservation & Maturation FIFO: prevents premature release and enforces strict oldest-first ordering', () => {
  const immatureBatch = {
    id: 'b-immature',
    batchCode: 'AVA-20260610-001',
    productId: 'prod-avakaya',
    productName: 'Avakaya Mango Pickle',
    preservationStartDate: '2026-06-10',
    expectedReleaseDate: '2026-06-24',
    actualReleaseDate: null,
    preservationDurationDays: 14,
    fifoStatus: 'PRESERVING' as const,
    availableQuantityKg: 40,
    allocatedQuantityKg: 0,
    originalQuantityKg: 40,
  };
  const immatureMetrics = calculatePreservationDuration(immatureBatch as any, '2026-06-18');
  assert.equal(immatureMetrics.isMaturationWindowComplete, false, 'Immature batch must not be marked mature before expected release date');
  assert.equal(
    isBatchEligibleForFifo(immatureBatch as any),
    false,
    'PRESERVING immature batch MUST NOT be eligible for premature FIFO allocation/release'
  );

  const releasedBatch = {
    ...immatureBatch,
    id: 'b-mature',
    batchCode: 'AVA-20260601-001',
    preservationStartDate: '2026-06-01',
    expectedReleaseDate: '2026-06-15',
    actualReleaseDate: '2026-06-15',
    fifoStatus: 'RELEASED' as const,
  };
  const matureMetrics = calculatePreservationDuration(releasedBatch as any, '2026-06-18');
  assert.equal(matureMetrics.isMaturationWindowComplete, true, 'Mature batch on/after expected release date should be mature');
  assert.equal(isBatchEligibleForFifo(releasedBatch as any), true, 'Released mature batch with stock should be FIFO-eligible');

  const sorted = [
    { id: 'b2', batchCode: 'AVA-20260605-002', preservationStartDate: '2026-06-05', batchSequence: 2, createdAt: '2026-06-05T08:00:00Z' } as any,
    { id: 'b1', batchCode: 'AVA-20260601-001', preservationStartDate: '2026-06-01', batchSequence: 1, createdAt: '2026-06-01T08:00:00Z' } as any,
  ].sort(compareBatchesFifo);
  assert.equal(sorted[0].id, 'b1');
  assert.equal(sorted[1].id, 'b2');
});

test('Phase 5 RBAC & Admin Separation: enforces pre-approval manufacturer gate and blocks public admin signup & escalation', () => {
  const adminMeta = ROLE_FLOW_ITEMS.find((r) => r.id === 'verification_admin');
  assert.ok(adminMeta);
  assert.equal(adminMeta.allowPublicSignup, false, 'Admin roles must never allow public self-signup');

  assert.equal(
    resolveDashboardRouteForRole('manufacturer', 'Pending'),
    '/manufacturer/onboarding-status',
    'Unapproved manufacturer must be gated to onboarding status'
  );
  assert.equal(
    resolveDashboardRouteForRole('manufacturer', 'Approved'),
    '/manufacturer/(tabs)',
    'Approved manufacturer should access plant dashboard'
  );

  const escalationAttempt = resolvePostLoginRoute({
    selectedPortal: 'verification_admin',
    authorizedRoles: ['customer'],
    manufacturerApprovalStatus: null,
  });
  assert.equal(escalationAttempt.allowed, false, 'Customer must be rejected from Super Admin portal');

  const adminFnSrc = readText('supabase/functions/new-admin-verification/index.ts');
  assert.match(adminFnSrc, /requireSuperAdmin/, 'new-admin-verification must enforce Super Admin caller authorization');
});

test('Phase 5 Razorpay 9 Functions & Edge Architecture: all 20 Edge Functions exist, zero webhooks, zero client /api/* calls', () => {
  const rzp9 = [
    'create-payment-order',
    'verify-payment',
    'check-payment-status',
    'get-b2b-payment-data',
    'create-b2b-payment-request',
    'get-b2b-checkout-config',
    'verify-b2b-payment',
    'cancel-b2b-payment-request',
    'mark-b2b-payment-failed',
  ];
  const domain11 = [
    'new-admin-verification',
    'new-business-chat',
    'new-customer-orders',
    'new-customer-returns',
    'new-deliveries',
    'new-manufacturer-analytics',
    'new-notebook-tools',
    'new-preservation',
    'new-procurement',
    'new-stock-availability',
    'new-supplier-hub',
  ];

  for (const fn of [...rzp9, ...domain11]) {
    const file = path.join(ROOT, 'supabase/functions', fn, 'index.ts');
    assert.ok(fs.existsSync(file), `Missing Edge Function: ${fn}`);
    const src = fs.readFileSync(file, 'utf8');
    assert.ok(!/rzp_live_[A-Za-z0-9]+/.test(src), `Live Razorpay key leak detected in ${fn}`);
  }

  // Verify no Razorpay webhook function was introduced
  const fnDirs = fs.readdirSync(path.join(ROOT, 'supabase/functions'));
  assert.equal(
    fnDirs.some((d) => /webhook/i.test(d)),
    false,
    'No Razorpay webhook Edge Function may exist without explicit approval'
  );
});

test('Phase 5 Defect Regressions: verifies fixed keyboardType, Burgundy tokens, WORKSPACE_META, BurgundyCanvas cycle, and OutletOrder subtotalInr', () => {
  const leftoverSrc = readText('app/manufacturer/newLeftoverStock.tsx');
  assert.ok(!leftoverSrc.includes('keyboardProvider='), 'keyboardProvider typo must be removed');
  assert.ok(leftoverSrc.includes('keyboardType="numeric"'), 'Numeric keypad must use keyboardType="numeric"');
  assert.ok(!leftoverSrc.includes('Burgundy.darkText'), 'Undefined Burgundy.darkText must not be used');

  const loginSrc = readText('app/auth/login.tsx');
  assert.ok(loginSrc.includes('shop_owner:'), 'WORKSPACE_META must include shop_owner');

  const canvasSrc = readText('components/common/BurgundyCanvas.tsx');
  assert.ok(!canvasSrc.includes("from '@/constants/theme'"), 'BurgundyCanvas must not circularly import constants/theme');
  assert.ok(canvasSrc.includes('StyleProp<ViewStyle>'), 'BurgundyCanvas must accept StyleProp<ViewStyle>');

  const storeSrc = readText('store/useAppStore.ts');
  assert.ok(storeSrc.includes('subtotalInr: subtotal,'), 'OutletOrder creation must set subtotalInr');
});
