import { SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2";

export interface CustomerOrderItemInput {
  productId?: string;
  product_id?: string;
  name?: string;
  maker?: string;
  sizeLabel?: string;
  size_label?: string;
  unitPrice?: number;
  unit_price?: number;
  quantity?: number;
  image?: string;
}

export interface NormalizedCustomerOrderItem {
  productId: string;
  name: string;
  maker: string;
  sizeLabel: string;
  weightGrams: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image: string;
  manufacturerId: string | null;
  manufacturerProfileId?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  preservationRecordId?: string | null;
  itemStatus?: string;
}

export interface TrustedCustomerTotalsResult {
  ok: true;
  items: NormalizedCustomerOrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountInPaise: number;
}

export interface TrustedCustomerTotalsError {
  ok: false;
  status: number;
  code?: string;
  error: string;
  unavailableItems?: Array<{ productId: string; name: string; reason: string }>;
}

export function parseSizeWeightGrams(sizeLabel: string | undefined | null): number {
  const s = String(sizeLabel ?? "").trim().toLowerCase();
  if (!s) return 500;
  const kgMatch = s.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kgMatch) {
    return Math.max(1, Math.round(Number(kgMatch[1]) * 1000));
  }
  const gMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|grams?)/);
  if (gMatch) {
    return Math.max(1, Math.round(Number(gMatch[1])));
  }
  return 500;
}

export function formatWeightFromGrams(grams: number): string {
  const g = Math.max(0, Math.round(grams));
  if (g >= 1000) {
    const kg = g / 1000;
    return Number.isInteger(kg) ? `${kg} kg` : `${kg.toFixed(2).replace(/\.?0+$/, "")} kg`;
  }
  return `${g} g`;
}

export function generateInvoiceNumber(orderNumber: string): string {
  const clean = String(orderNumber || "ORD").replace(/[^A-Za-z0-9]/g, "").slice(-8).toUpperCase();
  return `INV-${new Date().getFullYear()}-${clean}`;
}

function roundKg(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function normalizeIsoDate(raw: unknown): string {
  if (!raw) return new Date().toISOString().split("T")[0];
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) return new Date().toISOString().split("T")[0];
  return d.toISOString().split("T")[0];
}

