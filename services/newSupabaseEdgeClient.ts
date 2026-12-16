import { supabase, isSupabaseConfigured } from '@/lib/supabase';

export interface EdgeInvokeResult<T = Record<string, any>> {
  ok: boolean;
  data?: T;
  error?: string;
  status?: number;
}

/**
 * Returns true ONLY when a Supabase Edge Function is not deployed (404),
 * unreachable at the network/CORS layer (status 0 / FunctionsFetchError),
 * or temporarily unavailable (502/503). Never returns true for 400/401/403/409
 * business or authorization rejections.
 */
export function isEdgeFunctionUnavailable(res: {
  ok?: boolean;
  status?: number;
  error?: string;
}): boolean {
  if (res.ok) return false;
  if (res.status === 404 || res.status === 0 || res.status === 502 || res.status === 503) {
    return true;
  }
  const msg = String(res.error ?? '').toLowerCase();
  return (
    msg.includes('failed to send a request to the edge function') ||
    msg.includes('functionsfetcherror') ||
    msg.includes('requested function was not found') ||
    msg.includes('edge function not found') ||
    (res.status === 500 && msg.includes('failed to fetch'))
  );
}

export function getSupabaseProjectUrl(): string {
  const envUrl =
    (typeof process !== 'undefined' &&
      (process.env?.EXPO_PUBLIC_SUPABASE_URL || process.env?.NEXT_PUBLIC_SUPABASE_URL)) ||
    '';
  return String(envUrl).trim().replace(/\/+$/, '');
}

export function getSupabaseFunctionsBaseUrl(): string {
  const base = getSupabaseProjectUrl();
  return base ? `${base}/functions/v1` : '';
}

export function getSupabaseAnonKey(): string {
  const envKey =
    (typeof process !== 'undefined' &&
      (process.env?.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
        process.env?.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env?.NEXT_PUBLIC_SUPABASE_ANON_KEY)) ||
    '';
  return String(envKey).trim();
}

export async function getActiveSupabaseAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token ?? null;
  } catch {
    return null;
  }
}

export async function extractEdgeErrorMessage(
  err: any,
  fallback = 'Supabase Edge Function request failed.'
): Promise<{ message: string; status?: number; payload?: Record<string, any> }> {
  let status: number | undefined =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.context?.status === 'number'
      ? err.context.status
      : undefined;

  if (err?.context && typeof err.context.json === 'function') {
    try {
      const cloned = typeof err.context.clone === 'function' ? err.context.clone() : err.context;
      const body = await cloned.json();
      if (body && typeof body === 'object') {
        const msg = body.error || body.message || err?.message || fallback;
        return { message: String(msg), status, payload: body };
      }
    } catch {
      // Ignore JSON parsing failure on non-JSON error body
    }
  }

  if (err?.context && typeof err.context.text === 'function') {
    try {
      const cloned = typeof err.context.clone === 'function' ? err.context.clone() : err.context;
      const text = await cloned.text();
      if (text) {
        try {
          const parsed = JSON.parse(text);
          if (parsed?.error || parsed?.message) {
            return { message: String(parsed.error || parsed.message), status, payload: parsed };
          }
        } catch {
          return { message: text.slice(0, 300), status };
        }
      }
    } catch {
      // Ignore text read error
    }
  }

  return {
    message: String(err?.message || fallback),
    status,
  };
}

/**
 * Primary unified client for invoking PicklePro Supabase Edge Functions.
 * Uses `supabase.functions.invoke()` so the active Supabase Auth JWT is
 * automatically verified by Supabase Edge runtime.
 */
export async function invokeSupabaseEdgeFunction<T = Record<string, any>>(
  functionName: string,
  body: Record<string, any> = {},
  options: { requireAuth?: boolean; headers?: Record<string, string> } = {}
): Promise<EdgeInvokeResult<T>> {
  if (!supabase || !isSupabaseConfigured()) {
    return {
      ok: false,
      status: 503,
      error: 'Supabase client is not configured.',
    };
  }

  const requireAuth = options.requireAuth !== false;
  const token = await getActiveSupabaseAccessToken();
  if (requireAuth && !token) {
    return {
      ok: false,
      status: 401,
      error: 'Please sign in with an active Supabase session.',
    };
  }

  try {
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const { data, error } = await supabase.functions.invoke(functionName, {
      body,
      headers,
    });

    if (error) {
      const parsed = await extractEdgeErrorMessage(error, `Edge Function ${functionName} failed.`);
      return {
        ok: false,
        status: parsed.status ?? 500,
        error: parsed.message,
        data: parsed.payload as T | undefined,
      };
    }

    if (data && typeof data === 'object' && 'ok' in data && (data as any).ok === false) {
      return {
        ok: false,
        status: 400,
        error: String((data as any).error || `Edge Function ${functionName} returned an error.`),
        data: data as T,
      };
    }

    return {
      ok: true,
      status: 200,
      data: (data ?? {}) as T,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: String(err?.message || `Network error invoking ${functionName}.`),
    };
  }
}

/**
 * Binary transport helper for Supabase Edge Functions (raw file uploads & PDF downloads).
 * Calls `${EXPO_PUBLIC_SUPABASE_URL}/functions/v1/${functionName}` directly with Supabase JWT.
 */
export async function fetchSupabaseEdgeBinary(
  functionName: string,
  options: {
    method?: 'GET' | 'POST';
    queryParams?: Record<string, string>;
    body?: Blob | ArrayBuffer | Uint8Array;
    contentType?: string;
    requireAuth?: boolean;
  } = {}
): Promise<{ ok: boolean; response?: Response; status: number; error?: string }> {
  const requireAuth = options.requireAuth !== false;
  const token = await getActiveSupabaseAccessToken();
  if (requireAuth && !token) {
    return {
      ok: false,
      status: 401,
      error: 'Please sign in with an active Supabase session.',
    };
  }

  const baseUrl = getSupabaseFunctionsBaseUrl();
  const qs = options.queryParams ? new URLSearchParams(options.queryParams).toString() : '';
  const url = `${baseUrl}/${encodeURIComponent(functionName)}${qs ? `?${qs}` : ''}`;

  const headers: Record<string, string> = {
    apikey: getSupabaseAnonKey(),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.contentType) {
    headers['Content-Type'] = options.contentType;
  }

  try {
    const resp = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body as BodyInit | undefined,
    });
    if (!resp.ok) {
      let errMsg = `Request failed (${resp.status})`;
      try {
        const json = await resp.clone().json();
        if (json?.error) errMsg = String(json.error);
      } catch {
        // Non-JSON error body
      }
      return { ok: false, response: resp, status: resp.status, error: errMsg };
    }
    return { ok: true, response: resp, status: resp.status };
  } catch (err: any) {
    return {
      ok: false,
      status: 0,
      error: String(err?.message || `Network error calling ${functionName}.`),
    };
  }
}
