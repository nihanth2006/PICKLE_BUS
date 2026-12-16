import { createClient, SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

export function handleCors(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  return null;
}

export function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function normalizeSecretEnvValue(raw: string | undefined | null): string {
  if (typeof raw !== "string") return "";
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function isPlaceholderSecret(value: string): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes("placeholder") ||
    lower.includes("your_razorpay") ||
    lower.includes("replace_me") ||
    lower === "rzp_test_demo123"
  );
}

export interface RazorpaySecretsResult {
  ok: true;
  keyId: string;
  keySecret: string;
  mode: "test" | "live";
  basicAuthHeader: string;
}

export interface RazorpaySecretsError {
  ok: false;
  error: string;
  mode: "unconfigured";
}

export function resolveRazorpaySecrets(): RazorpaySecretsResult | RazorpaySecretsError {
  const rawKeyId = normalizeSecretEnvValue(Deno.env.get("RAZORPAY_KEY_ID"));
  const rawKeySecret = normalizeSecretEnvValue(Deno.env.get("RAZORPAY_KEY_SECRET"));

  const keyId = isPlaceholderSecret(rawKeyId) ? "" : rawKeyId;
  const keySecret = isPlaceholderSecret(rawKeySecret) ? "" : rawKeySecret;

  if (!keyId || keyId.length < 10 || !keyId.startsWith("rzp_") || !keySecret || keySecret.length < 10) {
    return {
      ok: false,
      mode: "unconfigured",
      error:
        "Razorpay server credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured in Supabase Edge Function Secrets.",
    };
  }

  const mode: "test" | "live" = keyId.startsWith("rzp_live_") ? "live" : "test";
  const basicAuthHeader = `Basic ${btoa(`${keyId}:${keySecret}`)}`;
  return {
    ok: true,
    keyId,
    keySecret,
    mode,
    basicAuthHeader,
  };
}

export async function authenticateRequestUser(
  req: Request
): Promise<
  | { ok: true; user: User; supabaseAdmin: SupabaseClient }
  | { ok: false; response: Response }
> {
  const supabaseUrl = normalizeSecretEnvValue(Deno.env.get("SUPABASE_URL"));
  const supabaseServiceKey = normalizeSecretEnvValue(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));

  if (!supabaseUrl || !supabaseServiceKey) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Supabase service environment is not configured." },
        503
      ),
    };
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Missing Authorization Bearer token." },
        401
      ),
    };
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Invalid or expired authentication session." },
        401
      ),
    };
  }

  return { ok: true, user: data.user, supabaseAdmin };
}

export async function verifyRazorpaySignatureHmac(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): Promise<boolean> {
  const orderId = String(params.razorpayOrderId ?? "").trim();
  const paymentId = String(params.razorpayPaymentId ?? "").trim();
  const signature = String(params.razorpaySignature ?? "").trim();
  const secret = normalizeSecretEnvValue(params.keySecret);

  if (!orderId || !paymentId || !signature || !secret) {
    return false;
  }

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(`${orderId}|${paymentId}`));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  if (expectedHex.length !== signature.length || expectedHex.length === 0) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    diff |= expectedHex.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return diff === 0;
}

