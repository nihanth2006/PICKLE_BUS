import * as XLSX from 'xlsx';
import { ALL_56_PICKLES } from '../data/mock/pickleList';
import { sanitizeSpreadsheetCell, sanitizeSpreadsheetRows } from './notebookExcelService';

export type BiDatePreset = '7d' | '30d' | '90d' | '1y' | 'all' | 'custom';

export type BiAccessRole =
  | 'super_admin'
  | 'verification_admin'
  | 'manufacturer'
  | 'supplier'
  | 'customer';

export type BiSectionKey =
  | 'overview'
  | 'sales'
  | 'customers'
  | 'products'
  | 'suppliers'
  | 'manufacturers'
  | 'payments'
  | 'verification';

export type BiExportReportType =
  | 'daily_sales'
  | 'monthly_sales'
  | 'product_performance'
  | 'supplier_performance'
  | 'manufacturer_operations'
  | 'payment_reconciliation'
  | 'verification_audit';

export const PICKLE_CATEGORIES = [
  'Fruit',
  'Mango',
  'Vegetable',
  'Non-Veg',
  'Chilli',
  'Lemon',
  'Gongura',
  'Special',
] as const;

export type PickleCategoryName = (typeof PICKLE_CATEGORIES)[number];

export interface BiDateWindow {
  preset: BiDatePreset;
  fromIso: string | null;
  toIso: string | null;
  label: string;
}

export interface BiRawDataset {
  customers: any[];
  suppliers: any[];
  manufacturers: any[];
  products: any[];
  orders: any[];
  orderItems: any[];
  returns: any[];
  complaints: any[];
  wishlist: any[];
  tasteFeedback: any[];
  supplierListings: any[];
  openRequests: any[];
  openRequestResponses: any[];
  b2bPaymentRequests: any[];
  b2bPaymentHistory: any[];
  notebookDigitizations: any[];
  recipes: any[];
  recipeVersions: any[];
  batchRecipeSnapshots: any[];
  preservationRecords: any[];
  productionBatches: any[];
  finishedLots: any[];
  manufacturerDocuments: any[];
  auditLogs: any[];
  forecastRecords?: Array<{
    productId?: string;
    forecastedKg: number;
    actualKg: number;
    recommendedProductionKg?: number;
    rawMaterialRequiredKg?: number;
    safetyStockKg?: number;
    safetyStockUsedKg?: number;
  }>;
  now?: Date;
}

export interface BiTrendPoint {
  bucket: string;
  ordersCreated: number;
  ordersCompleted: number;
  paymentsReceivedInr: number;
  refundsInr: number;
  netRevenueInr: number;
}

export interface BiProductMetric {
  productId: string;
  name: string;
  category: string;
  unitsSold: number;
  orderCount: number;
  revenueInr: number;
  averageSellingPriceInr: number;
  isAvailable: boolean;
  finishedStockJars: number;
  feedbackCount: number;
  averageRating: number | null;
}

export interface BiCategoryMetric {
  category: PickleCategoryName;
  productCount: number;
  unitsSold: number;
  revenueInr: number;
  revenueSharePct: number;
}

export interface BiPaymentBucketSummary {
  successfulCount: number;
  successfulAmountInr: number;
  pendingCount: number;
  pendingAmountInr: number;
  failedCount: number;
  failedAmountInr: number;
  cancelledCount: number;
  cancelledAmountInr: number;
  refundedCount: number;
  refundedAmountInr: number;
}

export interface BiDashboardData {
  generatedAt: string;
  dateWindow: BiDateWindow;
  allowedSections: BiSectionKey[];
  dataLimitations: string[];
  overview: {
    totalRegisteredCustomers: number;
    activeCustomers: number;
    totalSuppliers: number;
    verifiedSuppliers: number;
    totalManufacturers: number;
    verifiedManufacturers: number;
    totalProducts: number;
    totalOrders: number;
    totalCompletedPayments: number;
  };
  sales: {
    ordersCreated: number;
    ordersCompleted: number;
    ordersCancelled: number;
    ordersReturned: number;
    paymentsReceivedInr: number;
    refundsInr: number;
    netRevenueInr: number;
    averageOrderValueInr: number;
    orderCompletionRatePct: number;
    cancellationRatePct: number;
    returnRatePct: number;
    dailyTrends: BiTrendPoint[];
    weeklyTrends: BiTrendPoint[];
    monthlyTrends: BiTrendPoint[];
  };
  customers: {
    registrationsInPeriod: number;
    activeCustomers: number;
    repeatCustomers: number;
    newCustomersWithOrders: number;
    returningCustomersWithOrders: number;
    productViewsTracked: false;
    cartConversionTracked: false;
    wishlistItemsCount: number;
    averagePurchaseFrequency: number;
    complaintsCount: number;
    returnsCount: number;
  };
  products: {
    totalCatalogProducts: number;
    availableProductsCount: number;
    unavailableProductsCount: number;
    categoryBreakdown: BiCategoryMetric[];
    productMetrics: BiProductMetric[];
    mostOrdered: BiProductMetric[];
    leastOrdered: BiProductMetric[];
  };
  suppliers: {
    totalSuppliers: number;
    verifiedSuppliers: number;
    pendingSuppliers: number;
    activeListingsCount: number;
    totalAvailableIngredientKg: number;
    openRequestResponsesCount: number;
    averageResponseHours: number | null;
    completedB2bTransactions: number;
    b2bPaymentSuccessRatePct: number;
    b2bPaidVolumeInr: number;
  };
  manufacturers: {
    notebookDigitization: {
      processedCount: number;
      successCount: number;
      failedCount: number;
      extractionSuccessRatePct: number;
      exportCount: number;
    };
    forecastingAndMrp: {
      recordsAvailable: boolean;
      forecastedDemandKg: number;
      actualDemandKg: number;
      forecastErrorPct: number | null;
      productionRecommendedKg: number;
      rawMaterialRequiredKg: number;
      safetyStockUtilizationPct: number | null;
    };
    recipeManagement: {
      totalRecipes: number;
      totalRecipeVersions: number;
      pendingVerificationCount: number;
      verifiedRecipesCount: number;
      topIngredientUsage: Array<{ ingredient: string; recipeCount: number }>;
    };
    preservationAndMaturation: {
      activeBatches: number;
      nearingCompletionBatches: number;
      overdueBatches: number;
      releasedBatches: number;
      fifoCompliancePct: number | null;
    };
    costSimulator: {
      costCalculationsCount: number;
      averageCostPerJarInr: number | null;
      margin30AvgPriceInr: number | null;
      margin40AvgPriceInr: number | null;
      costTrendAvailable: boolean;
    };
  };
  payments: {
    customerPayments: BiPaymentBucketSummary;
    b2bPayments: BiPaymentBucketSummary;
    dailyTrends: Array<{
      bucket: string;
      customerVerifiedInr: number;
      b2bVerifiedInr: number;
      totalVerifiedInr: number;
    }>;
    monthlyTrends: Array<{
      bucket: string;
      customerVerifiedInr: number;
      b2bVerifiedInr: number;
      totalVerifiedInr: number;
    }>;
  };
  verification: {
    pendingManufacturerVerifications: number;
    pendingSupplierVerifications: number;
    approvedApplications: number;
    rejectedApplications: number;
    averageProcessingHours: number | null;
    documentReviewStatus: {
      verified: number;
      pending: number;
      rejected: number;
      total: number;
    };
    adminActivityCount: number;
    recentAdminActions: Array<{
      id: string;
      action: string;
      targetType: string;
      createdAt: string;
    }>;
  };
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function getAllowedBiSectionsForRole(role: BiAccessRole): BiSectionKey[] {
  switch (role) {
    case 'super_admin':
      return [
        'overview',
        'sales',
        'customers',
        'products',
        'suppliers',
        'manufacturers',
        'payments',
        'verification',
      ];
    case 'verification_admin':
      return ['verification'];
    case 'manufacturer':
      return ['manufacturers', 'products'];
    case 'supplier':
      return ['suppliers', 'payments'];
    case 'customer':
      return ['customers'];
    default:
      return [];
  }
}

export function canRoleExportBiReport(role: BiAccessRole, reportType: BiExportReportType): boolean {
  if (role === 'super_admin') return true;
  if (role === 'verification_admin') return reportType === 'verification_audit';
  if (role === 'manufacturer') {
    return reportType === 'manufacturer_operations' || reportType === 'product_performance';
  }
  if (role === 'supplier') return reportType === 'supplier_performance';
  return false;
}

export function resolveBiDateWindow(
  preset: BiDatePreset,
  customFrom?: string | null,
  customTo?: string | null,
  now: Date = new Date()
): BiDateWindow {
  const end = new Date(now);
  end.setUTCHours(23, 59, 59, 999);

  if (preset === 'all') {
    return { preset: 'all', fromIso: null, toIso: null, label: 'All Time' };
  }

  if (preset === 'custom') {
    const parseBound = (raw: string | null | undefined, endOfDay: boolean): string | null => {
      if (!raw || typeof raw !== 'string') return null;
      const trimmed = raw.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return endOfDay ? `${trimmed}T23:59:59.999Z` : `${trimmed}T00:00:00.000Z`;
      }
      const parsed = new Date(trimmed);
      return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
    };
    const fromIso = parseBound(customFrom, false);
    const toIso = parseBound(customTo, true);
    return {
      preset: 'custom',
      fromIso,
      toIso,
      label: `${customFrom || 'Start'} to ${customTo || 'Today'}`,
    };
  }

