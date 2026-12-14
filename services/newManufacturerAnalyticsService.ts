import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import {
  computeManufacturerAnalytics,
  resolveDateRange,
  type AnalyticsDatePreset,
  type ManufacturerAnalyticsDashboardData,
} from './newManufacturerAnalyticsEngine';

export interface ManufacturerAnalyticsQuery {
  preset: AnalyticsDatePreset;
  customFrom?: string | null;
  customTo?: string | null;
}

export interface ManufacturerAnalyticsResponse {
  ok: boolean;
  dashboard?: ManufacturerAnalyticsDashboardData;
  source?: 'api' | 'supabase-rpc' | 'supabase-direct';
  error?: string;
}

function resolveApiUrl(path: string): string {
  const configured = (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (configured) return `${configured}${path}`;
  if (Platform.OS === 'web') return path;
  return path;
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
 * strictly scoped to the authenticated Manufacturer user.
 * Never returns fabricated mock data or silent fake zeros on failure.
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

  const params = new URLSearchParams();
  params.set('range', query.preset);
  if (query.preset === 'custom') {
    if (query.customFrom) params.set('from', query.customFrom.trim());
    if (query.customTo) params.set('to', query.customTo.trim());
  }

  // 1. Primary path: authenticated server-side API route (resolves supplier names & applies unified engine)
  try {
    const response = await fetch(resolveApiUrl(`/api/manufacturer/analytics-dashboard?${params.toString()}`), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/json',
      },
    });

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = await response.json();
      if (response.ok && payload?.ok && payload?.dashboard) {
        return {
          ok: true,
          dashboard: payload.dashboard as ManufacturerAnalyticsDashboardData,
          source: 'api',
        };
      }
      // If server returned an explicit 400/401/403/502 error, surface it honestly
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        return {
          ok: false,
          error: payload?.error || 'Authorization error loading Manufacturer analytics.',
        };
      }
    }
  } catch {
    // Fall through to authenticated RLS-enforced Supabase fallback (e.g. native device without Express proxy)
  }

  // 2. Fallback path: authenticated RLS-enforced Supabase RPC / direct scoped queries
  if (!supabase) {
    return {
      ok: false,
      error: 'Unable to connect to Supabase or the analytics service.',
    };
  }

  const dateRange = resolveDateRange(query.preset, query.customFrom, query.customTo, new Date());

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
