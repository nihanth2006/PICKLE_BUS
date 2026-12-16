import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { ReturnRequest } from '@/types';
import {
  getActiveSupabaseAccessToken,
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';

export interface SubmitCustomerReturnPayload {
  orderId: string;
  orderNumber?: string;
  productName: string;
  reason: string;
  notes: string;
  image?: string | null;
}

export interface SubmitCustomerReturnResult {
  ok: boolean;
  returnRequest?: ReturnRequest;
  error?: string;
  duplicate?: boolean;
}

function mapCustomerReturnRow(row: any): ReturnRequest {
  return {
    id: String(row.id),
    orderId: String(row.order_id ?? ''),
    productName: String(row.product_name ?? 'Pickle Order Item'),
    reason: String(row.reason ?? ''),
    notes: String(row.notes ?? ''),
    status: String(row.status ?? 'PENDING') as ReturnRequest['status'],
    createdAt: String(row.created_at ?? new Date().toISOString()),
    image: row.image ? String(row.image) : undefined,
  };
}

/**
 * Fetches the authenticated customer's persisted return & refund tickets via Supabase Edge Function,
 * with strict RLS-protected direct Supabase PostgreSQL fallback if the Edge Function is not yet deployed.
 */
export async function fetchCustomerReturnsApi(): Promise<ReturnRequest[]> {
  const token = await getActiveSupabaseAccessToken();
  if (!token) return [];

  const res = await invokeSupabaseEdgeFunction<{ ok: boolean; returns?: ReturnRequest[] }>(
    'new-customer-returns',
    { action: 'list' }
  );
  if (res.ok && Array.isArray(res.data?.returns)) {
    return res.data.returns;
  }

  if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) return [];

    const { data, error } = await supabase
      .from('customer_returns')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Unable to load return requests.');
    }
    return (data ?? []).map(mapCustomerReturnRow);
  }

  throw new Error(res.error || 'Unable to load return requests.');
}

/**
 * Submits a validated Return & Refund ticket linked to an order owned by the authenticated customer.
 * Enforces order ownership, delivered eligibility, and duplicate prevention via Supabase Edge Function
 * with strict RLS-protected direct Supabase fallback when the Edge Function is undeployed.
 */
export async function submitCustomerReturnApi(
  payload: SubmitCustomerReturnPayload
): Promise<SubmitCustomerReturnResult> {
  const token = await getActiveSupabaseAccessToken();
  if (!token) {
    return { ok: false, error: 'Please sign in to submit a return or refund ticket.' };
  }

  const orderId = String(payload.orderId ?? '').trim();
  const productName = String(payload.productName ?? '').trim();
  const reason = String(payload.reason ?? '').trim();
  const notes = String(payload.notes ?? '').trim();

  if (!orderId || !productName || !reason) {
    return { ok: false, error: 'Order, product, and return reason are required.' };
  }

  const res = await invokeSupabaseEdgeFunction<{
    ok: boolean;
    returnRequest?: ReturnRequest;
    duplicate?: boolean;
    error?: string;
  }>('new-customer-returns', {
    action: 'create',
    ...payload,
  });

  if (res.ok && res.data?.returnRequest) {
    return {
      ok: true,
      returnRequest: res.data.returnRequest,
    };
  }

  if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      return { ok: false, error: 'Please sign in to submit a return or refund ticket.' };
    }

    // 1. Verify order ownership and delivered eligibility under RLS
    const { data: orderRow, error: orderErr } = await supabase
      .from('customer_orders')
      .select('id, user_id, status')
      .eq('id', orderId)
      .eq('user_id', userId)
      .maybeSingle();

    if (orderErr) {
      return { ok: false, error: orderErr.message || 'Unable to verify order ownership.' };
    }
    if (!orderRow) {
      return { ok: false, error: 'Order not found for your account.' };
    }
    const normalizedStatus = String(orderRow.status ?? '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_');
    if (normalizedStatus !== 'DELIVERED' && normalizedStatus !== 'RETURN_REQUESTED') {
      return {
        ok: false,
        error: 'Return requests can only be submitted for delivered orders.',
      };
    }

    // 2. Duplicate prevention check for same order + product
    const { data: existing } = await supabase
      .from('customer_returns')
      .select('id, status')
      .eq('user_id', userId)
      .eq('order_id', orderId)
      .ilike('product_name', productName)
      .limit(1);

    if (existing && existing.length > 0) {
      return {
        ok: false,
        duplicate: true,
        error: `A return ticket (${existing[0].id}) already exists for "${productName}" in order #${orderId}.`,
      };
    }

    const returnId = `RET-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const nowIso = new Date().toISOString();

    const { data: created, error: insErr } = await supabase
      .from('customer_returns')
      .insert({
        id: returnId,
        user_id: userId,
        order_id: orderId,
        product_name: productName,
        reason,
        notes,
        status: 'PENDING',
        created_at: nowIso,
      })
      .select('*')
      .single();

    if (insErr || !created) {
      return {
        ok: false,
        error: insErr?.message || 'Unable to save return request.',
      };
    }

    return {
      ok: true,
      returnRequest: mapCustomerReturnRow(created),
    };
  }

  return {
    ok: false,
    error: res.error || 'Unable to submit return request.',
    duplicate: res.status === 409 || Boolean(res.data?.duplicate),
  };
}