  const daysMap: Record<'7d' | '30d' | '90d' | '1y', number> = {
    '7d': 7,
    '30d': 30,
    '90d': 90,
    '1y': 365,
  };
  const labelMap: Record<'7d' | '30d' | '90d' | '1y', string> = {
    '7d': 'Last 7 Days',
    '30d': 'Last 30 Days',
    '90d': 'Last 90 Days',
    '1y': 'Last 12 Months',
  };

  const start = new Date(now.getTime() - daysMap[preset] * 86_400_000);
  start.setUTCHours(0, 0, 0, 0);
  return {
    preset,
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
    label: labelMap[preset],
  };
}

function parseIsoDate(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function inDateWindow(rawDate: unknown, window: BiDateWindow): boolean {
  if (!window.fromIso && !window.toIso) return true;
  const d = parseIsoDate(rawDate);
  if (!d) return false;
  const t = d.getTime();
  if (window.fromIso && t < new Date(window.fromIso).getTime()) return false;
  if (window.toIso && t > new Date(window.toIso).getTime()) return false;
  return true;
}

function toDayBucket(rawDate: unknown): string {
  const d = parseIsoDate(rawDate);
  if (!d) return 'Unknown';
  return d.toISOString().slice(0, 10);
}

function toMonthBucket(rawDate: unknown): string {
  const d = parseIsoDate(rawDate);
  if (!d) return 'Unknown';
  return d.toISOString().slice(0, 7);
}

function toWeekBucket(rawDate: unknown): string {
  const d = parseIsoDate(rawDate);
  if (!d) return 'Unknown';
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() - day + 1);
  return `W-${copy.toISOString().slice(0, 10)}`;
}

function isOrderPaymentVerified(order: any): boolean {
  const status = String(order?.payment_status ?? order?.paymentStatus ?? '').trim().toUpperCase();
  return status === 'PAID' || status === 'SUCCESS' || status === 'CAPTURED';
}

function isOrderCompleted(order: any): boolean {
  const status = String(order?.status ?? '').trim().toUpperCase();
  return status === 'DELIVERED' || status === 'COMPLETED';
}

function isOrderCancelled(order: any): boolean {
  const status = String(order?.status ?? '').trim().toUpperCase();
  return status === 'CANCELLED' || status === 'CANCELED';
}

function isOrderPaymentPending(order: any): boolean {
  const status = String(order?.payment_status ?? order?.paymentStatus ?? '').trim().toUpperCase();
  return status === 'PENDING' || status === 'CREATED' || status === 'INITIATED' || status === '';
}

function isOrderPaymentFailed(order: any): boolean {
  const status = String(order?.payment_status ?? order?.paymentStatus ?? '').trim().toUpperCase();
  return status === 'FAILED' || status === 'ERROR';
}