function isIgnorableSchemaErr(err: { message?: string; code?: string } | null | undefined): boolean {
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

export interface ResolvedManufacturerInfo {
  userId: string;
  profileId: string | null;
  businessName: string;
  address: string;
  contactPhone: string;
  contactEmail: string;
  gstin: string;
  fssai: string;
}

export async function loadApprovedManufacturerDirectory(
  supabaseAdmin: SupabaseClient
): Promise<{ byUserId: Map<string, ResolvedManufacturerInfo>; primary: ResolvedManufacturerInfo | null }> {
  const byUserId = new Map<string, ResolvedManufacturerInfo>();
  let primary: ResolvedManufacturerInfo | null = null;

  const [mfgRes, custProfRes, legacyProfRes] = await Promise.all([
    supabaseAdmin
      .from("manufacturer_profiles")
      .select("*")
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from("customer_profiles")
      .select("id, full_name, mobile, email, role")
      .eq("role", "manufacturer"),
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, phone, role")
      .eq("role", "manufacturer"),
  ]);

  const userProfileMap = new Map<string, { fullName?: string; phone?: string; email?: string }>();
  if (!custProfRes.error) {
    for (const cp of custProfRes.data ?? []) {
      if (cp?.id) {
        userProfileMap.set(String(cp.id), {
          fullName: cp.full_name ? String(cp.full_name) : undefined,
          phone: cp.mobile ? String(cp.mobile) : undefined,
          email: cp.email ? String(cp.email) : undefined,
        });
      }
    }
  }
  if (!legacyProfRes.error) {
    for (const up of legacyProfRes.data ?? []) {
      if (up?.id) {
        const existing = userProfileMap.get(String(up.id));
        userProfileMap.set(String(up.id), {
          fullName: existing?.fullName || (up.full_name ? String(up.full_name) : undefined),
          phone: existing?.phone || (up.phone ? String(up.phone) : undefined),
          email: existing?.email,
        });
      }
    }
  }

  for (const row of mfgRes.data ?? []) {
    // manufacturer_profiles PK is id (referencing auth.users(id)); some legacy views expose user_id
    const uid = String(row.user_id || row.id || "").trim();
    if (!uid) continue;
    const up = userProfileMap.get(uid);
    const addrParts = [
      row.business_address ?? row.address,
      row.city,
      row.state,
      row.pin_code ?? row.pincode,
    ]
      .map((p) => String(p ?? "").trim())
      .filter(Boolean);
    const info: ResolvedManufacturerInfo = {
      userId: uid,
      profileId: row.id ? String(row.id) : uid,
      businessName: String(
        row.company_name || row.business_name || up?.fullName || "MA INTI PACHALLU Partner"
      ).trim(),
      address: addrParts.join(", ") || "Authorized PicklePro Manufacturing Unit",
      contactPhone: String(row.mobile_number || row.phone || row.mobile || up?.phone || "").trim(),
      contactEmail: String(row.business_email || row.email || up?.email || "").trim(),
      gstin: String(row.gstin || row.gst_number || "").trim(),
      fssai: String(row.fssai_number || "").trim(),
    };
    byUserId.set(uid, info);
    if (!primary && String(row.status ?? "").toLowerCase() === "approved") {
      primary = info;
    }
  }

  if (!primary && byUserId.size > 0) {
    primary = Array.from(byUserId.values())[0];
  }

  if (!primary && userProfileMap.size > 0) {
    const [firstId, first] = Array.from(userProfileMap.entries())[0];
    const info: ResolvedManufacturerInfo = {
      userId: firstId,
      profileId: null,
      businessName: String(first.fullName || "MA INTI PACHALLU Partner"),
      address: "Authorized PicklePro Manufacturing Unit",
      contactPhone: String(first.phone || ""),
      contactEmail: String(first.email || ""),
      gstin: "",
      fssai: "",
    };
    byUserId.set(info.userId, info);
    primary = info;
  }

  return { byUserId, primary };
}

export async function resolveProductManufacturerAssignments(
  supabaseAdmin: SupabaseClient,
  productIds: string[]
): Promise<{
  productToMfg: Map<string, ResolvedManufacturerInfo>;
  directory: Map<string, ResolvedManufacturerInfo>;
  primaryMfg: ResolvedManufacturerInfo | null;
}> {
  const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
  const productToMfg = new Map<string, ResolvedManufacturerInfo>();
  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { productToMfg, directory: byUserId, primaryMfg: primary };
  }

  let prodRows: any[] = [];
  const prodRes = await supabaseAdmin
    .from("customer_products")
    .select("id, name, maker, manufacturer_id")
    .in("id", uniqueIds);
  if (!prodRes.error && prodRes.data) {
    prodRows = prodRes.data;
  } else {
    const fallbackProd = await supabaseAdmin
      .from("customer_products")
      .select("id, name, maker")
      .in("id", uniqueIds);
    prodRows = fallbackProd.data ?? [];
  }

  const lotOwnerByProduct = new Map<string, string>();
  const [lotRes, presRes, batchRes] = await Promise.all([
    supabaseAdmin
      .from("finished_inventory_lots")
      .select("product_id, owner_id, created_at")
      .in("product_id", uniqueIds)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("new_preservation_records")
      .select("product_id, manufacturer_id, created_at")
      .in("product_id", uniqueIds)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("production_batches")
      .select("product_id, owner_id, created_at")
      .in("product_id", uniqueIds)
      .order("created_at", { ascending: false }),
  ]);

  if (!lotRes.error && lotRes.data) {
    for (const lot of lotRes.data) {
      const pid = String(lot.product_id ?? "");
      const oid = String(lot.owner_id ?? "");
      if (pid && oid && !lotOwnerByProduct.has(pid)) {
        lotOwnerByProduct.set(pid, oid);
      }
    }
  }
  const presOwnerByProduct = new Map<string, string>();
  if (!presRes.error && presRes.data) {
    for (const pr of presRes.data) {
      const pid = String(pr.product_id ?? "");
      const oid = String(pr.manufacturer_id ?? "");
      if (pid && oid && !presOwnerByProduct.has(pid)) {
        presOwnerByProduct.set(pid, oid);
      }
    }
  }
  const batchOwnerByProduct = new Map<string, string>();
  if (!batchRes.error && batchRes.data) {
    for (const b of batchRes.data) {
      const pid = String(b.product_id ?? "");
      const oid = String(b.owner_id ?? "");
      if (pid && oid && !batchOwnerByProduct.has(pid)) {
        batchOwnerByProduct.set(pid, oid);
      }
    }
  }

  for (const pid of uniqueIds) {
    const row = prodRows.find((r) => String(r.id) === pid);
    const explicitMfgId = row?.manufacturer_id ? String(row.manufacturer_id) : "";
    if (explicitMfgId && byUserId.has(explicitMfgId)) {
      productToMfg.set(pid, byUserId.get(explicitMfgId)!);
      continue;
    }

    const lotOwnerId = lotOwnerByProduct.get(pid);
    if (lotOwnerId && byUserId.has(lotOwnerId)) {
      productToMfg.set(pid, byUserId.get(lotOwnerId)!);
      continue;
    }

    const presOwnerId = presOwnerByProduct.get(pid);
    if (presOwnerId && byUserId.has(presOwnerId)) {
      productToMfg.set(pid, byUserId.get(presOwnerId)!);
      continue;
    }

    const batchOwnerId = batchOwnerByProduct.get(pid);
    if (batchOwnerId && byUserId.has(batchOwnerId)) {
      productToMfg.set(pid, byUserId.get(batchOwnerId)!);
      continue;
    }

    const makerName = String(row?.maker ?? "").trim().toLowerCase();
    if (makerName) {
      const matched = Array.from(byUserId.values()).find(
        (m) =>
          m.businessName.toLowerCase().includes(makerName) ||
          makerName.includes(m.businessName.toLowerCase())
      );
      if (matched) {
        productToMfg.set(pid, matched);
        continue;
      }
    }

    if (primary) {
      productToMfg.set(pid, primary);
    }
  }

  return { productToMfg, directory: byUserId, primaryMfg: primary };
}

