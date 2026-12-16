import { supabase } from '@/lib/supabase';
import {
  computeManufacturerAnalytics,
  resolveDateRange,
  type AnalyticsDatePreset,
  type ManufacturerAnalyticsDashboardData,
} from './newManufacturerAnalyticsEngine';
import { invokeSupabaseEdgeFunction } from './newSupabaseEdgeClient';

export interface ManufacturerAnalyticsQuery {
  preset: AnalyticsDatePreset;
  customFrom?: string | null;
  customTo?: string | null;
}

export interface ManufacturerAnalyticsResponse {
  ok: boolean;
  dashboard?: ManufacturerAnalyticsDashboardData;
  source?: 'supabase-edge' | 'supabase-rpc' | 'supabase-direct';
  error?: string;
}

async function getAuthenticatedSession(): Promise<{ accessToken: string; userId: string } | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token || !data?.session?.user?.id) {
    return null;
  }
  return {
    accessToken: data.session.access_token,
    userId: data.session.user.id,
  };
}

/**
 * Fetches live Manufacturer Production, Procurement & Inventory Analytics
 * strictly scoped to the authenticated Manufacturer user via Supabase Edge Function,
 * with RLS-enforced Supabase RPC & direct query fallbacks.
 */
export async function fetchManufacturerAnalyticsDashboard(
  query: ManufacturerAnalyticsQuery
): Promise<ManufacturerAnalyticsResponse> {
  const session = await getAuthenticatedSession();
  if (!session) {
    return {
      ok: false,
      error: 'Please sign in with your Manufacturer account to view live analytics.',
    };
  }

  const dateRange = resolveDateRange(query.preset, query.customFrom, query.customTo, new Date());

  // 1. Primary path: authenticated Supabase Edge Function (`new-manufacturer-analytics`)
  const edgeRes = await invokeSupabaseEdgeFunction<{
    ok: boolean;
    snapshot?: Record<string, any>;
    error?: string;
  }>('new-manufacturer-analytics', {
    range: query.preset,
    from: query.preset === 'custom' ? query.customFrom?.trim() || undefined : undefined,
    to: query.preset === 'custom' ? query.customTo?.trim() || undefined : undefined,
  });

  if (edgeRes.ok && edgeRes.data?.snapshot) {
    const snap = edgeRes.data.snapshot;
    const dashboard = computeManufacturerAnalytics(
      {
        requirements: Array.isArray(snap.requirements) ? snap.requirements : [],
        purchaseOrders: Array.isArray(snap.purchaseOrders) ? snap.purchaseOrders : [],
        materialReceipts: Array.isArray(snap.materialReceipts) ? snap.materialReceipts : [],
        inventoryLots: Array.isArray(snap.inventoryLots) ? snap.inventoryLots : [],
        rawLedger: Array.isArray(snap.rawLedger) ? snap.rawLedger : [],
        productionBatches: Array.isArray(snap.productionBatches) ? snap.productionBatches : [],
        preservationRecords: Array.isArray(snap.preservationRecords) ? snap.preservationRecords : [],
        qualityChecks: Array.isArray(snap.qualityChecks) ? snap.qualityChecks : [],
        finishedLots: Array.isArray(snap.finishedLots) ? snap.finishedLots : [],
        customerProducts: Array.isArray(snap.customerProducts) ? snap.customerProducts : [],
        recipes: Array.isArray(snap.recipes) ? snap.recipes : [],
        now: new Date(),
      },
      dateRange
    );
    return { ok: true, dashboard, source: 'supabase-edge' };
  }

  if (edgeRes.status === 400 || edgeRes.status === 401 || edgeRes.status === 403) {
    return {
      ok: false,
      error: edgeRes.error || 'Authorization error loading Manufacturer analytics.',
    };
  }

  // 2. Fallback path: authenticated RLS-enforced Supabase RPC / direct scoped queries
  if (!supabase) {
    return {
      ok: false,
      error: 'Unable to connect to Supabase.',
    };
  }

  // Try new_get_manufacturer_analytics_snapshot (SECURITY INVOKER — RLS enforced per auth.uid())
  try {
    const rpcRes = await supabase.rpc('new_get_manufacturer_analytics_snapshot', {
      p_from: dateRange.fromIso,
      p_to: dateRange.toIso,
    });
    if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === 'object') {
      const snap = rpcRes.data as Record<string, any>;
      const dashboard = computeManufacturerAnalytics(
        {
          requirements: Array.isArray(snap.requirements) ? snap.requirements : [],
          purchaseOrders: Array.isArray(snap.purchase_orders) ? snap.purchase_orders : [],
          materialReceipts: Array.isArray(snap.material_receipts) ? snap.material_receipts : [],
          inventoryLots: Array.isArray(snap.inventory_lots) ? snap.inventory_lots : [],
          rawLedger: Array.isArray(snap.raw_ledger) ? snap.raw_ledger : [],
          productionBatches: Array.isArray(snap.production_batches) ? snap.production_batches : [],
          preservationRecords: Array.isArray(snap.preservation_records) ? snap.preservation_records : [],
          qualityChecks: Array.isArray(snap.quality_checks) ? snap.quality_checks : [],
          finishedLots: Array.isArray(snap.finished_lots) ? snap.finished_lots : [],
          customerProducts: Array.isArray(snap.customer_products) ? snap.customer_products : [],
          recipes: Array.isArray(snap.recipes)
            ? snap.recipes.map((r: any) => ({
                id: r.id ? String(r.id) : undefined,
                productId: r.product_id ? String(r.product_id) : undefined,
                productName: r.product_name ? String(r.product_name) : undefined,
                recipeName: r.recipe_name ? String(r.recipe_name) : undefined,
                version: r.version ? String(r.version) : undefined,
                defaultCuringDays: Number(r.default_curing_days ?? 0) || undefined,
              }))
            : [],
          now: new Date(),
        },
        dateRange
      );
      return { ok: true, dashboard, source: 'supabase-rpc' };
    }
  } catch {
    // RPC may not be deployed yet — continue to direct RLS-enforced table selects
  }

  try {
    const uid = session.userId;
    const [
      reqRes,
      poRes,
      receiptsRes,
      invRes,
      ledgerRes,
      batchesRes,
      presRes,
      finRes,
      productsRes,
    ] = await Promise.all([
      supabase.from('new_manufacturer_requirements').select('*').eq('manufacturer_user_id', uid),
      supabase.from('purchase_orders').select('*').eq('manufacturer_id', uid),
      supabase.from('new_material_receipts').select('*').eq('manufacturer_id', uid),
      supabase.from('manufacturer_inventory_lots').select('*').eq('owner_id', uid),
      supabase.from('new_raw_material_ledger').select('*').eq('manufacturer_id', uid),
      supabase.from('production_batches').select('*').eq('owner_id', uid),
      supabase.from('new_preservation_records').select('*').eq('manufacturer_id', uid),
      supabase.from('finished_inventory_lots').select('*').eq('owner_id', uid),
      supabase
        .from('customer_products')
        .select('id, name, category, weight_label, price, is_available, manual_out_of_stock, out_of_stock_reason')
        .order('name', { ascending: true }),
    ]);

    const firstCriticalErr = poRes.error || invRes.error || batchesRes.error || finRes.error || productsRes.error;
    if (firstCriticalErr) {
      return {
        ok: false,
        error: `Live analytics query failed: ${firstCriticalErr.message}`,
      };
    }

    const dashboard = computeManufacturerAnalytics(
      {
        requirements: reqRes.error ? [] : (reqRes.data ?? []),
        purchaseOrders: poRes.data ?? [],
        materialReceipts: receiptsRes.error ? [] : (receiptsRes.data ?? []),
        inventoryLots: invRes.data ?? [],
        rawLedger: ledgerRes.error ? [] : (ledgerRes.data ?? []),
        productionBatches: batchesRes.data ?? [],
        preservationRecords: presRes.error ? [] : (presRes.data ?? []),
        finishedLots: finRes.data ?? [],
        customerProducts: productsRes.data ?? [],
        now: new Date(),
      },
      dateRange
    );

    return { ok: true, dashboard, source: 'supabase-direct' };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Unable to load Manufacturer analytics from Supabase.',
    };
  }
}
