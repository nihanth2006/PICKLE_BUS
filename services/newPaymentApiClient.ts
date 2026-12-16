export interface PaymentEndpointResolutionInput {
  platformOS: string;
  supabaseUrl?: string | null;
  supabaseAnonKey?: string | null;
}

export interface ResolvedPaymentEndpoints {
  mode: 'supabase-edge';
  createOrderUrl: string;
  verifyPaymentUrl: string;
  checkStatusUrl: string;
  extraHeaders: Record<string, string>;
}

/**
 * Resolves all Razorpay customer payment endpoints exclusively to Supabase Edge Functions.
 * Express `/api/razorpay/*` endpoints have been retired.
 */
export function resolvePaymentEndpointUrls(
  input: PaymentEndpointResolutionInput
): ResolvedPaymentEndpoints {
  const cleanSupabaseUrl =
    typeof input.supabaseUrl === 'string' ? input.supabaseUrl.trim().replace(/\/+$/, '') : '';
  const cleanAnonKey =
    typeof input.supabaseAnonKey === 'string' ? input.supabaseAnonKey.trim() : '';

  if (cleanSupabaseUrl.startsWith('http://') || cleanSupabaseUrl.startsWith('https://')) {
    return {
      mode: 'supabase-edge',
      createOrderUrl: `${cleanSupabaseUrl}/functions/v1/create-payment-order`,
      verifyPaymentUrl: `${cleanSupabaseUrl}/functions/v1/verify-payment`,
      checkStatusUrl: `${cleanSupabaseUrl}/functions/v1/check-payment-status`,
      extraHeaders: cleanAnonKey ? { apikey: cleanAnonKey } : {},
    };
  }

  throw new Error(
    'Supabase URL is not configured (EXPO_PUBLIC_SUPABASE_URL). Razorpay Edge Functions require a configured Supabase project.'
  );
}

/**
 * Invokes a Supabase Edge Function via the authenticated Supabase client (`supabase.functions.invoke`),
 * automatically extracting structured JSON error payloads from non-2xx Edge Function responses.
 */
export async function invokeRazorpayEdgeFunction<T extends Record<string, any>>(
  functionName: string,
  body?: Record<string, any>
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { supabase } = await import('@/lib/supabase');
  if (!supabase) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: 'Supabase client is not configured.',
    };
  }

  const { data, error } = await supabase.functions.invoke(functionName, {
    body: body ?? {},
  });

  if (!error) {
    const payload = (data && typeof data === 'object' ? data : {}) as T;
    if (payload.ok === false) {
      return {
        ok: false,
        status: 400,
        data: payload,
        error: typeof payload.error === 'string' ? payload.error : 'Edge Function returned an error.',
      };
    }
    return { ok: true, status: 200, data: payload };
  }

  // Extract JSON error body from FunctionsHttpError context if present
  let parsedBody: any = null;
  let status = 500;
  const ctx = (error as any)?.context;
  if (ctx && typeof ctx.status === 'number') {
    status = ctx.status;
  }
  if (ctx && typeof ctx.json === 'function') {
    try {
      parsedBody = await ctx.json();
    } catch {
      parsedBody = null;
    }
  }

  const errorMessage =
    (parsedBody && typeof parsedBody.error === 'string' && parsedBody.error) ||
    (error as any)?.message ||
    `Edge Function ${functionName} failed.`;

  return {
    ok: false,
    status,
    data: parsedBody as T | null,
    error: errorMessage,
  };
}