export async function resolveCustomerProfileSnapshot(
  supabaseAdmin: SupabaseClient,
  callerUser: User
): Promise<{ profileId: string | null; name: string; phone: string; email: string }> {
  const [custRes, legacyRes] = await Promise.all([
    supabaseAdmin
      .from("customer_profiles")
      .select("id, full_name, mobile, email")
      .eq("id", callerUser.id)
      .maybeSingle(),
    supabaseAdmin
      .from("profiles")
      .select("full_name, phone")
      .eq("id", callerUser.id)
      .maybeSingle(),
  ]);

  const prof = custRes.data || null;
  const leg = !legacyRes.error ? legacyRes.data : null;
  const meta = (callerUser.user_metadata ?? {}) as Record<string, any>;
  const name = String(
    prof?.full_name || leg?.full_name || meta.full_name || meta.name || callerUser.email?.split("@")[0] || "Customer"
  ).trim();
  const phone = String(prof?.mobile || leg?.phone || meta.mobile || meta.phone || callerUser.phone || "").trim();
  const email = String(callerUser.email || prof?.email || "").trim();
  return { profileId: prof?.id ? String(prof.id) : null, name, phone, email };
}

export async function insertOrderStatusHistory(
  supabaseAdmin: SupabaseClient,
  entry: {
    orderId: string;
    orderItemId?: string | null;
    previousStatus: string | null;
    newStatus: string;
    changedByUserId?: string | null;
    changedByRole: string;
    notes?: string;
    metadata?: Record<string, any>;
    changedAt?: string;
  }
): Promise<void> {
  try {
    const { error } = await supabaseAdmin.from("new_order_status_history").insert({
      order_id: entry.orderId,
      order_item_id: entry.orderItemId ?? null,
      previous_status: entry.previousStatus,
      new_status: entry.newStatus,
      changed_by_user_id: entry.changedByUserId ?? null,
      changed_by_role: entry.changedByRole,
      changed_at: entry.changedAt ?? new Date().toISOString(),
      notes: entry.notes ?? "",
      metadata: entry.metadata ?? {},
    });
    if (error && !isIgnorableSchemaErr(error)) {
      console.warn("[insertOrderStatusHistory] warning:", error.message);
    }
  } catch {
    // Non-fatal if migration not yet applied
  }
}

