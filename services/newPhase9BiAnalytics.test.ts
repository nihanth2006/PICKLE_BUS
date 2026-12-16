import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { ALL_56_PICKLES } from '../data/mock/pickleList';
import {
  PICKLE_CATEGORIES,
  buildBiCsvReport,
  buildBiExcelReport,
  canRoleExportBiReport,
  computeBiDashboard,
  getAllowedBiSectionsForRole,
  resolveBiDateWindow,
  type BiExportReportType,
  type BiRawDataset,
} from './newBiAnalyticsEngine';

const ROOT = process.cwd();

const MANGO_PICKLE = ALL_56_PICKLES.find((p) => p.category === 'Mango') ?? ALL_56_PICKLES[0];
const GONGURA_PICKLE = ALL_56_PICKLES.find((p) => p.category === 'Gongura') ?? ALL_56_PICKLES[1];

function makeEmptyDataset(now = new Date('2026-12-16T12:00:00Z')): BiRawDataset {
  return {
    customers: [],
    suppliers: [],
    manufacturers: [],
    products: [],
    orders: [],
    orderItems: [],
    returns: [],
    complaints: [],
    wishlist: [],
    tasteFeedback: [],
    supplierListings: [],
    openRequests: [],
    openRequestResponses: [],
    b2bPaymentRequests: [],
    b2bPaymentHistory: [],
    notebookDigitizations: [],
    recipes: [],
    recipeVersions: [],
    batchRecipeSnapshots: [],
    preservationRecords: [],
    productionBatches: [],
    finishedLots: [],
    manufacturerDocuments: [],
    auditLogs: [],
    forecastRecords: [],
    now,
  };
}