function getOrderAmount(order: any): number {
  const val = Number(order?.total ?? order?.total_amount ?? order?.amount_inr ?? 0);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function getOrderUserId(order: any): string {
  return String(order?.user_id ?? order?.customer_id ?? '').trim();
}

function isReturnRefunded(ret: any): boolean {
  const st = String(ret?.status ?? ret?.refund_status ?? '').trim().toUpperCase();
  return st === 'REFUNDED' || st === 'APPROVED' || st === 'COMPLETED';
}

function normalizeCategory(raw: unknown): PickleCategoryName {
  const val = String(raw ?? '').trim().toLowerCase();
  for (const cat of PICKLE_CATEGORIES) {
    if (cat.toLowerCase() === val) return cat;
  }
  if (val.includes('mango')) return 'Mango';
  if (val.includes('non') || val.includes('chicken') || val.includes('mutton') || val.includes('prawn') || val.includes('fish')) return 'Non-Veg';
  if (val.includes('chilli') || val.includes('chili')) return 'Chilli';
  if (val.includes('lemon')) return 'Lemon';
  if (val.includes('gongura')) return 'Gongura';
  if (val.includes('fruit')) return 'Fruit';
  if (val.includes('veg')) return 'Vegetable';
  return 'Special';
}

function classifyPaymentBucket(rows: any[], amountExtractor: (r: any) => number, statusExtractor: (r: any) => string): BiPaymentBucketSummary {
  const bucket: BiPaymentBucketSummary = {
    successfulCount: 0,
    successfulAmountInr: 0,
    pendingCount: 0,
    pendingAmountInr: 0,
    failedCount: 0,
    failedAmountInr: 0,
    cancelledCount: 0,
    cancelledAmountInr: 0,
    refundedCount: 0,
    refundedAmountInr: 0,
  };

  for (const row of rows) {
    const st = statusExtractor(row).trim().toUpperCase();
    const amt = amountExtractor(row);
    if (st === 'PAID' || st === 'SUCCESS' || st === 'CAPTURED' || st === 'COMPLETED') {
      bucket.successfulCount += 1;
      bucket.successfulAmountInr = round2(bucket.successfulAmountInr + amt);
    } else if (st === 'FAILED' || st === 'ERROR') {
      bucket.failedCount += 1;
      bucket.failedAmountInr = round2(bucket.failedAmountInr + amt);
    } else if (st === 'CANCELLED' || st === 'CANCELED') {
      bucket.cancelledCount += 1;
      bucket.cancelledAmountInr = round2(bucket.cancelledAmountInr + amt);
    } else if (st === 'REFUNDED') {
      bucket.refundedCount += 1;
      bucket.refundedAmountInr = round2(bucket.refundedAmountInr + amt);
    } else {
      bucket.pendingCount += 1;
      bucket.pendingAmountInr = round2(bucket.pendingAmountInr + amt);
    }
  }
  return bucket;
}

export function computeBiDashboard(
  dataset: BiRawDataset,
  dateWindow: BiDateWindow,
  role: BiAccessRole = 'super_admin'
): BiDashboardData {
  const now = dataset.now ?? new Date();
  const allowedSections = getAllowedBiSectionsForRole(role);

  const dataLimitations: string[] = [
    'Product view events and cart abandonment events are not persisted in the current database schema; Customer Analytics reports recorded wishlist, orders, complaints, and returns only.',
  ];

  // Filter time-bounded operational datasets
  const ordersInWindow = (dataset.orders ?? []).filter((o) =>
    inDateWindow(o.created_at ?? o.createdAt, dateWindow)
  );
  const returnsInWindow = (dataset.returns ?? []).filter((r) =>
    inDateWindow(r.created_at ?? r.createdAt, dateWindow)
  );
  const complaintsInWindow = (dataset.complaints ?? []).filter((c) =>
    inDateWindow(c.created_at ?? c.createdAt, dateWindow)
  );
  const customersInWindow = (dataset.customers ?? []).filter((c) =>
    inDateWindow(c.created_at ?? c.createdAt, dateWindow)
  );
  const b2bReqInWindow = (dataset.b2bPaymentRequests ?? []).filter((p) =>
    inDateWindow(p.created_at ?? p.createdAt, dateWindow)
  );
  const notebooksInWindow = (dataset.notebookDigitizations ?? []).filter((n) =>
    inDateWindow(n.created_at ?? n.createdAt, dateWindow)
  );
  const auditLogsInWindow = (dataset.auditLogs ?? []).filter((a) =>
    inDateWindow(a.created_at ?? a.createdAt, dateWindow)
  );

  // Order lookup for refund/item linkage
  const orderById = new Map<string, any>();
  for (const o of ordersInWindow) {
    if (o?.id) orderById.set(String(o.id), o);
  }

  // Verified paid orders (strictly excluding pending/failed/cancelled)
  const verifiedPaidOrders = ordersInWindow.filter(
    (o) => isOrderPaymentVerified(o) && !isOrderCancelled(o)
  );
  const completedOrders = ordersInWindow.filter(isOrderCompleted);
  const cancelledOrders = ordersInWindow.filter(isOrderCancelled);

  const paymentsReceivedInr = round2(
    verifiedPaidOrders.reduce((acc, o) => acc + getOrderAmount(o), 0)
  );

  let refundsInr = 0;
  let refundedReturnCount = 0;
  for (const ret of returnsInWindow) {
    if (isReturnRefunded(ret)) {
      refundedReturnCount += 1;
      const explicitRefund = Number(ret.refund_amount ?? ret.refundAmount ?? 0);
      const linkedOrder = orderById.get(String(ret.order_id ?? ret.orderId ?? ''));
      const fallbackAmt = linkedOrder && isOrderPaymentVerified(linkedOrder) ? getOrderAmount(linkedOrder) : 0;
      refundsInr = round2(refundsInr + (explicitRefund > 0 ? explicitRefund : fallbackAmt));
    }
  }
  const netRevenueInr = round2(Math.max(0, paymentsReceivedInr - refundsInr));

  const ordersCreated = ordersInWindow.length;
  const averageOrderValueInr =
    verifiedPaidOrders.length > 0 ? round2(paymentsReceivedInr / verifiedPaidOrders.length) : 0;
  const orderCompletionRatePct =
    ordersCreated > 0 ? round2((completedOrders.length / ordersCreated) * 100) : 0;
  const cancellationRatePct =
    ordersCreated > 0 ? round2((cancelledOrders.length / ordersCreated) * 100) : 0;
  const returnRatePct =
    ordersCreated > 0 ? round2((returnsInWindow.length / ordersCreated) * 100) : 0;

  // Daily / Weekly / Monthly Sales Trends
  const buildTrends = (bucketFn: (d: unknown) => string): BiTrendPoint[] => {
    const map = new Map<string, BiTrendPoint>();
    const ensure = (bucket: string): BiTrendPoint => {
      let row = map.get(bucket);
      if (!row) {
        row = {
          bucket,
          ordersCreated: 0,
          ordersCompleted: 0,
          paymentsReceivedInr: 0,
          refundsInr: 0,
          netRevenueInr: 0,
        };
        map.set(bucket, row);
      }
      return row;
    };

    for (const o of ordersInWindow) {
      const b = bucketFn(o.created_at ?? o.createdAt);
      const row = ensure(b);
      row.ordersCreated += 1;
      if (isOrderCompleted(o)) row.ordersCompleted += 1;
      if (isOrderPaymentVerified(o) && !isOrderCancelled(o)) {
        row.paymentsReceivedInr = round2(row.paymentsReceivedInr + getOrderAmount(o));
      }
    }

    for (const ret of returnsInWindow) {
      if (!isReturnRefunded(ret)) continue;
      const b = bucketFn(ret.created_at ?? ret.createdAt);
      const row = ensure(b);
      const explicitRefund = Number(ret.refund_amount ?? ret.refundAmount ?? 0);
      const linkedOrder = orderById.get(String(ret.order_id ?? ret.orderId ?? ''));
      const amt = explicitRefund > 0 ? explicitRefund : linkedOrder ? getOrderAmount(linkedOrder) : 0;
      row.refundsInr = round2(row.refundsInr + amt);
    }

    return Array.from(map.values())
      .map((r) => ({
        ...r,
        netRevenueInr: round2(Math.max(0, r.paymentsReceivedInr - r.refundsInr)),
      }))
      .sort((a, b) => a.bucket.localeCompare(b.bucket));
  };

  // Customer Analytics (lifetime order counts to determine repeat vs new customers accurately)
  const lifetimePaidCountByUser = new Map<string, number>();
  const windowOrderCountByUser = new Map<string, number>();
  for (const o of dataset.orders ?? []) {
    if (!isOrderPaymentVerified(o) || isOrderCancelled(o)) continue;
    const uid = getOrderUserId(o);
    if (!uid) continue;
    lifetimePaidCountByUser.set(uid, (lifetimePaidCountByUser.get(uid) ?? 0) + 1);
  }
  for (const o of verifiedPaidOrders) {
    const uid = getOrderUserId(o);
    if (!uid) continue;
    windowOrderCountByUser.set(uid, (windowOrderCountByUser.get(uid) ?? 0) + 1);
  }

  const activeCustomerIds = new Set<string>(
    ordersInWindow.map(getOrderUserId).filter(Boolean)
  );
  let repeatCustomers = 0;
  let newCustomersWithOrders = 0;
  let returningCustomersWithOrders = 0;
  for (const [uid, inWindowCount] of windowOrderCountByUser.entries()) {
    const lifetime = lifetimePaidCountByUser.get(uid) ?? inWindowCount;
    if (lifetime >= 2) {
      repeatCustomers += 1;
    }
    if (lifetime > inWindowCount) {
      returningCustomersWithOrders += 1;
    } else {
      newCustomersWithOrders += 1;
    }
  }
  const averagePurchaseFrequency =
    windowOrderCountByUser.size > 0
      ? round2(verifiedPaidOrders.length / windowOrderCountByUser.size)
      : 0;

  // Product Analytics (Anchored to all 56 catalog pickles + DB rows)
  const catalogSource =
    dataset.products && dataset.products.length > 0
      ? dataset.products
      : ALL_56_PICKLES.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          is_available: true,
          manual_out_of_stock: false,
        }));

  const productAgg = new Map<string, BiProductMetric>();
  for (const p of catalogSource) {
    const pid = String(p.id ?? '');
    if (!pid) continue;
    const isAvail =
      p.is_available !== false && p.manual_out_of_stock !== true && p.inStock !== false;
    productAgg.set(pid, {
      productId: pid,
      name: String(p.name ?? pid),
      category: normalizeCategory(p.category),
      unitsSold: 0,
      orderCount: 0,
      revenueInr: 0,
      averageSellingPriceInr: 0,
      isAvailable: isAvail,
      finishedStockJars: 0,
      feedbackCount: 0,
      averageRating: null,
    });
  }

  // Map finished lots stock
  for (const lot of dataset.finishedLots ?? []) {
    const pid = String(lot.product_id ?? lot.productId ?? '');
    const metric = productAgg.get(pid);
    if (metric) {
      const qty = Number(
        lot.available_jars ?? lot.remaining_jars ?? lot.available_qty ?? lot.quantity ?? 0
      );
      if (Number.isFinite(qty) && qty > 0) {
        metric.finishedStockJars += Math.round(qty);
      }
    }
  }

  // Map verified order items into product metrics
  const verifiedOrderIds = new Set(verifiedPaidOrders.map((o) => String(o.id ?? '')));
  const productOrderSet = new Map<string, Set<string>>();
  for (const item of dataset.orderItems ?? []) {
    const oid = String(item.order_id ?? item.orderId ?? '');
    if (!verifiedOrderIds.has(oid)) continue;
    const pid = String(item.product_id ?? item.productId ?? '');
    if (!pid) continue;
    let metric = productAgg.get(pid);
    if (!metric) {
      metric = {
        productId: pid,
        name: String(item.product_name ?? item.name ?? pid),
        category: normalizeCategory(item.category),
        unitsSold: 0,
        orderCount: 0,
        revenueInr: 0,
        averageSellingPriceInr: 0,
        isAvailable: true,
        finishedStockJars: 0,
        feedbackCount: 0,
        averageRating: null,
      };
      productAgg.set(pid, metric);
    }
    const qty = Math.max(0, Number(item.quantity ?? 0));
    const unitPrice = Math.max(0, Number(item.unit_price ?? item.price ?? 0));
    const lineTotal = Number(item.line_total ?? item.subtotal ?? qty * unitPrice);
    metric.unitsSold += qty;
    metric.revenueInr = round2(metric.revenueInr + (Number.isFinite(lineTotal) ? lineTotal : 0));
    if (!productOrderSet.has(pid)) productOrderSet.set(pid, new Set());
    productOrderSet.get(pid)!.add(oid);
  }

  // Taste feedback per product
  const ratingSum = new Map<string, { sum: number; count: number }>();
  for (const fb of dataset.tasteFeedback ?? []) {
    const pid = String(fb.product_id ?? fb.productId ?? '');
    if (!pid || !productAgg.has(pid)) continue;
    const metric = productAgg.get(pid)!;
    metric.feedbackCount += 1;
    const rating = Number(fb.rating ?? fb.overall_rating ?? 0);
    if (rating > 0) {
      const prev = ratingSum.get(pid) ?? { sum: 0, count: 0 };
      prev.sum += rating;
      prev.count += 1;
      ratingSum.set(pid, prev);
    }
  }

  for (const [pid, metric] of productAgg.entries()) {
    metric.orderCount = productOrderSet.get(pid)?.size ?? 0;
    metric.averageSellingPriceInr =
      metric.unitsSold > 0 ? round2(metric.revenueInr / metric.unitsSold) : 0;
    const rs = ratingSum.get(pid);
    metric.averageRating = rs && rs.count > 0 ? round2(rs.sum / rs.count) : null;
  }

  const productMetrics = Array.from(productAgg.values());
  const totalProductRevenue = productMetrics.reduce((s, p) => s + p.revenueInr, 0);

  const categoryBreakdown: BiCategoryMetric[] = PICKLE_CATEGORIES.map((category) => {
    const matching = productMetrics.filter((p) => p.category === category);
    const unitsSold = matching.reduce((s, p) => s + p.unitsSold, 0);
    const revenueInr = round2(matching.reduce((s, p) => s + p.revenueInr, 0));
    return {
      category,
      productCount: matching.length,
      unitsSold,
      revenueInr,
      revenueSharePct:
        totalProductRevenue > 0 ? round2((revenueInr / totalProductRevenue) * 100) : 0,
    };
  });

  const sortedByUnitsDesc = [...productMetrics].sort(
    (a, b) => b.unitsSold - a.unitsSold || b.revenueInr - a.revenueInr || a.name.localeCompare(b.name)
  );
  const sortedByUnitsAsc = [...productMetrics].sort(
    (a, b) => a.unitsSold - b.unitsSold || a.revenueInr - b.revenueInr || a.name.localeCompare(b.name)
  );

  // Supplier Analytics (Zero private bank/Aadhaar PII)
  const suppliers = dataset.suppliers ?? [];
  const verifiedSuppliers = suppliers.filter((s) => {
    const st = String(s.verification_status ?? s.status ?? '').trim().toLowerCase();
    return st === 'approved' || st === 'verified';
  }).length;
  const pendingSuppliers = suppliers.filter((s) => {
    const st = String(s.verification_status ?? s.status ?? '').trim().toLowerCase();
    return st === 'pending' || st === 'under review' || st === '';
  }).length;

  const activeListings = (dataset.supplierListings ?? []).filter(
    (l) => l.is_active !== false && String(l.status ?? 'active').toLowerCase() !== 'archived'
  );
  const totalAvailableIngredientKg = round2(
    activeListings.reduce(
      (sum, l) =>
        sum + Math.max(0, Number(l.available_stock_kg ?? l.available_qty_kg ?? l.available_quantity ?? 0)),
      0
    )
  );

  const openRequestCreatedById = new Map<string, Date>();
  for (const r of dataset.openRequests ?? []) {
    const dt = parseIsoDate(r.created_at ?? r.createdAt);
    if (r?.id && dt) openRequestCreatedById.set(String(r.id), dt);
  }
  let responseHoursSum = 0;
  let responseHoursCount = 0;
  const responsesInWindow = (dataset.openRequestResponses ?? []).filter((r) =>
    inDateWindow(r.created_at ?? r.createdAt, dateWindow)
  );
  for (const resp of responsesInWindow) {
    const reqDt = openRequestCreatedById.get(String(resp.request_id ?? resp.requestId ?? ''));
    const respDt = parseIsoDate(resp.created_at ?? resp.createdAt);
    if (reqDt && respDt && respDt.getTime() >= reqDt.getTime()) {
      responseHoursSum += (respDt.getTime() - reqDt.getTime()) / 3_600_000;
      responseHoursCount += 1;
    }
  }

  // Payments: Separate Customer vs B2B
  const customerPayments = classifyPaymentBucket(
    ordersInWindow,
    getOrderAmount,
    (o) => {
      if (isOrderCancelled(o)) return 'CANCELLED';
      return String(o?.payment_status ?? o?.paymentStatus ?? 'PENDING');
    }
  );
  customerPayments.refundedCount = refundedReturnCount;
  customerPayments.refundedAmountInr = refundsInr;

  const b2bPayments = classifyPaymentBucket(
    b2bReqInWindow,
    (p) => Math.max(0, Number(p.amount_inr ?? p.amount ?? 0)),
    (p) => String(p.status ?? p.payment_status ?? 'PENDING')
  );

  const b2bTotalCount = b2bReqInWindow.length;
  const b2bPaymentSuccessRatePct =
    b2bTotalCount > 0 ? round2((b2bPayments.successfulCount / b2bTotalCount) * 100) : 0;

  // Payment trends (daily & monthly, verified only)
  const buildPaymentTrends = (bucketFn: (d: unknown) => string) => {
    const map = new Map<
      string,
      { bucket: string; customerVerifiedInr: number; b2bVerifiedInr: number; totalVerifiedInr: number }
    >();
    const ensure = (bucket: string) => {
      let row = map.get(bucket);
      if (!row) {
        row = { bucket, customerVerifiedInr: 0, b2bVerifiedInr: 0, totalVerifiedInr: 0 };
        map.set(bucket, row);
      }
      return row;
    };
    for (const o of verifiedPaidOrders) {
      const row = ensure(bucketFn(o.created_at ?? o.createdAt));
      row.customerVerifiedInr = round2(row.customerVerifiedInr + getOrderAmount(o));
    }
    for (const p of b2bReqInWindow) {
      const st = String(p.status ?? p.payment_status ?? '').trim().toUpperCase();
      if (st !== 'PAID' && st !== 'SUCCESS' && st !== 'COMPLETED') continue;
      const row = ensure(bucketFn(p.paid_at ?? p.created_at ?? p.createdAt));
      row.b2bVerifiedInr = round2(row.b2bVerifiedInr + Math.max(0, Number(p.amount_inr ?? p.amount ?? 0)));
    }
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        totalVerifiedInr: round2(r.customerVerifiedInr + r.b2bVerifiedInr),
      }))
      .sort((a, b) => a.bucket.localeCompare(b.bucket));
  };

  // Manufacturer Analytics (Approved Modules ONLY)
  const nbSuccess = notebooksInWindow.filter((n) =>
    ['completed', 'verified', 'approved', 'success'].includes(
      String(n.status ?? '').trim().toLowerCase()
    )
  ).length;
  const nbFailed = notebooksInWindow.filter((n) =>
    ['failed', 'error'].includes(String(n.status ?? '').trim().toLowerCase())
  ).length;
  const nbExports = notebooksInWindow.reduce(
    (sum, n) => sum + Math.max(0, Number(n.export_count ?? n.exported_count ?? (n.exported_at ? 1 : 0))),
    0
  );

  // Forecasting & MRP
  const forecastRecords = dataset.forecastRecords ?? [];
  const forecastRecordsAvailable = forecastRecords.length > 0;
  const forecastedDemandKg = round2(forecastRecords.reduce((s, r) => s + Math.max(0, r.forecastedKg), 0));
  const actualDemandKg = round2(forecastRecords.reduce((s, r) => s + Math.max(0, r.actualKg), 0));
  const forecastErrorPct =
    actualDemandKg > 0 ? round2((Math.abs(forecastedDemandKg - actualDemandKg) / actualDemandKg) * 100) : null;
  const productionRecommendedKg = round2(
    forecastRecords.reduce((s, r) => s + Math.max(0, r.recommendedProductionKg ?? 0), 0)
  );
  const rawMaterialRequiredKg = round2(
    forecastRecords.reduce((s, r) => s + Math.max(0, r.rawMaterialRequiredKg ?? 0), 0)
  );
  const totalSafetyStockKg = forecastRecords.reduce((s, r) => s + Math.max(0, r.safetyStockKg ?? 0), 0);
  const usedSafetyStockKg = forecastRecords.reduce((s, r) => s + Math.max(0, r.safetyStockUsedKg ?? 0), 0);
  const safetyStockUtilizationPct =
    totalSafetyStockKg > 0 ? round2((usedSafetyStockKg / totalSafetyStockKg) * 100) : null;

  // Recipe Management
  const recipes = dataset.recipes ?? [];
  const recipeVersions = dataset.recipeVersions ?? [];
  const snapshots = dataset.batchRecipeSnapshots ?? [];
  const verifiedSnapshots = snapshots.filter((s) =>
    ['verified', 'approved'].includes(String(s.status ?? s.verification_status ?? '').toLowerCase())
  ).length;
  const pendingSnapshots = snapshots.filter((s) =>
    ['pending', 'draft', 'in_review'].includes(String(s.status ?? s.verification_status ?? '').toLowerCase())
  ).length;

  const ingredientCounter = new Map<string, number>();
  for (const r of recipes) {
    const ings = Array.isArray(r.ingredients) ? r.ingredients : [];
    for (const ing of ings) {
      const name = String(ing?.ingredientName ?? ing?.name ?? '').trim();
      if (name) ingredientCounter.set(name, (ingredientCounter.get(name) ?? 0) + 1);
    }
  }
  const topIngredientUsage = Array.from(ingredientCounter.entries())
    .map(([ingredient, recipeCount]) => ({ ingredient, recipeCount }))
    .sort((a, b) => b.recipeCount - a.recipeCount || a.ingredient.localeCompare(b.ingredient))
    .slice(0, 8);

  // Preservation & Maturation
  const presRecords = dataset.preservationRecords ?? [];
  let activePres = 0;
  let nearingPres = 0;
  let overduePres = 0;
  let releasedPres = 0;
  let fifoCompliantCount = 0;
  let fifoEvaluatedCount = 0;
  const nowMs = now.getTime();
  const threeDaysMs = 3 * 86_400_000;

  for (const p of presRecords) {
    const st = String(p.status ?? p.preservation_status ?? '').trim().toUpperCase();
    const fifo = String(p.fifo_status ?? '').trim().toUpperCase();
    const targetDt = parseIsoDate(p.expected_completion_date ?? p.target_completion_at ?? p.maturation_end_date);

    if (st === 'RELEASED' || st === 'COMPLETED' || fifo === 'RELEASED') {
      releasedPres += 1;
      fifoEvaluatedCount += 1;
      if (p.fifo_compliant !== false && fifo !== 'OUT_OF_ORDER') {
        fifoCompliantCount += 1;
      }
    } else if (st !== 'DISCARDED' && st !== 'CANCELLED') {
      activePres += 1;
      if (targetDt) {
        const diff = targetDt.getTime() - nowMs;
        if (diff < 0) overduePres += 1;
        else if (diff <= threeDaysMs) nearingPres += 1;
      }
    }
  }

  // Cost Simulator (from verified batch cost records)
  const costBatches = (dataset.productionBatches ?? []).filter(
    (b) => Number(b.cost_per_jar_inr ?? b.unit_cost_inr ?? b.costPerJar ?? 0) > 0
  );
  const avgCostPerJarInr =
    costBatches.length > 0
      ? round2(
          costBatches.reduce(
            (s, b) => s + Number(b.cost_per_jar_inr ?? b.unit_cost_inr ?? b.costPerJar ?? 0),
            0
          ) / costBatches.length
        )
      : null;

  // Verification Analytics
  const manufacturers = dataset.manufacturers ?? [];
  const verifiedManufacturers = manufacturers.filter(
    (m) => String(m.status ?? '').trim().toLowerCase() === 'approved'
  ).length;
  const pendingManufacturers = manufacturers.filter((m) =>
    ['pending', 'under review', 'submitted'].includes(String(m.status ?? '').trim().toLowerCase())
  ).length;
  const rejectedManufacturers = manufacturers.filter(
    (m) => String(m.status ?? '').trim().toLowerCase() === 'rejected'
  ).length;
  const rejectedSuppliers = suppliers.filter((s) =>
    String(s.verification_status ?? s.status ?? '').trim().toLowerCase() === 'rejected'
  ).length;

  let procHoursSum = 0;
  let procHoursCount = 0;
  for (const m of manufacturers) {
    const sub = parseIsoDate(m.submitted_at ?? m.created_at);
    const rev = parseIsoDate(m.reviewed_at ?? m.approved_at);
    if (sub && rev && rev.getTime() >= sub.getTime()) {
      procHoursSum += (rev.getTime() - sub.getTime()) / 3_600_000;
      procHoursCount += 1;
    }
  }

  const docs = dataset.manufacturerDocuments ?? [];
  const docVerified = docs.filter(
    (d) => String(d.verification_status ?? '').trim().toLowerCase() === 'verified'
  ).length;
  const docRejected = docs.filter(
    (d) => String(d.verification_status ?? '').trim().toLowerCase() === 'rejected'
  ).length;
  const docPending = docs.length - docVerified - docRejected;

  return {
    generatedAt: now.toISOString(),
    dateWindow,
    allowedSections,
    dataLimitations,
    overview: {
      totalRegisteredCustomers: (dataset.customers ?? []).length,
      activeCustomers: activeCustomerIds.size,
      totalSuppliers: suppliers.length,
      verifiedSuppliers,
      totalManufacturers: manufacturers.length,
      verifiedManufacturers,
      totalProducts: catalogSource.length,
      totalOrders: ordersCreated,
      totalCompletedPayments: verifiedPaidOrders.length + b2bPayments.successfulCount,
    },
    sales: {
      ordersCreated,
      ordersCompleted: completedOrders.length,
      ordersCancelled: cancelledOrders.length,
      ordersReturned: returnsInWindow.length,
      paymentsReceivedInr,
      refundsInr,
      netRevenueInr,
      averageOrderValueInr,
      orderCompletionRatePct,
      cancellationRatePct,
      returnRatePct,
      dailyTrends: buildTrends(toDayBucket),
      weeklyTrends: buildTrends(toWeekBucket),
      monthlyTrends: buildTrends(toMonthBucket),
    },
    customers: {
      registrationsInPeriod: customersInWindow.length,
      activeCustomers: activeCustomerIds.size,
      repeatCustomers,
      newCustomersWithOrders,
      returningCustomersWithOrders,
      productViewsTracked: false,
      cartConversionTracked: false,
      wishlistItemsCount: (dataset.wishlist ?? []).length,
      averagePurchaseFrequency,
      complaintsCount: complaintsInWindow.length,
      returnsCount: returnsInWindow.length,
    },
    products: {
      totalCatalogProducts: productMetrics.length,
      availableProductsCount: productMetrics.filter((p) => p.isAvailable).length,
      unavailableProductsCount: productMetrics.filter((p) => !p.isAvailable).length,
      categoryBreakdown,
      productMetrics,
      mostOrdered: sortedByUnitsDesc.slice(0, 10),
      leastOrdered: sortedByUnitsAsc.slice(0, 10),
    },
    suppliers: {
      totalSuppliers: suppliers.length,
      verifiedSuppliers,
      pendingSuppliers,
      activeListingsCount: activeListings.length,
      totalAvailableIngredientKg,
      openRequestResponsesCount: responsesInWindow.length,
      averageResponseHours:
        responseHoursCount > 0 ? round2(responseHoursSum / responseHoursCount) : null,
      completedB2bTransactions: b2bPayments.successfulCount,
      b2bPaymentSuccessRatePct,
      b2bPaidVolumeInr: b2bPayments.successfulAmountInr,
    },
    manufacturers: {
      notebookDigitization: {
        processedCount: notebooksInWindow.length,
        successCount: nbSuccess,
        failedCount: nbFailed,
        extractionSuccessRatePct:
          notebooksInWindow.length > 0 ? round2((nbSuccess / notebooksInWindow.length) * 100) : 0,
        exportCount: nbExports,
      },
      forecastingAndMrp: {
        recordsAvailable: forecastRecordsAvailable,
        forecastedDemandKg,
        actualDemandKg,
        forecastErrorPct,
        productionRecommendedKg,
        rawMaterialRequiredKg,
        safetyStockUtilizationPct,
      },
      recipeManagement: {
        totalRecipes: recipes.length,
        totalRecipeVersions: recipeVersions.length,
        pendingVerificationCount: pendingSnapshots,
        verifiedRecipesCount: verifiedSnapshots,
        topIngredientUsage,
      },
      preservationAndMaturation: {
        activeBatches: activePres,
        nearingCompletionBatches: nearingPres,
        overdueBatches: overduePres,
        releasedBatches: releasedPres,
        fifoCompliancePct:
          fifoEvaluatedCount > 0 ? round2((fifoCompliantCount / fifoEvaluatedCount) * 100) : null,
      },
      costSimulator: {
        costCalculationsCount: costBatches.length,
        averageCostPerJarInr: avgCostPerJarInr,
        margin30AvgPriceInr: avgCostPerJarInr !== null ? round2(avgCostPerJarInr / 0.7) : null,
        margin40AvgPriceInr: avgCostPerJarInr !== null ? round2(avgCostPerJarInr / 0.6) : null,
        costTrendAvailable: costBatches.length >= 2,
      },
    },
    payments: {
      customerPayments,
      b2bPayments,
      dailyTrends: buildPaymentTrends(toDayBucket),
      monthlyTrends: buildPaymentTrends(toMonthBucket),
    },
    verification: {
      pendingManufacturerVerifications: pendingManufacturers,
      pendingSupplierVerifications: pendingSuppliers,
      approvedApplications: verifiedManufacturers + verifiedSuppliers,
      rejectedApplications: rejectedManufacturers + rejectedSuppliers,
      averageProcessingHours:
        procHoursCount > 0 ? round2(procHoursSum / procHoursCount) : null,
      documentReviewStatus: {
        verified: docVerified,
        pending: Math.max(0, docPending),
        rejected: docRejected,
        total: docs.length,
      },
      adminActivityCount: auditLogsInWindow.length,
      recentAdminActions: auditLogsInWindow.slice(0, 20).map((a, idx) => ({
        id: String(a.id ?? `audit-${idx}`),
        action: String(a.action ?? a.event_type ?? 'ADMIN_ACTION'),
        targetType: String(a.target_type ?? a.entity_type ?? 'application'),
        createdAt: String(a.created_at ?? ''),
      })),
    },
  };
}