export async function upsertDeduplicatedNotification(
  supabaseAdmin: SupabaseClient,
  payload: {
    userId: string;
    role: string;
    icon: string;
    title: string;
    body: string;
    targetRoute: string;
    eventKey: string;
    orderId?: string | null;
    notificationType?: string;
  }
): Promise<void> {
  if (!payload.userId) return;
  const nowLabel = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload.eventKey));
  const hex = Array.from(new Uint8Array(digestBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 14);

  const fullRow: Record<string, any> = {
    id: `N-${hex}`,
    user_id: payload.userId,
    role: payload.role,
    icon: payload.icon,
    title: payload.title,
    body: payload.body,
    time_label: nowLabel,
    target_route: payload.targetRoute,
    unread: true,
    event_key: payload.eventKey,
    order_id: payload.orderId ?? null,
    notification_type: payload.notificationType ?? "ORDER_UPDATE",
  };

  const { error } = await supabaseAdmin
    .from("notifications")
    .upsert(fullRow, { onConflict: "id", ignoreDuplicates: true });
  if (error && isIgnorableSchemaErr(error)) {
    const {
      notification_type: _nt,
      order_id: _oid,
      event_key: _ek,
      ...legacyRow
    } = fullRow;
    const fb = await supabaseAdmin
      .from("notifications")
      .upsert(
        { ...legacyRow, event_key: payload.eventKey },
        { onConflict: "id", ignoreDuplicates: true }
      );
    if (fb.error && isIgnorableSchemaErr(fb.error)) {
      await supabaseAdmin.from("notifications").upsert(legacyRow, { onConflict: "id", ignoreDuplicates: true });
    }
  }
}

