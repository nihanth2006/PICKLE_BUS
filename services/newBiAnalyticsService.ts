import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';
import {
  buildBiCsvReport,
  buildBiExcelReport,
  computeBiDashboard,
  resolveBiDateWindow,
  type BiAccessRole,
  type BiDashboardData,
  type BiDatePreset,
  type BiExportReportType,
  type BiRawDataset,
} from './newBiAnalyticsEngine';

export interface FetchBiDashboardParams {
  preset: BiDatePreset;
  customFrom?: string | null;
  customTo?: string | null;
  role: BiAccessRole;
}

export interface FetchBiDashboardResult {
  ok: boolean;
  dashboard?: BiDashboardData;
  source?: 'supabase-edge' | 'supabase-rls';
  error?: string;
}

async function safeSelectTable(table: string, limit = 1000): Promise<any[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase.from(table).select('*').limit(limit);
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

/**
 * Fetches server-scoped Business Intelligence data from `new-bi-analytics` Edge Function,
 * with RLS-enforced direct Supabase query fallback when the Edge Function is undeployed.
 */
export async function fetchBiAnalyticsDashboard(
  params: FetchBiDashboardParams
): Promise<FetchBiDashboardResult> {
  const dateWindow = resolveBiDateWindow(params.preset, params.customFrom, params.customTo);

  const edgeRes = await invokeSupabaseEdgeFunction<{
    ok: boolean;
    role?: BiAccessRole;
    dataset?: Partial<BiRawDataset>;
    error?: string;
  }>('new-bi-analytics', {
    preset: params.preset,
    from: params.preset === 'custom' ? params.customFrom ?? undefined : undefined,
    to: params.preset === 'custom' ? params.customTo ?? undefined : undefined,
  });

  if (edgeRes.ok && edgeRes.data?.dataset) {
    const effectiveRole: BiAccessRole = edgeRes.data.role ?? params.role;
    const raw = edgeRes.data.dataset;
    const dashboard = computeBiDashboard(
      {
        customers: Array.isArray(raw.customers) ? raw.customers : [],
        suppliers: Array.isArray(raw.suppliers) ? raw.suppliers : [],
        manufacturers: Array.isArray(raw.manufacturers) ? raw.manufacturers : [],
        products: Array.isArray(raw.products) ? raw.products : [],
        orders: Array.isArray(raw.orders) ? raw.orders : [],
        orderItems: Array.isArray(raw.orderItems) ? raw.orderItems : [],
        returns: Array.isArray(raw.returns) ? raw.returns : [],
        complaints: Array.isArray(raw.complaints) ? raw.complaints : [],
        wishlist: Array.isArray(raw.wishlist) ? raw.wishlist : [],
        tasteFeedback: Array.isArray(raw.tasteFeedback) ? raw.tasteFeedback : [],
        supplierListings: Array.isArray(raw.supplierListings) ? raw.supplierListings : [],
        openRequests: Array.isArray(raw.openRequests) ? raw.openRequests : [],
        openRequestResponses: Array.isArray(raw.openRequestResponses) ? raw.openRequestResponses : [],
        b2bPaymentRequests: Array.isArray(raw.b2bPaymentRequests) ? raw.b2bPaymentRequests : [],
        b2bPaymentHistory: Array.isArray(raw.b2bPaymentHistory) ? raw.b2bPaymentHistory : [],
        notebookDigitizations: Array.isArray(raw.notebookDigitizations) ? raw.notebookDigitizations : [],
        recipes: Array.isArray(raw.recipes) ? raw.recipes : [],
        recipeVersions: Array.isArray(raw.recipeVersions) ? raw.recipeVersions : [],
        batchRecipeSnapshots: Array.isArray(raw.batchRecipeSnapshots) ? raw.batchRecipeSnapshots : [],
        preservationRecords: Array.isArray(raw.preservationRecords) ? raw.preservationRecords : [],
        productionBatches: Array.isArray(raw.productionBatches) ? raw.productionBatches : [],
        finishedLots: Array.isArray(raw.finishedLots) ? raw.finishedLots : [],
        manufacturerDocuments: Array.isArray(raw.manufacturerDocuments) ? raw.manufacturerDocuments : [],
        auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
        forecastRecords: Array.isArray(raw.forecastRecords) ? raw.forecastRecords : [],
      },
      dateWindow,
      effectiveRole
    );

    return { ok: true, dashboard, source: 'supabase-edge' };
  }

  if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user?.id) {
      return { ok: false, error: 'Please sign in as an Admin to view Business Intelligence.' };
    }

    const isVerificationOnly = params.role === 'verification_admin';
    const [
      customers,
      suppliers,
      manufacturers,
      products,
      orders,
      orderItems,
      returns,
      complaints,
      wishlist,
      tasteFeedback,
      supplierListings,
      openRequests,
      openRequestResponses,
      b2bPaymentRequests,
      b2bPaymentHistory,
      notebookDigitizations,
      recipes,
      recipeVersions,
      batchRecipeSnapshots,
      preservationRecords,
      productionBatches,
      finishedLots,
      manufacturerDocuments,
      auditLogs,
    ] = await Promise.all([
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('customer_profiles'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('supplier_profiles'),
      safeSelectTable('manufacturer_profiles'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('customer_products'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('customer_orders'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('order_items'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('customer_returns'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('customer_complaints'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('customer_wishlist'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('taste_feedback'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('new_supplier_ingredients'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('manufacturer_open_requests'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('manufacturer_open_request_responses'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('new_supplier_payment_requests'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('new_supplier_payment_history'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('notebook_digitizations'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('manufacturer_recipes'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('manufacturer_recipe_versions'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('manufacturer_batch_recipe_snapshots'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('new_preservation_records'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('new_production_batches'),
      isVerificationOnly ? Promise.resolve([]) : safeSelectTable('finished_inventory_lots'),
      safeSelectTable('manufacturer_documents'),
      safeSelectTable('manufacturer_audit_logs'),
    ]);

    const dashboard = computeBiDashboard(
      {
        customers,
        suppliers,
        manufacturers,
        products,
        orders,
        orderItems,
        returns,
        complaints,
        wishlist,
        tasteFeedback,
        supplierListings,
        openRequests,
        openRequestResponses,
        b2bPaymentRequests,
        b2bPaymentHistory,
        notebookDigitizations,
        recipes,
        recipeVersions,
        batchRecipeSnapshots,
        preservationRecords,
        productionBatches,
        finishedLots,
        manufacturerDocuments,
        auditLogs,
        forecastRecords: [],
      },
      dateWindow,
      params.role
    );

    return { ok: true, dashboard, source: 'supabase-rls' };
  }

  return {
    ok: false,
    error:
      edgeRes.error ||
      'Unable to load live Business Intelligence data from Supabase.',
  };
}

export function triggerBiReportDownload(
  dashboard: BiDashboardData,
  reportType: BiExportReportType,
  format: 'csv' | 'xlsx',
  role: BiAccessRole
): { ok: boolean; filename?: string; error?: string } {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof Blob === 'undefined') {
    return {
      ok: false,
      error: 'Direct file downloads require web view. Use the web admin portal to export files.',
    };
  }

  if (format === 'csv') {
    const res = buildBiCsvReport(dashboard, reportType, role);
    if (!res.ok) return res;
    const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = res.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, filename: res.filename };
  }

  const res = buildBiExcelReport(dashboard, reportType, role);
  if (!res.ok) return res;
  const arrBuf = res.buffer.buffer.slice(
    res.buffer.byteOffset,
    res.buffer.byteOffset + res.buffer.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrBuf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = res.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, filename: res.filename };
}