function makeRichDataset(now = new Date('2026-12-16T12:00:00Z')): BiRawDataset {
  return {
    ...makeEmptyDataset(now),
    customers: [
      { id: 'c1', created_at: '2026-12-01T10:00:00Z' },
      { id: 'c2', created_at: '2026-12-10T10:00:00Z' },
      { id: 'c3', created_at: '2026-08-01T10:00:00Z' },
    ],
    suppliers: [
      { id: 's1', verification_status: 'verified', created_at: '2026-12-02T09:00:00Z' },
      { id: 's2', verification_status: 'pending', created_at: '2026-12-12T09:00:00Z' },
      { id: 's3', verification_status: 'rejected', created_at: '2026-12-05T09:00:00Z' },
    ],
    manufacturers: [
      {
        id: 'm1',
        status: 'Approved',
        submitted_at: '2026-12-01T00:00:00Z',
        reviewed_at: '2026-12-02T00:00:00Z',
      },
      {
        id: 'm2',
        status: 'Pending',
        submitted_at: '2026-12-14T00:00:00Z',
        reviewed_at: null,
      },
      {
        id: 'm3',
        status: 'Rejected',
        submitted_at: '2026-12-04T00:00:00Z',
        reviewed_at: '2026-12-04T12:00:00Z',
      },
    ],
    orders: [
      // Verified PAID + Delivered
      {
        id: 'o1',
        customer_id: 'c1',
        total: 1000,
        status: 'DELIVERED',
        payment_status: 'PAID',
        created_at: '2026-12-10T08:00:00Z',
      },
      // Verified PAID + Processing
      {
        id: 'o2',
        customer_id: 'c1',
        total: 500,
        status: 'PROCESSING',
        payment_status: 'SUCCESS',
        created_at: '2026-12-12T08:00:00Z',
      },
      // PENDING payment (MUST NEVER inflate Payments Received)
      {
        id: 'o3',
        customer_id: 'c2',
        total: 900,
        status: 'PENDING',
        payment_status: 'PENDING',
        created_at: '2026-12-13T08:00:00Z',
      },
      // FAILED payment (MUST NEVER inflate Payments Received)
      {
        id: 'o4',
        customer_id: 'c2',
        total: 700,
        status: 'FAILED',
        payment_status: 'FAILED',
        created_at: '2026-12-13T09:00:00Z',
      },
      // CANCELLED order (MUST NEVER inflate Payments Received)
      {
        id: 'o5',
        customer_id: 'c3',
        total: 600,
        status: 'CANCELLED',
        payment_status: 'PAID',
        created_at: '2026-12-14T08:00:00Z',
      },
      // Historical order outside 30d window for c1
      {
        id: 'o_old',
        customer_id: 'c1',
        total: 400,
        status: 'DELIVERED',
        payment_status: 'PAID',
        created_at: '2026-09-10T08:00:00Z',
      },
    ],
    orderItems: [
      {
        order_id: 'o1',
        product_id: MANGO_PICKLE.id,
        product_name: MANGO_PICKLE.name,
        quantity: 2,
        unit_price: 500,
        line_total: 1000,
      },
      {
        order_id: 'o2',
        product_id: GONGURA_PICKLE.id,
        product_name: GONGURA_PICKLE.name,
        quantity: 2,
        unit_price: 250,
        line_total: 500,
      },
      // Item belonging to FAILED order — excluded from verified product revenue
      {
        order_id: 'o4',
        product_id: MANGO_PICKLE.id,
        product_name: MANGO_PICKLE.name,
        quantity: 5,
        unit_price: 140,
        line_total: 700,
      },
    ],
    returns: [
      {
        id: 'r1',
        order_id: 'o1',
        customer_id: 'c1',
        status: 'REFUNDED',
        refund_amount: 200,
        created_at: '2026-12-15T10:00:00Z',
      },
    ],
    complaints: [
      { id: 'cmp1', customer_id: 'c2', created_at: '2026-12-14T11:00:00Z' },
    ],
    wishlist: [
      { id: 'w1', customer_id: 'c1', product_id: MANGO_PICKLE.id },
      { id: 'w2', customer_id: 'c2', product_id: GONGURA_PICKLE.id },
    ],
    tasteFeedback: [
      { id: 'tf1', product_id: MANGO_PICKLE.id, rating: 5 },
      { id: 'tf2', product_id: MANGO_PICKLE.id, rating: 4 },
    ],
    supplierListings: [
      { id: 'sl1', supplier_id: 's1', is_active: true, available_stock_kg: 120 },
      { id: 'sl2', supplier_id: 's1', is_active: true, available_stock_kg: 80 },
      { id: 'sl3', supplier_id: 's2', is_active: false, available_stock_kg: 50 },
    ],
    openRequests: [
      { id: 'or1', created_at: '2026-12-10T00:00:00Z' },
    ],
    openRequestResponses: [
      {
        id: 'orr1',
        request_id: 'or1',
        supplier_id: 's1',
        created_at: '2026-12-10T06:00:00Z',
      },
    ],
    b2bPaymentRequests: [
      {
        id: 'b2b1',
        supplier_id: 's1',
        amount_inr: 25000,
        status: 'PAID',
        created_at: '2026-12-11T10:00:00Z',
      },
      {
        id: 'b2b2',
        supplier_id: 's1',
        amount_inr: 10000,
        status: 'PENDING',
        created_at: '2026-12-12T10:00:00Z',
      },
      {
        id: 'b2b3',
        supplier_id: 's2',
        amount_inr: 5000,
        status: 'FAILED',
        created_at: '2026-12-13T10:00:00Z',
      },
    ],
    notebookDigitizations: [
      { id: 'nb1', status: 'COMPLETED', export_count: 2, created_at: '2026-12-10T10:00:00Z' },
      { id: 'nb2', status: 'COMPLETED', export_count: 1, created_at: '2026-12-11T10:00:00Z' },
      { id: 'nb3', status: 'FAILED', export_count: 0, created_at: '2026-12-12T10:00:00Z' },
    ],
    forecastRecords: [
      {
        productId: MANGO_PICKLE.id,
        forecastedKg: 100,
        actualKg: 90,
        recommendedProductionKg: 110,
        rawMaterialRequiredKg: 140,
        safetyStockKg: 20,
        safetyStockUsedKg: 10,
      },
    ],
    recipes: [
      {
        id: 'rec1',
        name: 'Avakaya',
        ingredients: [{ name: 'Raw Mango' }, { name: 'Guntur Chilli' }, { name: 'Sesame Oil' }],
      },
      {
        id: 'rec2',
        name: 'Gongura',
        ingredients: [{ name: 'Gongura Leaves' }, { name: 'Guntur Chilli' }],
      },
    ],
    recipeVersions: [{ id: 'rv1' }, { id: 'rv2' }, { id: 'rv3' }],
    batchRecipeSnapshots: [
      { id: 'snap1', status: 'VERIFIED' },
      { id: 'snap2', status: 'PENDING' },
    ],
    preservationRecords: [
      {
        id: 'pr1',
        status: 'CURING',
        expected_completion_date: '2026-12-18T00:00:00Z',
      },
      {
        id: 'pr2',
        status: 'MATURING',
        expected_completion_date: '2026-12-12T00:00:00Z',
      },
      {
        id: 'pr3',
        status: 'RELEASED',
        fifo_compliant: true,
      },
      {
        id: 'pr4',
        status: 'RELEASED',
        fifo_compliant: false,
      },
    ],
    productionBatches: [
      { id: 'pb1', cost_per_jar_inr: 140 },
      { id: 'pb2', cost_per_jar_inr: 160 },
    ],
    finishedLots: [
      { id: 'fl1', product_id: MANGO_PICKLE.id, remaining_jars: 45 },
    ],
    manufacturerDocuments: [
      { id: 'doc1', verification_status: 'verified' },
      { id: 'doc2', verification_status: 'pending' },
      { id: 'doc3', verification_status: 'rejected' },
    ],
    auditLogs: [
      {
        id: 'aud1',
        action: 'APPROVE_MANUFACTURER',
        target_type: 'manufacturer_profile',
        created_at: '2026-12-02T00:00:00Z',
      },
    ],
  };
}