export async function computeTrustedCustomerTotals(
  supabaseAdmin: SupabaseClient,
  rawItems: CustomerOrderItemInput[],
  promoCode?: string | null
): Promise<TrustedCustomerTotalsResult | TrustedCustomerTotalsError> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, status: 400, error: "Your cart is empty." };
  }

  const productIds = Array.from(
    new Set(
      rawItems
        .map((i) => String(i?.productId ?? i?.product_id ?? "").trim())
        .filter(Boolean)
    )
  );

  if (productIds.length === 0) {
    return { ok: false, status: 400, error: "Cart items are missing valid product IDs." };
  }

  const { data: catalogRows } = await supabaseAdmin
    .from("customer_products")
    .select("*")
    .in("id", productIds);

  const catalogMap = new Map<string, any>();
  for (const row of catalogRows ?? []) {
    catalogMap.set(String(row.id), row);
  }

  const todayIso = new Date().toISOString().split("T")[0];
  const { data: lots } = await supabaseAdmin
    .from("finished_inventory_lots")
    .select("*")
    .in("product_id", productIds);

  const lotStatsByProduct = new Map<string, { hasLots: boolean; sellableJars: number }>();
  for (const lot of lots ?? []) {
    const pid = String(lot.product_id || "");
    if (!pid) continue;
    const entry = lotStatsByProduct.get(pid) || { hasLots: false, sellableJars: 0 };
    entry.hasLots = true;
    const published = lot.published_to_customer_shop !== false && lot.published_to_shop !== false;
    const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
    const releaseStr = String(lot.release_status ?? lot.status ?? "").toUpperCase();
    const released = !releaseStr || releaseStr === "RELEASED" || releaseStr === "PUBLISHED";
    if (published && notExpired && released) {
      const remaining = Math.max(
        0,
        Number(lot.accepted_jars || 0) - Number(lot.reserved_jars || 0) - Number(lot.sold_jars || 0)
      );
      entry.sellableJars += remaining;
    }
    lotStatsByProduct.set(pid, entry);
  }

  const { productToMfg, primaryMfg } = await resolveProductManufacturerAssignments(
    supabaseAdmin,
    productIds
  );

  const unavailableItems: Array<{ productId: string; name: string; reason: string }> = [];
  const requestedQtyByProduct = new Map<string, number>();

  let subtotal = 0;
  const items: NormalizedCustomerOrderItem[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const raw = rawItems[idx];
    const productId = String(raw.productId ?? raw.product_id ?? "").trim();
    if (!productId) {
      return {
        ok: false,
        status: 400,
        error: `Invalid cart item at position ${idx + 1}: missing product ID.`,
      };
    }

    const cat = catalogMap.get(productId);
    const assignedMfg = productToMfg.get(productId) || primaryMfg;
    const name = String(cat?.name || raw.name || "").trim() || `Pickle Jar #${idx + 1}`;
    const sizeLabel = String(raw.sizeLabel ?? raw.size_label ?? cat?.weight_label ?? "").trim() || "500 g";
    const weightGrams = parseSizeWeightGrams(sizeLabel);
    const quantity = Number(raw.quantity ?? 1);

    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
      return { ok: false, status: 400, error: `Invalid quantity for "${name}".` };
    }

    let unitPrice = Number(raw.unitPrice ?? raw.unit_price ?? 0);
    if (cat && Number(cat.price) > 0) {
      const baseGrams = parseSizeWeightGrams(cat.weight_label || "500 g");
      if (baseGrams > 0 && weightGrams > 0 && weightGrams !== baseGrams) {
        unitPrice = Math.max(1, Math.round((Number(cat.price) * weightGrams) / baseGrams));
      } else {
        unitPrice = Math.round(Number(cat.price));
      }
    }

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { ok: false, status: 400, error: `Invalid price for "${name}".` };
    }

    if (cat) {
      const manualOos = Boolean(cat.manual_out_of_stock);
      const rawAvail = cat.is_available !== false;
      const lotStat = lotStatsByProduct.get(productId);
      const totalRequested = (requestedQtyByProduct.get(productId) ?? 0) + quantity;
      requestedQtyByProduct.set(productId, totalRequested);

      if (manualOos || !rawAvail) {
        unavailableItems.push({ productId, name, reason: "Currently marked Out of Stock" });
      } else if (lotStat?.hasLots && lotStat.sellableJars < totalRequested) {
        unavailableItems.push({
          productId,
          name,
          reason:
            lotStat.sellableJars <= 0
              ? "Finished batch stock depleted"
              : `Only ${lotStat.sellableJars} jars available`,
        });
      }
    }

    const lineTotal = unitPrice * quantity;
    subtotal += lineTotal;
    items.push({
      productId,
      name,
      maker: String(assignedMfg?.businessName || cat?.maker || raw.maker || "MA INTI PACHALLU").trim(),
      sizeLabel,
      weightGrams,
      unitPrice,
      quantity,
      lineTotal,
      image: String(raw.image || cat?.image || cat?.image_url || "").trim(),
      manufacturerId: assignedMfg?.userId ?? null,
      manufacturerProfileId: assignedMfg?.profileId ?? null,
    });
  }

  if (unavailableItems.length > 0) {
    return {
      ok: false,
      status: 409,
      code: "PRODUCT_OUT_OF_STOCK",
      error: unavailableItems.map((u) => `${u.name}: ${u.reason}`).join("; "),
      unavailableItems,
    };
  }

  const normalizedPromo = typeof promoCode === "string" ? promoCode.trim() : "";
  const discount = normalizedPromo.length > 0 ? Math.round(subtotal * 0.1) : 0;
  const taxableSubtotal = Math.max(0, subtotal - discount);
  const tax = Math.round(taxableSubtotal * 0.085);
  const total = taxableSubtotal + tax;
  const amountInPaise = Math.round(total * 100);

  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    return {
      ok: false,
      status: 400,
      error: "Order payable amount must be at least ₹1.00 for Razorpay checkout.",
    };
  }

  return {
    ok: true,
    items,
    subtotal,
    discount,
    tax,
    total,
    amountInPaise,
  };
}

export function buildVerifiedTimeline(existingTimeline: unknown, label: string): any[] {
  const base = Array.isArray(existingTimeline)
    ? existingTimeline.map((step: any) => ({ ...step, current: false }))
    : [{ label: "Order placed", timestamp: "Just now", completed: true, current: false }];
  return [...base, { label, timestamp: "Just now", completed: true, current: true }];
}