export async function rzpCreateOrder(
  creds: RazorpaySecretsResult,
  payload: {
    amountPaise: number;
    currency?: string;
    receipt: string;
    notes: Record<string, string>;
  }
): Promise<{ ok: true; order: any } | { ok: false; status: number; error: string }> {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: creds.basicAuthHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: payload.amountPaise,
      currency: payload.currency || "INR",
      receipt: payload.receipt.slice(0, 40),
      notes: payload.notes,
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    const msg =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay Orders API returned HTTP ${res.status}.`;
    return { ok: false, status: res.status === 401 ? 502 : 400, error: msg };
  }
  return { ok: true, order: data };
}

export async function rzpFetchPayment(
  creds: RazorpaySecretsResult,
  paymentId: string
): Promise<{ ok: true; payment: any } | { ok: false; status: number; error: string }> {
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId.trim())}`,
    {
      method: "GET",
      headers: { Authorization: creds.basicAuthHeader },
    }
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    const msg =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay Payments API returned HTTP ${res.status}.`;
    return { ok: false, status: res.status === 401 ? 502 : 400, error: msg };
  }
  return { ok: true, payment: data };
}

export async function rzpFetchOrder(
  creds: RazorpaySecretsResult,
  razorpayOrderId: string
): Promise<{ ok: true; order: any } | { ok: false; status: number; error: string }> {
  const res = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId.trim())}`,
    {
      method: "GET",
      headers: { Authorization: creds.basicAuthHeader },
    }
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    const msg =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay Orders API returned HTTP ${res.status}.`;
    return { ok: false, status: res.status === 401 ? 502 : 400, error: msg };
  }
  return { ok: true, order: data };
}

export async function rzpFetchOrderPayments(
  creds: RazorpaySecretsResult,
  razorpayOrderId: string
): Promise<{ ok: true; payments: any[] } | { ok: false; status: number; error: string }> {
  const res = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId.trim())}/payments`,
    {
      method: "GET",
      headers: { Authorization: creds.basicAuthHeader },
    }
  );
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.items)) {
    const msg =
      data?.error?.description ||
      data?.error?.reason ||
      `Razorpay Order Payments API returned HTTP ${res.status}.`;
    return { ok: false, status: res.status === 401 ? 502 : 400, error: msg };
  }
  return { ok: true, payments: data.items };
}

export async function rzpCreateLiveQrCode(
  creds: RazorpaySecretsResult,
  payload: {
    name: string;
    amountPaise: number;
    description: string;
    closeByEpochSec: number;
    notes: Record<string, string>;
  }
): Promise<{ qrCodeId: string; qrImageUrl: string } | null> {
  if (creds.mode !== "live") return null;
  try {
    const res = await fetch("https://api.razorpay.com/v1/payments/qr_codes", {
      method: "POST",
      headers: {
        Authorization: creds.basicAuthHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "upi_qr",
        name: payload.name.slice(0, 60),
        usage: "single_use",
        fixed_amount: true,
        payment_amount: payload.amountPaise,
        description: payload.description.slice(0, 120),
        close_by: payload.closeByEpochSec,
        notes: payload.notes,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.id && data?.image_url) {
      return { qrCodeId: String(data.id), qrImageUrl: String(data.image_url) };
    }
  } catch {
    // QR creation is optional in Live Mode; Checkout SDK remains primary
  }
  return null;
}

export function formatInrAmount(amountInr: number): string {
  const n = Number(amountInr);
  if (!Number.isFinite(n)) return "₹0";
  const hasDecimals = Math.abs(n - Math.round(n)) > 0.001;
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function validateRupeesToPaise(rawAmount: unknown): {
  ok: boolean;
  amountInr?: number;
  amountPaise?: number;
  error?: string;
} {
  const cleaned =
    typeof rawAmount === "string" ? rawAmount.replace(/[₹,\s]/g, "").trim() : rawAmount;
  const numeric = Number(cleaned);

  if (
    cleaned === "" ||
    cleaned === null ||
    cleaned === undefined ||
    !Number.isFinite(numeric)
  ) {
    return { ok: false, error: "Please enter a valid numeric agreed amount in ₹ (INR)." };
  }
  if (numeric < 1) {
    return { ok: false, error: "Minimum Razorpay payment amount is ₹1." };
  }
  if (numeric > 50000000) {
    return { ok: false, error: "Agreed amount exceeds maximum single order limit (₹5,00,00,000)." };
  }
  const roundedPaise = Math.round(numeric * 100);
  if (Math.abs(numeric * 100 - roundedPaise) > 0.001) {
    return { ok: false, error: "Amount can have at most 2 decimal places (paise)." };
  }
  return {
    ok: true,
    amountInr: roundedPaise / 100,
    amountPaise: roundedPaise,
  };
}
