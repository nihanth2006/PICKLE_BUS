import { supabase } from '@/lib/supabase';
import type { ReturnRequest } from '@/types';

function resolveApiUrl(path: string): string {
  const configured = (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (configured) return `${configured}${path}`;
  return path;
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) return null;
  return data.session.access_token;
}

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

/**
 * Fetches the authenticated customer's persisted return & refund tickets from the server.
 */
export async function fetchCustomerReturnsApi(): Promise<ReturnRequest[]> {
  const token = await getAccessToken();
  if (!token) return [];

  const res = await fetch(resolveApiUrl('/api/customer-returns'), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.ok || !Array.isArray(payload.returns)) {
    throw new Error(payload?.error || `Unable to load return requests (${res.status}).`);
  }
  return payload.returns as ReturnRequest[];
}

/**
 * Submits a validated Return & Refund ticket linked to an order owned by the authenticated customer.
 * Enforces server-side order ownership, delivered eligibility, and duplicate prevention.
 */
export async function submitCustomerReturnApi(
  payload: SubmitCustomerReturnPayload
): Promise<SubmitCustomerReturnResult> {
  const token = await getAccessToken();
  if (!token) {
    return { ok: false, error: 'Please sign in to submit a return or refund ticket.' };
  }

  try {
    const res = await fetch(resolveApiUrl('/api/customer-returns'), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `Unable to submit return request (${res.status}).`,
        duplicate: res.status === 409 || Boolean(data?.duplicate),
      };
    }

    return {
      ok: true,
      returnRequest: data.returnRequest as ReturnRequest,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Network error while submitting your return request. Your form details were preserved.',
    };
  }
}