test('Phase 9 BI: strictly excludes PENDING, FAILED, and CANCELLED orders from Payments Received and Net Revenue', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const win = resolveBiDateWindow('30d', null, null, now);
  const bi = computeBiDashboard(makeRichDataset(now), win, 'super_admin');

  assert.equal(bi.sales.ordersCreated, 5);
  assert.equal(bi.sales.ordersCompleted, 1);
  assert.equal(bi.sales.ordersCancelled, 1);
  assert.equal(bi.sales.ordersReturned, 1);

  assert.equal(bi.sales.paymentsReceivedInr, 1500);
  assert.equal(bi.sales.refundsInr, 200);
  assert.equal(bi.sales.netRevenueInr, 1300);
  assert.equal(bi.sales.averageOrderValueInr, 750);
  assert.equal(bi.sales.orderCompletionRatePct, 20);
  assert.equal(bi.sales.cancellationRatePct, 20);
  assert.equal(bi.sales.returnRatePct, 20);
});

test('Phase 9 BI: computes Customer, 56-Product (8 Categories), Supplier, Manufacturer, Payment & Verification analytics', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const win = resolveBiDateWindow('30d', null, null, now);
  const bi = computeBiDashboard(makeRichDataset(now), win, 'super_admin');

  // Customer analytics + transparent non-fabricated telemetry flags
  assert.equal(bi.customers.registrationsInPeriod, 2);
  assert.equal(bi.customers.productViewsTracked, false);
  assert.equal(bi.customers.cartConversionTracked, false);
  assert.equal(bi.customers.wishlistItemsCount, 2);
  assert.equal(bi.customers.complaintsCount, 1);
  assert.equal(bi.customers.returnsCount, 1);

  // Product catalog: all 56 pickles and all 8 categories represented
  assert.equal(bi.products.totalCatalogProducts, 56);
  assert.deepEqual(
    bi.products.categoryBreakdown.map((c) => c.category),
    [...PICKLE_CATEGORIES]
  );
  assert.equal(bi.products.categoryBreakdown.length, 8);
  const mangoRow = bi.products.productMetrics.find((p) => p.productId === MANGO_PICKLE.id);
  assert.ok(mangoRow);
  assert.equal(mangoRow.unitsSold, 2);
  assert.equal(mangoRow.revenueInr, 1000);
  assert.equal(mangoRow.finishedStockJars, 45);
  assert.equal(mangoRow.averageRating, 4.5);

  // Supplier analytics
  assert.equal(bi.suppliers.totalSuppliers, 3);
  assert.equal(bi.suppliers.verifiedSuppliers, 1);
  assert.equal(bi.suppliers.pendingSuppliers, 1);
  assert.equal(bi.suppliers.activeListingsCount, 2);
  assert.equal(bi.suppliers.totalAvailableIngredientKg, 200);
  assert.equal(bi.suppliers.openRequestResponsesCount, 1);
  assert.equal(bi.suppliers.averageResponseHours, 6);
  assert.equal(bi.suppliers.completedB2bTransactions, 1);
  assert.equal(bi.suppliers.b2bPaidVolumeInr, 25000);

  // Manufacturer analytics (5 approved modules only)
  assert.equal(bi.manufacturers.notebookDigitization.processedCount, 3);
  assert.equal(bi.manufacturers.notebookDigitization.successCount, 2);
  assert.equal(bi.manufacturers.notebookDigitization.failedCount, 1);
  assert.equal(bi.manufacturers.notebookDigitization.extractionSuccessRatePct, 66.67);
  assert.equal(bi.manufacturers.notebookDigitization.exportCount, 3);

  assert.equal(bi.manufacturers.forecastingAndMrp.recordsAvailable, true);
  assert.equal(bi.manufacturers.forecastingAndMrp.forecastedDemandKg, 100);
  assert.equal(bi.manufacturers.forecastingAndMrp.actualDemandKg, 90);
  assert.equal(bi.manufacturers.forecastingAndMrp.safetyStockUtilizationPct, 50);

  assert.equal(bi.manufacturers.recipeManagement.totalRecipes, 2);
  assert.equal(bi.manufacturers.recipeManagement.totalRecipeVersions, 3);
  assert.equal(bi.manufacturers.recipeManagement.verifiedRecipesCount, 1);
  assert.equal(bi.manufacturers.recipeManagement.pendingVerificationCount, 1);
  assert.deepEqual(bi.manufacturers.recipeManagement.topIngredientUsage[0], {
    ingredient: 'Guntur Chilli',
    recipeCount: 2,
  });

  assert.equal(bi.manufacturers.preservationAndMaturation.activeBatches, 2);
  assert.equal(bi.manufacturers.preservationAndMaturation.nearingCompletionBatches, 1);
  assert.equal(bi.manufacturers.preservationAndMaturation.overdueBatches, 1);
  assert.equal(bi.manufacturers.preservationAndMaturation.releasedBatches, 2);
  assert.equal(bi.manufacturers.preservationAndMaturation.fifoCompliancePct, 50);

  assert.equal(bi.manufacturers.costSimulator.costCalculationsCount, 2);
  assert.equal(bi.manufacturers.costSimulator.averageCostPerJarInr, 150);
  assert.equal(bi.manufacturers.costSimulator.margin30AvgPriceInr, 214.29);
  assert.equal(bi.manufacturers.costSimulator.margin40AvgPriceInr, 250);

  // Separated Razorpay payment streams
  assert.equal(bi.payments.customerPayments.successfulAmountInr, 1500);
  assert.equal(bi.payments.customerPayments.pendingAmountInr, 900);
  assert.equal(bi.payments.customerPayments.failedAmountInr, 700);
  assert.equal(bi.payments.b2bPayments.successfulAmountInr, 25000);
  assert.equal(bi.payments.b2bPayments.pendingAmountInr, 10000);
  assert.equal(bi.payments.b2bPayments.failedAmountInr, 5000);

  // Verification analytics
  assert.equal(bi.verification.pendingManufacturerVerifications, 1);
  assert.equal(bi.verification.pendingSupplierVerifications, 1);
  assert.equal(bi.verification.approvedApplications, 2);
  assert.equal(bi.verification.rejectedApplications, 2);
  assert.equal(bi.verification.averageProcessingHours, 18);
  assert.deepEqual(bi.verification.documentReviewStatus, {
    verified: 1,
    pending: 1,
    rejected: 1,
    total: 3,
  });
  assert.equal(bi.verification.adminActivityCount, 1);
});

