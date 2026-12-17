import { createClient, SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

export function resolveCorsHeaders(req?: Request): Record<string, string> {
  const configuredRaw =
    typeof Deno !== "undefined" ? normalizeSecretEnvValue(Deno.env.get("ALLOWED_ORIGINS")) : "";
  if (!configuredRaw) {
    return corsHeaders;
  }

  const allowedOrigins = configuredRaw
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (allowedOrigins.length === 0) {
    return corsHeaders;
  }

  const requestOrigin = (req?.headers.get("Origin") ?? "").trim().replace(/\/+$/, "");
  if (!requestOrigin) {
    // Native iOS/Android clients do not send a browser Origin header
    return {
      "Access-Control-Allow-Headers": corsHeaders["Access-Control-Allow-Headers"],
      "Access-Control-Allow-Methods": corsHeaders["Access-Control-Allow-Methods"],
      Vary: "Origin",
    };
  }

  if (allowedOrigins.includes(requestOrigin)) {
    return {
      "Access-Control-Allow-Origin": requestOrigin,
      "Access-Control-Allow-Headers": corsHeaders["Access-Control-Allow-Headers"],
      "Access-Control-Allow-Methods": corsHeaders["Access-Control-Allow-Methods"],
      Vary: "Origin",
    };
  }

  // Reject disallowed browser origin by omitting Access-Control-Allow-Origin
  return {
    "Access-Control-Allow-Headers": corsHeaders["Access-Control-Allow-Headers"],
    "Access-Control-Allow-Methods": corsHeaders["Access-Control-Allow-Methods"],
    Vary: "Origin",
  };
}

export function handleCors(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: resolveCorsHeaders(req) });
  }
  return null;
}

export function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  req?: Request
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...resolveCorsHeaders(req),
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

export function binaryResponse(
  bytes: Uint8Array,
  contentType: string,
  extraHeaders?: Record<string, string>,
  status = 200,
  req?: Request
): Response {
  return new Response(bytes, {
    status,
    headers: {
      ...resolveCorsHeaders(req),
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...(extraHeaders ?? {}),
    },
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

export function getSupabaseAdminClient(): SupabaseClient | null {
  const supabaseUrl = normalizeSecretEnvValue(Deno.env.get("SUPABASE_URL"));
  const supabaseServiceKey = normalizeSecretEnvValue(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  if (!supabaseUrl || !supabaseServiceKey) return null;
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getSupabaseAnonClient(): SupabaseClient | null {
  const supabaseUrl = normalizeSecretEnvValue(Deno.env.get("SUPABASE_URL"));
  const supabaseAnonKey = normalizeSecretEnvValue(Deno.env.get("SUPABASE_ANON_KEY"));
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function extractBearerToken(req: Request): string {
  const authHeader = req.headers.get("Authorization") ?? "";
  return authHeader.replace(/^Bearer\s+/i, "").trim();
}

export async function authenticateRequestUser(
  req: Request
): Promise<
  | { ok: true; user: User; token: string; supabaseAdmin: SupabaseClient }
  | { ok: false; response: Response }
> {
  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Supabase service environment is not configured." },
        503
      ),
    };
  }

  const token = extractBearerToken(req);
  if (!token) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Authenticated session token required." },
        401
      ),
    };
  }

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

  return { ok: true, user: data.user, token, supabaseAdmin };
}

export async function isCallerSuperAdmin(
  supabaseAdmin: SupabaseClient,
  userId: string
): Promise<boolean> {
  const [adminRow, roleRow, profRow] = await Promise.all([
    supabaseAdmin.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle(),
    supabaseAdmin
      .from("platform_user_roles")
      .select("role_id")
      .eq("user_id", userId)
      .eq("role_id", "super_admin")
      .maybeSingle(),
    supabaseAdmin.from("customer_profiles").select("role").eq("id", userId).maybeSingle(),
  ]);
  return Boolean(
    adminRow.data?.user_id ||
      roleRow.data?.role_id ||
      String(profRow.data?.role ?? "").toLowerCase() === "admin"
  );
}

export async function requireSuperAdmin(
  req: Request
): Promise<
  | { ok: true; user: User; token: string; supabaseAdmin: SupabaseClient }
  | { ok: false; response: Response }
> {
  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth;

  const superAdmin = await isCallerSuperAdmin(auth.supabaseAdmin, auth.user.id);
  if (!superAdmin) {
    return {
      ok: false,
      response: jsonResponse(
        { ok: false, error: "Super Admin permissions required." },
        403
      ),
    };
  }
  return auth;
}

export interface ActorContext {
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  isVerificationAdmin: boolean;
  isManufacturer: boolean;
  manufacturerApproved: boolean;
  manufacturerStatus: string | null;
  manufacturerBusinessName: string;
  isSupplier: boolean;
  supplierBusinessName: string;
  roles: string[];
}