// ============================================================================
// SAFE CSV & EXCEL (.xlsx) REPORT EXPORTS (Formula-Injection Hardened)
// ============================================================================

function getReportTableData(
  dashboard: BiDashboardData,
  reportType: BiExportReportType
): { sheetName: string; rows: Array<Array<string | number>> } {
  switch (reportType) {
    case 'daily_sales':
      return {
        sheetName: 'Daily Sales',
        rows: [
          ['Date', 'Orders Created', 'Orders Completed', 'Payments Received (INR)', 'Refunds (INR)', 'Net Revenue (INR)'],
          ...dashboard.sales.dailyTrends.map((t) => [
            t.bucket,
            t.ordersCreated,
            t.ordersCompleted,
            t.paymentsReceivedInr,
            t.refundsInr,
            t.netRevenueInr,
          ]),
        ],
      };
    case 'monthly_sales':
      return {
        sheetName: 'Monthly Sales',
        rows: [
          ['Month', 'Orders Created', 'Orders Completed', 'Payments Received (INR)', 'Refunds (INR)', 'Net Revenue (INR)'],
          ...dashboard.sales.monthlyTrends.map((t) => [
            t.bucket,
            t.ordersCreated,
            t.ordersCompleted,
            t.paymentsReceivedInr,
            t.refundsInr,
            t.netRevenueInr,
          ]),
        ],
      };
    case 'product_performance':
      return {
        sheetName: 'Product Performance',
        rows: [
          ['Product ID', 'Pickle Name', 'Category', 'Units Sold', 'Orders', 'Revenue (INR)', 'Avg Selling Price (INR)', 'Available', 'Finished Stock (Jars)'],
          ...dashboard.products.productMetrics.map((p) => [
            p.productId,
            p.name,
            p.category,
            p.unitsSold,
            p.orderCount,
            p.revenueInr,
            p.averageSellingPriceInr,
            p.isAvailable ? 'Yes' : 'No',
            p.finishedStockJars,
          ]),
        ],
      };
    case 'supplier_performance':
      return {
        sheetName: 'Supplier Performance',
        rows: [
          ['Metric', 'Value'],
          ['Total Suppliers', dashboard.suppliers.totalSuppliers],
          ['Verified Suppliers', dashboard.suppliers.verifiedSuppliers],
          ['Pending Suppliers', dashboard.suppliers.pendingSuppliers],
          ['Active Ingredient Listings', dashboard.suppliers.activeListingsCount],
          ['Total Available Ingredient Stock (kg)', dashboard.suppliers.totalAvailableIngredientKg],
          ['Open Request Responses', dashboard.suppliers.openRequestResponsesCount],
          ['Average Response Time (Hours)', dashboard.suppliers.averageResponseHours ?? 'N/A'],
          ['Completed B2B Transactions', dashboard.suppliers.completedB2bTransactions],
          ['B2B Payment Success Rate (%)', dashboard.suppliers.b2bPaymentSuccessRatePct],
          ['Verified B2B Paid Volume (INR)', dashboard.suppliers.b2bPaidVolumeInr],
        ],
      };
    case 'manufacturer_operations':
      return {
        sheetName: 'Manufacturer Operations',
        rows: [
          ['Module', 'Metric', 'Value'],
          ['Notebook Digitization', 'Processed Notebooks', dashboard.manufacturers.notebookDigitization.processedCount],
          ['Notebook Digitization', 'Extraction Success Rate (%)', dashboard.manufacturers.notebookDigitization.extractionSuccessRatePct],
          ['Notebook Digitization', 'Failed Extractions', dashboard.manufacturers.notebookDigitization.failedCount],
          ['Notebook Digitization', 'Exports', dashboard.manufacturers.notebookDigitization.exportCount],
          ['Recipe Management', 'Total Recipes', dashboard.manufacturers.recipeManagement.totalRecipes],
          ['Recipe Management', 'Recipe Versions', dashboard.manufacturers.recipeManagement.totalRecipeVersions],
          ['Recipe Management', 'Verified Recipes', dashboard.manufacturers.recipeManagement.verifiedRecipesCount],
          ['Preservation & Maturation', 'Active Batches', dashboard.manufacturers.preservationAndMaturation.activeBatches],
          ['Preservation & Maturation', 'Nearing Completion', dashboard.manufacturers.preservationAndMaturation.nearingCompletionBatches],
          ['Preservation & Maturation', 'Overdue Batches', dashboard.manufacturers.preservationAndMaturation.overdueBatches],
          ['Preservation & Maturation', 'Released Batches', dashboard.manufacturers.preservationAndMaturation.releasedBatches],
          ['Preservation & Maturation', 'FIFO Compliance (%)', dashboard.manufacturers.preservationAndMaturation.fifoCompliancePct ?? 'N/A'],
          ['Cost Simulator', 'Verified Cost Batches', dashboard.manufacturers.costSimulator.costCalculationsCount],
          ['Cost Simulator', 'Avg Cost per Jar (INR)', dashboard.manufacturers.costSimulator.averageCostPerJarInr ?? 'N/A'],
        ],
      };
    case 'payment_reconciliation':
      return {
        sheetName: 'Payment Reconciliation',
        rows: [
          ['Stream', 'Status', 'Count', 'Amount (INR)'],
          ['Customer Razorpay', 'Successful (Verified)', dashboard.payments.customerPayments.successfulCount, dashboard.payments.customerPayments.successfulAmountInr],
          ['Customer Razorpay', 'Pending', dashboard.payments.customerPayments.pendingCount, dashboard.payments.customerPayments.pendingAmountInr],
          ['Customer Razorpay', 'Failed', dashboard.payments.customerPayments.failedCount, dashboard.payments.customerPayments.failedAmountInr],
          ['Customer Razorpay', 'Cancelled', dashboard.payments.customerPayments.cancelledCount, dashboard.payments.customerPayments.cancelledAmountInr],
          ['Customer Razorpay', 'Refunded', dashboard.payments.customerPayments.refundedCount, dashboard.payments.customerPayments.refundedAmountInr],
          ['B2B Razorpay', 'Successful (Verified)', dashboard.payments.b2bPayments.successfulCount, dashboard.payments.b2bPayments.successfulAmountInr],
          ['B2B Razorpay', 'Pending', dashboard.payments.b2bPayments.pendingCount, dashboard.payments.b2bPayments.pendingAmountInr],
          ['B2B Razorpay', 'Failed', dashboard.payments.b2bPayments.failedCount, dashboard.payments.b2bPayments.failedAmountInr],
          ['B2B Razorpay', 'Cancelled', dashboard.payments.b2bPayments.cancelledCount, dashboard.payments.b2bPayments.cancelledAmountInr],
        ],
      };
    case 'verification_audit':
      return {
        sheetName: 'Verification Audit',
        rows: [
          ['Metric', 'Value'],
          ['Pending Manufacturer Verifications', dashboard.verification.pendingManufacturerVerifications],
          ['Pending Supplier Verifications', dashboard.verification.pendingSupplierVerifications],
          ['Approved Applications', dashboard.verification.approvedApplications],
          ['Rejected Applications', dashboard.verification.rejectedApplications],
          ['Avg Verification Processing Time (Hours)', dashboard.verification.averageProcessingHours ?? 'N/A'],
          ['Documents Verified', dashboard.verification.documentReviewStatus.verified],
          ['Documents Pending', dashboard.verification.documentReviewStatus.pending],
          ['Documents Rejected', dashboard.verification.documentReviewStatus.rejected],
          ['Admin Audit Events in Period', dashboard.verification.adminActivityCount],
        ],
      };
  }
}