test('Phase 9 BI: enforces date filtering accurately for 7d, YYYY-MM-DD custom, and ISO custom ranges', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const win7d = resolveBiDateWindow('7d', null, null, now);
  const bi7d = computeBiDashboard(makeRichDataset(now), win7d, 'super_admin');
  assert.equal(bi7d.sales.ordersCreated, 5);

  const winCustomIso = resolveBiDateWindow(
    'custom',
    '2026-12-11T00:00:00Z',
    '2026-12-12T23:59:59Z',
    now
  );
  const biCustomIso = computeBiDashboard(makeRichDataset(now), winCustomIso, 'super_admin');
  assert.equal(biCustomIso.sales.ordersCreated, 1);
  assert.equal(biCustomIso.sales.paymentsReceivedInr, 500);

  const winCustomDate = resolveBiDateWindow('custom', '2026-12-10', '2026-12-10', now);
  const biCustomDate = computeBiDashboard(makeRichDataset(now), winCustomDate, 'super_admin');
  assert.equal(biCustomDate.sales.ordersCreated, 1);
  assert.equal(biCustomDate.sales.paymentsReceivedInr, 1000);
});

test('Phase 9 BI: handles empty datasets safely without NaN or Infinity', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const win = resolveBiDateWindow('30d', null, null, now);
  const bi = computeBiDashboard(makeEmptyDataset(now), win, 'super_admin');

  assert.equal(bi.sales.ordersCreated, 0);
  assert.equal(bi.sales.paymentsReceivedInr, 0);
  assert.equal(bi.sales.netRevenueInr, 0);
  assert.equal(bi.sales.averageOrderValueInr, 0);
  assert.equal(bi.sales.orderCompletionRatePct, 0);
  assert.equal(Number.isNaN(bi.sales.netRevenueInr), false);
  assert.equal(bi.products.totalCatalogProducts, 56);
  assert.equal(bi.suppliers.averageResponseHours, null);
  assert.equal(bi.verification.averageProcessingHours, null);
});