export function appendCustomerPaymentEvent(
  existingEvents: unknown,
  event: {
    status: string;
    source: string;
    razorpayOrderId?: string | null;
    razorpayPaymentId?: string | null;
    amountPaise?: number | null;
    reason?: string | null;
    at: string;
  }
): any[] {
  const list = Array.isArray(existingEvents) ? [...existingEvents] : [];
  list.push(event);
  return list.slice(-50);
}

export async function enrichConfirmedCustomerOrder(
  supabaseAdmin: SupabaseClient,
  params: {
    orderId: string;
    customerUser: User;
    address: string;
    items: any[];
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    razorpayPaymentId: string;
    nowIso: string;
  }
): Promise<void> {
  const customerSnap = await resolveCustomerProfileSnapshot(supabaseAdmin, params.customerUser);
  const productIds = params.items
    .map((i: any) => String(i.productId || i.product_id || ""))
    .filter(Boolean);
  const { productToMfg, directory, primaryMfg } = await resolveProductManufacturerAssignments(
    supabaseAdmin,
    productIds
  );

  const orderNumber = params.orderId;
  const invoiceNumber = generateInvoiceNumber(orderNumber);

  // Per-item manufacturer attribution (never force-collapse to firstMfg!)
  const normalizedItems: NormalizedCustomerOrderItem[] = params.items.map((i: any) => {
    const pid = String(i.productId || i.product_id || "");
    const qty = Math.max(1, Math.floor(Number(i.quantity ?? 1)));
    const unitPrice = Math.max(0, Math.round(Number(i.unitPrice ?? i.unit_price ?? 0)));
    const sizeLabel = String(i.sizeLabel || i.size_label || "500 g");
    const assignedMfg = (pid && productToMfg.get(pid)) || (i.manufacturerId && directory.get(String(i.manufacturerId))) || primaryMfg;
    return {
      productId: pid,
      name: String(i.name || i.product_name || "Pickle"),
      maker: String(assignedMfg?.businessName || i.maker || "MA INTI PACHALLU"),
      sizeLabel,
      weightGrams: Number(i.weightGrams || i.weight_grams || parseSizeWeightGrams(sizeLabel)),
      unitPrice,
      quantity: qty,
      lineTotal: unitPrice * qty,
      image: String(i.image || ""),
      manufacturerId: assignedMfg?.userId ?? null,
      manufacturerProfileId: assignedMfg?.profileId ?? null,
      itemStatus: "CONFIRMED",
    };
  });

  const primaryOrderMfg =
    (normalizedItems[0]?.manufacturerId && directory.get(normalizedItems[0].manufacturerId)) ||
    (productIds[0] && productToMfg.get(productIds[0])) ||
    primaryMfg;

  // Update enrichment fields on customer_orders (gracefully ignore missing columns)
  const { error: enrichErr } = await supabaseAdmin
    .from("customer_orders")
    .update({
      order_number: orderNumber,
      manufacturer_id: primaryOrderMfg?.userId ?? null,
      manufacturer_profile_id: primaryOrderMfg?.profileId ?? null,
      customer_profile_id: customerSnap.profileId,
      customer_name: customerSnap.name,
      customer_phone: customerSnap.phone,
      customer_email: customerSnap.email,
      invoice_number: invoiceNumber,
      items: normalizedItems,
      confirmed_at: params.nowIso,
      updated_at: params.nowIso,
    })
    .eq("id", params.orderId);

  if (enrichErr && !isIgnorableSchemaErr(enrichErr)) {
    console.warn("[enrichConfirmedCustomerOrder] order update warning:", enrichErr.message);
  }

  // Upsert item-level attribution into order_items ONLY for catalog-backed products (prevents combo FK 23503 errors)
  const { data: catalogCheckRows } =
    productIds.length > 0
      ? await supabaseAdmin.from("customer_products").select("id").in("id", productIds)
      : { data: [] };
  const validCatalogIds = new Set((catalogCheckRows ?? []).map((r: any) => String(r.id)));

  for (const item of normalizedItems) {
    if (!validCatalogIds.has(item.productId)) continue;
    try {
      const fullItem = {
        order_id: params.orderId,
        product_id: item.productId,
        product_name: item.name,
        maker: item.maker,
        size_label: item.sizeLabel,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        image: item.image,
        manufacturer_id: item.manufacturerId,
        manufacturer_profile_id: item.manufacturerProfileId ?? item.manufacturerId,
        weight_grams: item.weightGrams,
        item_subtotal: item.lineTotal,
        item_status: "CONFIRMED",
        updated_at: params.nowIso,
      };
      const { error: oiErr } = await supabaseAdmin
        .from("order_items")
        .upsert(fullItem, { onConflict: "order_id,product_id,size_label" });
      if (oiErr && isIgnorableSchemaErr(oiErr)) {
        await supabaseAdmin.from("order_items").upsert(
          {
            order_id: params.orderId,
            product_id: item.productId,
            product_name: item.name,
            maker: item.maker,
            size_label: item.sizeLabel,
            unit_price: item.unitPrice,
            quantity: item.quantity,
            image: item.image,
            manufacturer_id: item.manufacturerId,
            weight_grams: item.weightGrams,
            item_subtotal: item.lineTotal,
          },
          { onConflict: "order_id,product_id,size_label" }
        );
      }
    } catch {
      // Non-fatal schema tolerance
    }
  }

  // Log immutable status history for Razorpay confirmation
  await insertOrderStatusHistory(supabaseAdmin, {
    orderId: params.orderId,
    previousStatus: "NEW_ORDER",
    newStatus: "CONFIRMED",
    changedByUserId: params.customerUser.id,
    changedByRole: "customer",
    notes: `Razorpay payment verified (${params.razorpayPaymentId})`,
    metadata: { razorpayPaymentId: params.razorpayPaymentId, amount: params.total },
    changedAt: params.nowIso,
  });

  // Reserve stock via FEFO RPC if available
  try {
    await supabaseAdmin.rpc("new_reserve_order_stock_fefo", {
      p_order_id: params.orderId,
      p_items: normalizedItems.map((i) => ({
        product_id: i.productId,
        size_label: i.sizeLabel,
        quantity: i.quantity,
      })),
    });
  } catch {
    // Non-fatal if FEFO RPC not deployed
  }

  // Allocate FIFO preservation batches per distinct Manufacturer
  const itemsByMfg = new Map<string, NormalizedCustomerOrderItem[]>();
  for (const item of normalizedItems) {
    const key = item.manufacturerId || primaryOrderMfg?.userId || "UNASSIGNED";
    const list = itemsByMfg.get(key) ?? [];
    list.push(item);
    itemsByMfg.set(key, list);
  }

  for (const [mfgKey, mfgItems] of itemsByMfg.entries()) {
    try {
      const fifoItems = mfgItems
        .map((item) => ({
          productId: item.productId,
          productName: item.name,
          requestedKg: roundKg((item.weightGrams * item.quantity) / 1000),
        }))
        .filter((i) => i.requestedKg > 0);
      if (fifoItems.length > 0) {
        await supabaseAdmin.rpc("new_allocate_fifo_preservation_batches", {
          p_order_id: params.orderId,
          p_order_number: orderNumber,
          p_manufacturer_id: mfgKey !== "UNASSIGNED" ? mfgKey : null,
          p_items: fifoItems,
        });
      }
    } catch {
      // Non-fatal if FIFO RPC not deployed
    }
  }

  // Authoritative Invoice Snapshot
  const invoiceSnapshot = {
    invoiceNumber,
    orderId: params.orderId,
    orderNumber,
    invoiceDate: params.nowIso,
    manufacturer: {
      businessName: primaryOrderMfg?.businessName || "MA INTI PACHALLU Partner",
      address: primaryOrderMfg?.address || "Authorized Manufacturing Unit",
      contactPhone: primaryOrderMfg?.contactPhone || "",
      contactEmail: primaryOrderMfg?.contactEmail || "",
      gstin: primaryOrderMfg?.gstin || "",
      fssai: primaryOrderMfg?.fssai || "",
    },
    customer: {
      name: customerSnap.name,
      phone: customerSnap.phone,
      email: customerSnap.email,
      deliveryAddress: params.address,
    },
    items: normalizedItems.map((item) => ({
      productId: item.productId,
      productName: item.name,
      sizeLabel: item.sizeLabel,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    })),
    subtotal: params.subtotal,
    taxAmount: params.tax,
    taxLabel: params.tax > 0 ? "Applicable Tax" : "Tax (Not Configured / Exempt)",
    deliveryCharge: 0,
    discountAmount: params.discount,
    grandTotal: params.total,
    amountPaid: params.total,
    amountDue: 0,
    paymentMethod: "Razorpay (Online)",
    paymentStatus: "PAID",
    transactionRef: params.razorpayPaymentId,
  };

  try {
    const canonicalInv = {
      order_id: params.orderId,
      order_number: orderNumber,
      invoice_number: invoiceNumber,
      customer_user_id: params.customerUser.id,
      manufacturer_user_id: primaryOrderMfg?.userId ?? null,
      invoice_date: params.nowIso,
      manufacturer_snapshot: invoiceSnapshot.manufacturer,
      customer_snapshot: invoiceSnapshot.customer,
      items_snapshot: invoiceSnapshot.items,
      subtotal: params.subtotal,
      tax_amount: params.tax,
      delivery_charge: 0,
      discount_amount: params.discount,
      grand_total: params.total,
      amount_paid: params.total,
      amount_due: 0,
      payment_method: "Razorpay (Online)",
      payment_status: "PAID",
      transaction_ref: params.razorpayPaymentId,
      updated_at: params.nowIso,
    };
    const { error: invErr } = await supabaseAdmin
      .from("new_order_invoices")
      .upsert({ ...canonicalInv, invoice_snapshot: invoiceSnapshot }, { onConflict: "order_id" });
    if (invErr && isIgnorableSchemaErr(invErr)) {
      await supabaseAdmin.from("new_order_invoices").upsert(canonicalInv, { onConflict: "order_id" });
    }
  } catch {
    // Non-fatal pre-migration
  }

  // Deduplicated notifications to Customer + every assigned Manufacturer
  await upsertDeduplicatedNotification(supabaseAdmin, {
    userId: params.customerUser.id,
    role: "customer",
    icon: "checkmark-circle-outline",
    title: `Order ${orderNumber} Confirmed`,
    body: `Payment received (Rs. ${params.total}). Your order is routed to ${
      primaryOrderMfg?.businessName || "your manufacturer"
    }.`,
    targetRoute: `/customer/order/${params.orderId}`,
    eventKey: `order:${params.orderId}:customer:CONFIRMED`,
    orderId: params.orderId,
    notificationType: "ORDER_CONFIRMED",
  });

  for (const [mfgKey, mfgItems] of itemsByMfg.entries()) {
    if (!mfgKey || mfgKey === "UNASSIGNED") continue;
    const itemSummary = mfgItems.map((i) => `${i.name} (${i.sizeLabel}) x${i.quantity}`).join(", ");
    const mfgSubtotal = mfgItems.reduce((s, i) => s + i.lineTotal, 0);
    await upsertDeduplicatedNotification(supabaseAdmin, {
      userId: mfgKey,
      role: "manufacturer",
      icon: "receipt-outline",
      title: `New Paid Customer Order ${orderNumber}`,
      body: `${customerSnap.name} ordered ${itemSummary} (Rs. ${mfgSubtotal}).`,
      targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(params.orderId)}`,
      eventKey: `order:${params.orderId}:manufacturer:${mfgKey}:CONFIRMED`,
      orderId: params.orderId,
      notificationType: "ORDER_PLACED",
    });
  }
}

export function mapCustomerOrderResponse(row: any) {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number || row.id),
    date: String(row.date_label || normalizeIsoDate(row.created_at)),
    status:
      String(row.status || "").toUpperCase() === "CONFIRMED"
        ? "Confirmed"
        : String(row.status || "Pending"),
    paymentStatus: String(row.payment_status || "PENDING"),
    expectedDate: String(row.expected_date || ""),
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal ?? 0),
    discount: Number(row.discount ?? 0),
    tax: Number(row.tax ?? 0),
    total: Number(row.total ?? 0),
    address: String(row.address || ""),
    paymentMethod: String(row.payment_method || "Razorpay"),
    razorpayOrderId: row.razorpay_order_id ? String(row.razorpay_order_id) : undefined,
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : undefined,
    timeline: Array.isArray(row.timeline) ? row.timeline : [],
  };
}