function escapeCsvCell(value: string | number): string {
  const safe = String(sanitizeSpreadsheetCell(value));
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildBiCsvReport(
  dashboard: BiDashboardData,
  reportType: BiExportReportType,
  role: BiAccessRole
): { ok: true; filename: string; csv: string } | { ok: false; error: string } {
  if (!canRoleExportBiReport(role, reportType)) {
    return { ok: false, error: `Role "${role}" is not authorized to export "${reportType}".` };
  }
  const { rows } = getReportTableData(dashboard, reportType);
  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const stamp = dashboard.generatedAt.slice(0, 10);
  return {
    ok: true,
    filename: `picklepro-bi-${reportType}-${stamp}.csv`,
    csv,
  };
}

export function buildBiExcelReport(
  dashboard: BiDashboardData,
  reportType: BiExportReportType,
  role: BiAccessRole
): { ok: true; filename: string; buffer: Uint8Array } | { ok: false; error: string } {
  if (!canRoleExportBiReport(role, reportType)) {
    return { ok: false, error: `Role "${role}" is not authorized to export "${reportType}".` };
  }
  const { sheetName, rows } = getReportTableData(dashboard, reportType);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(sanitizeSpreadsheetRows(rows));
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const rawBuf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const stamp = dashboard.generatedAt.slice(0, 10);
  return {
    ok: true,
    filename: `picklepro-bi-${reportType}-${stamp}.xlsx`,
    buffer: new Uint8Array(rawBuf),
  };
}