test('Phase 9 BI: processes 1,200-order large dataset accurately and rapidly', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const ds = makeEmptyDataset(now);
  const orders = [];
  for (let i = 0; i < 1200; i++) {
    const paid = i % 3 !== 0;
    orders.push({
      id: `ord-${i}`,
      customer_id: `cust-${i % 150}`,
      total: 350,
      status: paid ? 'DELIVERED' : 'PENDING',
      payment_status: paid ? 'PAID' : 'PENDING',
      created_at: new Date(now.getTime() - (i % 25) * 86_400_000).toISOString(),
    });
  }
  ds.orders = orders;

  const start = performance.now();
  const bi = computeBiDashboard(ds, resolveBiDateWindow('30d', null, null, now), 'super_admin');
  const elapsedMs = performance.now() - start;

  assert.equal(bi.sales.ordersCreated, 1200);
  assert.equal(bi.sales.ordersCompleted, 800);
  assert.equal(bi.sales.paymentsReceivedInr, 800 * 350);
  assert.ok(elapsedMs < 400, `Expected <400ms, got ${elapsedMs}ms`);
});

test('Phase 9 BI Security: enforces strict role-scoped sections and report export authorization', () => {
  assert.deepEqual(getAllowedBiSectionsForRole('super_admin'), [
    'overview',
    'sales',
    'customers',
    'products',
    'suppliers',
    'manufacturers',
    'payments',
    'verification',
  ]);
  assert.deepEqual(getAllowedBiSectionsForRole('verification_admin'), ['verification']);
  assert.deepEqual(getAllowedBiSectionsForRole('manufacturer'), ['manufacturers', 'products']);
  assert.deepEqual(getAllowedBiSectionsForRole('supplier'), ['suppliers', 'payments']);
  assert.deepEqual(getAllowedBiSectionsForRole('customer'), ['customers']);

  const allReports: BiExportReportType[] = [
    'daily_sales',
    'monthly_sales',
    'product_performance',
    'supplier_performance',
    'manufacturer_operations',
    'payment_reconciliation',
    'verification_audit',
  ];
  for (const r of allReports) {
    assert.equal(canRoleExportBiReport('super_admin', r), true);
    assert.equal(canRoleExportBiReport('customer', r), false);
  }

  assert.equal(canRoleExportBiReport('verification_admin', 'verification_audit'), true);
  assert.equal(canRoleExportBiReport('verification_admin', 'daily_sales'), false);
  assert.equal(canRoleExportBiReport('verification_admin', 'payment_reconciliation'), false);

  assert.equal(canRoleExportBiReport('manufacturer', 'manufacturer_operations'), true);
  assert.equal(canRoleExportBiReport('manufacturer', 'product_performance'), true);
  assert.equal(canRoleExportBiReport('manufacturer', 'verification_audit'), false);

  assert.equal(canRoleExportBiReport('supplier', 'supplier_performance'), true);
  assert.equal(canRoleExportBiReport('supplier', 'daily_sales'), false);
});