export async function resolveActorContext(
  supabaseAdmin: SupabaseClient,
  user: User
): Promise<ActorContext> {
  const uid = user.id;
  const [
    isSuperAdmin,
    rolesRes,
    profRes,
    mfgByIdRes,
    suppByIdRes,
  ] = await Promise.all([
    isCallerSuperAdmin(supabaseAdmin, uid),
    supabaseAdmin.from("platform_user_roles").select("role_id").eq("user_id", uid),
    supabaseAdmin
      .from("customer_profiles")
      .select("id, full_name, role, email")
      .eq("id", uid)
      .maybeSingle(),
    supabaseAdmin
      .from("manufacturer_profiles")
      .select("*")
      .eq("id", uid)
      .maybeSingle(),
    supabaseAdmin
      .from("supplier_profiles")
      .select("*")
      .eq("id", uid)
      .maybeSingle(),
  ]);

  const roleSet = new Set<string>();
  for (const r of rolesRes.data ?? []) {
    if (r?.role_id) roleSet.add(String(r.role_id));
  }
  if (profRes.data?.role) {
    roleSet.add(String(profRes.data.role));
  }
  if (isSuperAdmin) {
    roleSet.add("super_admin");
  }

  let mfgRow = (mfgByIdRes.data as Record<string, any> | null) ?? null;
  if (!mfgRow) {
    const mfgByUserRes = await supabaseAdmin
      .from("manufacturer_profiles")
      .select("*")
      .eq("user_id", uid)
      .maybeSingle();
    if (!mfgByUserRes.error && mfgByUserRes.data) {
      mfgRow = mfgByUserRes.data as Record<string, any>;
    }
  }
  const suppRow = (suppByIdRes.data as Record<string, any> | null) ?? null;

  const isVerificationAdmin =
    roleSet.has("verification_admin") || roleSet.has("manufacturer_verification_admin");

  const mfgStatus = mfgRow?.status ? String(mfgRow.status) : null;
  const normalizedMfgStatus = (mfgStatus ?? "").trim().toLowerCase();
  const mfgSuspendedOrRejected =
    normalizedMfgStatus === "suspended" || normalizedMfgStatus === "rejected";
  const isManufacturer =
    Boolean(mfgRow) || roleSet.has("manufacturer") || isSuperAdmin;
  const manufacturerApproved =
    isSuperAdmin ||
    (!mfgSuspendedOrRejected &&
      (mfgRow
        ? normalizedMfgStatus === "approved"
        : roleSet.has("manufacturer")));

  const suppStatus = String(suppRow?.verification_status ?? suppRow?.status ?? "").trim().toLowerCase();
  const suppSuspended = suppStatus === "suspended" || suppStatus === "rejected";
  const isSupplier =
    !suppSuspended &&
    (Boolean(suppRow) || roleSet.has("supplier") || roleSet.has("fpo"));

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName = String(
    profRes.data?.full_name ||
      meta.full_name ||
      meta.name ||
      user.email?.split("@")[0] ||
      "User"
  ).trim();

  return {
    userId: uid,
    email: String(user.email ?? profRes.data?.email ?? "").trim(),
    fullName,
    isSuperAdmin,
    isVerificationAdmin,
    isManufacturer,
    manufacturerApproved,
    manufacturerStatus: mfgStatus,
    manufacturerBusinessName: String(
      mfgRow?.company_name || mfgRow?.business_name || fullName || "PicklePro Manufacturer"
    ).trim(),
    isSupplier,
    supplierBusinessName: String(
      suppRow?.organization_name || suppRow?.org_name || suppRow?.business_name || fullName || "Verified Supplier"
    ).trim(),
    roles: Array.from(roleSet),
  };
}

export async function requireApprovedManufacturerOrAdmin(
  req: Request
): Promise<
  | { ok: true; user: User; token: string; supabaseAdmin: SupabaseClient; actor: ActorContext }
  | { ok: false; response: Response }
> {
  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth;

  const actor = await resolveActorContext(auth.supabaseAdmin, auth.user);
  if (!actor.isSuperAdmin && !actor.manufacturerApproved) {
    const reason =
      actor.manufacturerStatus && actor.manufacturerStatus.toLowerCase() !== "approved"
        ? `Manufacturer account status (${actor.manufacturerStatus}) is not approved.`
        : "Approved Manufacturer account required.";
    return {
      ok: false,
      response: jsonResponse({ ok: false, error: reason }, 403),
    };
  }

  return { ...auth, actor };
}

export async function parseJsonBody<T = Record<string, any>>(req: Request): Promise<T> {
  try {
    const text = await req.text();
    if (!text.trim()) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return {} as T;
  }
}

export function isIgnorableSchemaError(err: { message?: string; code?: string } | null | undefined): boolean {
  const code = String(err?.code ?? "");
  const msg = String(err?.message ?? "").toLowerCase();
  return (
    code === "42883" ||
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the") ||
    msg.includes("schema cache")
  );
}

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