test('Phase 9 BI Exports: builds valid CSV & Excel (.xlsx) for all 7 reports and neutralizes formula injection', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const ds = makeRichDataset(now);
  ds.products = [
    {
      id: 'inj-1',
      name: '=HYPERLINK("http://evil.example","Avakaya")',
      category: 'Mango',
      is_available: true,
    },
  ];
  const bi = computeBiDashboard(ds, resolveBiDateWindow('30d', null, null, now), 'super_admin');

  const reports: BiExportReportType[] = [
    'daily_sales',
    'monthly_sales',
    'product_performance',
    'supplier_performance',
    'manufacturer_operations',
    'payment_reconciliation',
    'verification_audit',
  ];

  for (const rep of reports) {
    const csvRes = buildBiCsvReport(bi, rep, 'super_admin');
    assert.equal(csvRes.ok, true);
    if (csvRes.ok) {
      assert.ok(csvRes.filename.includes(rep));
      assert.ok(csvRes.csv.length > 20);
    }

    const xlsxRes = buildBiExcelReport(bi, rep, 'super_admin');
    assert.equal(xlsxRes.ok, true);
    if (xlsxRes.ok) {
      assert.ok(xlsxRes.filename.endsWith('.xlsx'));
      const wb = XLSX.read(xlsxRes.buffer, { type: 'array' });
      assert.equal(wb.SheetNames.length, 1);
    }
  }

  const prodCsv = buildBiCsvReport(bi, 'product_performance', 'super_admin');
  assert.equal(prodCsv.ok, true);
  if (prodCsv.ok) {
    assert.ok(prodCsv.csv.includes("'=HYPERLINK"));
    assert.equal(prodCsv.csv.includes(',=HYPERLINK'), false);
  }

  const blocked = buildBiCsvReport(bi, 'payment_reconciliation', 'verification_admin');
  assert.equal(blocked.ok, false);
});

test('Phase 9 BI SQL & Edge Function: migration is non-destructive/PII-free and Edge Function is role-scoped & registered', () => {
  const sqlPath = path.join(ROOT, 'supabase/new_phase9_bi_analytics.sql');
  assert.equal(fs.existsSync(sqlPath), true);
  const rawSql = fs.readFileSync(sqlPath, 'utf8');
  // Strip single-line SQL comments before verifying executable SQL statements
  const executableSql = rawSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  assert.equal(/\bDROP\s+TABLE\b/i.test(executableSql), false);
  assert.equal(/\bTRUNCATE\b/i.test(executableSql), false);
  assert.equal(/\bDELETE\s+FROM\b/i.test(executableSql), false);
  assert.ok(executableSql.includes('security_invoker = true'));
  assert.ok(executableSql.includes('SET search_path = public, pg_temp'));
  assert.ok(executableSql.includes('public.is_super_admin()'));
  assert.ok(executableSql.includes('public.is_admin()'));
  assert.equal(
    /\b(account_number|ifsc_code|aadhaar_number|pan_number|razorpay_signature)\b/i.test(executableSql),
    false
  );

  const fnPath = path.join(ROOT, 'supabase/functions/new-bi-analytics/index.ts');
  assert.equal(fs.existsSync(fnPath), true);
  const fnSrc = fs.readFileSync(fnPath, 'utf8');
  assert.ok(fnSrc.includes('authenticateRequestUser'));
  assert.ok(fnSrc.includes('effectiveRole === "verification_admin"'));
  assert.ok(fnSrc.includes('effectiveRole === "manufacturer"'));
  assert.ok(fnSrc.includes('effectiveRole === "supplier"'));
  assert.ok(fnSrc.includes('effectiveRole === "customer"'));
  assert.equal(
    /\b(account_number|ifsc_code|aadhaar_number|pan_number|razorpay_secret)\b/i.test(fnSrc),
    false
  );

  const configToml = fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');
  assert.ok(configToml.includes('[functions.new-bi-analytics]'));

  const deploySh = fs.readFileSync(path.join(ROOT, 'scripts/deploy-supabase-edge-functions.sh'), 'utf8');
  assert.ok(deploySh.includes('new-bi-analytics'));

  const deployYml = fs.readFileSync(
    path.join(ROOT, '.github/workflows/deploy-supabase-edge-functions.yml'),
    'utf8'
  );
  assert.ok(deployYml.includes('new-bi-analytics'));

  const healthSh = fs.readFileSync(path.join(ROOT, 'scripts/new-health-check.sh'), 'utf8');
  assert.ok(healthSh.includes('new-bi-analytics'));
  assert.ok(healthSh.includes('Domain ${DOMAIN_PASS}/12'));

  assert.equal(fs.existsSync(path.join(ROOT, 'app/manufacturer/newBiDashboard.tsx')), true);
  assert.ok(
    fs.readFileSync(path.join(ROOT, 'app/manufacturer/_layout.tsx'), 'utf8').includes('name="newBiDashboard"')
  );
  assert.ok(
    fs.readFileSync(path.join(ROOT, 'app/manufacturer/admin-approvals.tsx'), 'utf8').includes('/manufacturer/newBiDashboard')
  );
});
