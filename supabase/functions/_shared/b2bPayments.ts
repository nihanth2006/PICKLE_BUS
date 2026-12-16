import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { formatInrAmount } from "./razorpay.ts";

export type SupplierPaymentStatus =
  | "CREATED"
  | "PENDING"
  | "AUTHORIZED"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED";

export const ACTIVE_SUPPLIER_PAYMENT_STATUSES: readonly SupplierPaymentStatus[] = [
  "CREATED",
  "PENDING",
  "AUTHORIZED",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeSupplierPaymentStatus(raw: unknown): SupplierPaymentStatus {
  const s = String(raw ?? "").trim().toUpperCase();
  switch (s) {
    case "CREATED":
      return "CREATED";
    case "PENDING":
      return "PENDING";
    case "AUTHORIZED":
      return "AUTHORIZED";
    case "PAID":
    case "CAPTURED":
    case "SUCCESS":
      return "PAID";
    case "FAILED":
      return "FAILED";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELLED";
    case "EXPIRED":
      return "EXPIRED";
    case "REFUNDED":
      return "REFUNDED";
    default:
      return "PENDING";
  }
}

export function isActiveSupplierPaymentStatus(status: SupplierPaymentStatus): boolean {
  return ACTIVE_SUPPLIER_PAYMENT_STATUSES.includes(status);
}

export function isOrderAlreadyPaid(orderPaymentStatus?: string | null): boolean {
  const normalized = String(orderPaymentStatus ?? "").trim().toUpperCase();
  return normalized === "PAID" || normalized === "SUCCESS" || normalized === "CAPTURED";
}

export function canCreatePaymentRequestForOrder(params: {
  orderPaymentStatus?: string | null;
  existingRequestStatuses: readonly SupplierPaymentStatus[];
}): { ok: boolean; error?: string } {
  if (isOrderAlreadyPaid(params.orderPaymentStatus)) {
    return {
      ok: false,
      error: "This order is already PAID. Amount cannot be modified or requested again.",
    };
  }
  const active = params.existingRequestStatuses.find((st) => isActiveSupplierPaymentStatus(st));
  if (active) {
    return {
      ok: false,
      error:
        "An active payment request already exists for this order. Cancel it first or wait until it expires/fails before generating a new request.",
    };
  }
  return { ok: true };
}

export function canParticipantAccessConversation(callerId: string, conv: any): boolean {
  const id = String(callerId ?? "").trim();
  return (
    Boolean(id) &&
    (String(conv?.supplier_user_id ?? "") === id ||
      String(conv?.manufacturer_user_id ?? "") === id)
  );
}

export function verifyOrderParticipantOwnership(params: {
  actorUserId: string;
  conversationSupplierId: string;
  conversationManufacturerId: string;
  orderSupplierIds: readonly (string | null | undefined)[];
  orderManufacturerId: string | null | undefined;
}): { ok: boolean; error?: string } {
  const actor = String(params.actorUserId ?? "").trim();
  const convSup = String(params.conversationSupplierId ?? "").trim();
  const convMfg = String(params.conversationManufacturerId ?? "").trim();
  const ordMfg = String(params.orderManufacturerId ?? "").trim();
  const ordSups = params.orderSupplierIds.map((v) => String(v ?? "").trim()).filter(Boolean);

  if (!actor || actor !== convSup) {
    return {
      ok: false,
      error: "Only the authorized supplier in this conversation can generate a payment request.",
    };
  }
  if (!ordMfg || ordMfg !== convMfg) {
    return {
      ok: false,
      error: "Order does not belong to the manufacturer in this conversation.",
    };
  }
  if (ordSups.length === 0 || !ordSups.includes(convSup)) {
    return {
      ok: false,
      error: "You are not the authorized supplier for this order.",
    };
  }
  return { ok: true };
}

/**
 * STRICT verification:
 * - Only `captured` (or `refunded` if already captured/refunded) can ever verify as PAID.
 * - `authorized` (uncaptured) NEVER resolves to PAID; it resolves to AUTHORIZED.
 * - Blank or unknown status NEVER resolves to PAID.
 */
export function validateRazorpayPaymentMatch(params: {
  expectedRazorpayOrderId: string;
  expectedAmountPaise: number;
  expectedCurrency?: string;
  expectedOrderId: string;
  actualRazorpayOrderId?: string | null;
  actualPaymentId?: string | null;
  actualAmountPaise?: number | null;
  actualCurrency?: string | null;
  actualStatus?: string | null;
  notesPickleProOrderId?: string | null;
}): { ok: boolean; resolvedStatus: SupplierPaymentStatus; error?: string } {
  const actualOrderId = String(params.actualRazorpayOrderId ?? "").trim();
  const actualPaymentId = String(params.actualPaymentId ?? "").trim();
  const actualCurrency = String(params.actualCurrency ?? "").trim().toUpperCase();
  const expectedCurrency = (params.expectedCurrency || "INR").toUpperCase();

  if (!actualPaymentId || !actualPaymentId.startsWith("pay_")) {
    return { ok: false, resolvedStatus: "FAILED", error: "Invalid Razorpay payment ID." };
  }
  if (!actualOrderId || actualOrderId !== params.expectedRazorpayOrderId) {
    return { ok: false, resolvedStatus: "FAILED", error: "Razorpay Order ID mismatch." };
  }
  if (
    params.notesPickleProOrderId &&
    String(params.notesPickleProOrderId).trim() !== params.expectedOrderId
  ) {
    return {
      ok: false,
      resolvedStatus: "FAILED",
      error: "PicklePro Order ID mismatch in Razorpay metadata.",
    };
  }
  if (actualCurrency && actualCurrency !== expectedCurrency) {
    return {
      ok: false,
      resolvedStatus: "FAILED",
      error: `Currency mismatch: expected ${expectedCurrency}, received ${actualCurrency}.`,
    };
  }
  if (
    params.actualAmountPaise === undefined ||
    params.actualAmountPaise === null ||
    Number(params.actualAmountPaise) !== Number(params.expectedAmountPaise)
  ) {
    return {
      ok: false,
      resolvedStatus: "FAILED",
      error: `Payment amount mismatch: expected ${params.expectedAmountPaise} paise, received ${params.actualAmountPaise} paise.`,
    };
  }

  const rawStatus = String(params.actualStatus ?? "").trim().toLowerCase();
  if (rawStatus === "captured") {
    return { ok: true, resolvedStatus: "PAID" };
  }
  if (rawStatus === "authorized") {
    return {
      ok: true,
      resolvedStatus: "AUTHORIZED",
      error: "Payment is authorized by bank/issuer but not yet captured.",
    };
  }
  if (rawStatus === "refunded") {
    return { ok: false, resolvedStatus: "REFUNDED", error: "Payment was refunded." };
  }
  if (rawStatus === "failed") {
    return { ok: false, resolvedStatus: "FAILED", error: "Razorpay reported payment as failed." };
  }

  return {
    ok: false,
    resolvedStatus: normalizeSupplierPaymentStatus(rawStatus),
    error: `Payment status is "${rawStatus || "unknown"}" and is NOT captured.`,
  };
}

export function mapSupplierPaymentRequestRow(row: any) {
  return {
    id: String(row.id),
    conversationId: String(row.conversation_id),
    purchaseOrderId: String(row.purchase_order_id),
    supplierUserId: String(row.supplier_user_id),
    supplierName: String(row.supplier_name || "Verified Supplier"),
    manufacturerUserId: String(row.manufacturer_user_id),
    manufacturerName: String(row.manufacturer_name || "Manufacturer Partner"),
    productName: String(row.product_name || "Raw Material"),
    quantity: Number(row.quantity ?? 0),
    unit: String(row.unit || "kg"),
    agreedAmountInr: Number(row.agreed_amount_inr ?? 0),
    amountPaise: Number(row.amount_paise ?? 0),
    currency: "INR" as const,
    description: String(row.description || ""),
    remarks: row.remarks ? String(row.remarks) : null,
    razorpayMode: row.razorpay_mode === "live" ? ("live" as const) : ("test" as const),
    razorpayOrderId: String(row.razorpay_order_id || ""),
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    razorpaySignatureVerified: Boolean(row.razorpay_signature_verified),
    razorpayQrCodeId: row.razorpay_qr_code_id ? String(row.razorpay_qr_code_id) : null,
    razorpayQrImageUrl: row.razorpay_qr_image_url ? String(row.razorpay_qr_image_url) : null,
    paymentMethod: row.payment_method ? String(row.payment_method) : null,
    status: normalizeSupplierPaymentStatus(row.status),
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    chatMessageId: row.chat_message_id ? String(row.chat_message_id) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export function mapSupplierPaymentHistoryRow(row: any) {
  return {
    id: String(row.id),
    paymentRequestId: String(row.payment_request_id),
    purchaseOrderId: String(row.purchase_order_id),
    conversationId: String(row.conversation_id),
    supplierUserId: String(row.supplier_user_id),
    manufacturerUserId: String(row.manufacturer_user_id),
    amountInr: Number(row.amount_inr ?? 0),
    amountPaise: Number(row.amount_paise ?? 0),
    currency: "INR" as const,
    razorpayOrderId: String(row.razorpay_order_id || ""),
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    paymentStatus: normalizeSupplierPaymentStatus(row.payment_status),
    eventSource: String(row.event_source || "system"),
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    paidAt: row.paid_at ? String(row.paid_at) : null,
  };
}

export function isMissingSupplierPaymentTableErr(
  err: { message?: string; code?: string } | null | undefined
): boolean {
  const msg = String(err?.message ?? "").toLowerCase();
  const code = String(err?.code ?? "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    (msg.includes("new_supplier_payment_requests") &&
      (msg.includes("does not exist") || msg.includes("could not find the table")))
  );
}

export async function fetchConversationEligiblePurchaseOrders(
  supabaseAdmin: SupabaseClient,
  supplierUserId: string,
  manufacturerUserId: string
): Promise<any[]> {
  const { data: orders, error } = await supabaseAdmin
    .from("purchase_orders")
    .select("*")
    .eq("manufacturer_id", manufacturerUserId)
    .order("created_at", { ascending: false })
    .limit(60);

  if (error || !orders) return [];
  return orders.filter((po: any) => {
    return (
      String(po.supplier_user_id ?? "").trim() === supplierUserId ||
      String(po.fpo_id ?? "").trim() === supplierUserId
    );
  });
}

export async function resolvePartyDisplayNames(
  supabaseAdmin: SupabaseClient,
  userIds: string[]
): Promise<Map<string, { supplierName: string; manufacturerName: string; fullName: string }>> {
  const result = new Map<string, { supplierName: string; manufacturerName: string; fullName: string }>();
  const uniqueIds = Array.from(
    new Set(userIds.map((u) => String(u ?? "").trim()).filter((u) => UUID_RE.test(u)))
  );
  if (uniqueIds.length === 0) return result;

  const [spRes, mpRes, cpRes] = await Promise.all([
    supabaseAdmin
      .from("supplier_profiles")
      .select("id, org_name, organization_name, contact_person")
      .in("id", uniqueIds),
    supabaseAdmin
      .from("manufacturer_profiles")
      .select("id, user_id, company_name, full_name")
      .in("user_id", uniqueIds),
    supabaseAdmin.from("customer_profiles").select("id, full_name").in("id", uniqueIds),
  ]);

  for (const sp of spRes.data ?? []) {
    const id = String(sp.id);
    const cur = result.get(id) ?? { supplierName: "", manufacturerName: "", fullName: "" };
    cur.supplierName = String(sp.org_name || sp.organization_name || "").trim();
    cur.fullName = cur.fullName || String(sp.contact_person || "").trim();
    result.set(id, cur);
  }
  for (const mp of mpRes.data ?? []) {
    const id = String(mp.user_id || mp.id);
    const cur = result.get(id) ?? { supplierName: "", manufacturerName: "", fullName: "" };
    cur.manufacturerName = String(mp.company_name || mp.full_name || "").trim();
    result.set(id, cur);
  }
  for (const cp of cpRes.data ?? []) {
    const id = String(cp.id);
    const cur = result.get(id) ?? { supplierName: "", manufacturerName: "", fullName: "" };
    cur.fullName = cur.fullName || String(cp.full_name || "").trim();
    result.set(id, cur);
  }

  const stillMissing = uniqueIds.filter((id) => {
    const e = result.get(id);
    return !e || (!e.supplierName && !e.manufacturerName && !e.fullName);
  });

  await Promise.all(
    stillMissing.slice(0, 10).map(async (id) => {
      try {
        const { data: uRes } = await supabaseAdmin.auth.admin.getUserById(id);
        const meta = (uRes?.user?.user_metadata || {}) as Record<string, any>;
        const cur = result.get(id) ?? { supplierName: "", manufacturerName: "", fullName: "" };
        cur.manufacturerName =
          cur.manufacturerName || String(meta.company_name || meta.business_name || "").trim();
        cur.supplierName =
          cur.supplierName || String(meta.org_name || meta.organization_name || "").trim();
        cur.fullName =
          cur.fullName || String(meta.full_name || uRes?.user?.email?.split("@")[0] || "").trim();
        result.set(id, cur);
      } catch {
        // non-fatal
      }
    })
  );

  return result;
}

export function mapBusinessMessageRow(m: any) {
  const createdIso = String(m.created_at ?? m.timestamp ?? new Date().toISOString());
  const contentText = String(m.content ?? m.text ?? "");
  const rawMsgType = String(m.message_type ?? "");
  const metaCardType =
    m.metadata && typeof m.metadata === "object" ? String(m.metadata.cardType ?? "") : "";
  const messageType =
    metaCardType === "payment_request"
      ? "payment_request"
      : [
          "text",
          "image",
          "pdf",
          "quotation_request",
          "quotation_response",
          "payment_request",
          "system",
        ].includes(rawMsgType)
      ? rawMsgType
      : "text";

  return {
    id: String(m.id),
    conversationId: String(m.conversation_id),
    senderId: String(m.sender_id),
    senderRole: m.sender_role === "supplier" ? "supplier" : "manufacturer",
    messageType,
    text: contentText,
    content: contentText,
    attachmentPath: m.attachment_path ? String(m.attachment_path) : null,
    attachmentName: m.attachment_name ? String(m.attachment_name) : null,
    attachmentMimeType: m.attachment_mime_type ? String(m.attachment_mime_type) : null,
    attachmentSize: m.attachment_size != null ? Number(m.attachment_size) : null,
    metadata: m.metadata && typeof m.metadata === "object" ? m.metadata : {},
    quotationId: m.quotation_id ? String(m.quotation_id) : null,
    quotation: null,
    deliveryStatus: ["sent", "delivered", "read"].includes(String(m.delivery_status ?? ""))
      ? String(m.delivery_status)
      : "sent",
    createdAtIso: createdIso,
    timestamp: new Date(createdIso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    editedAt: m.edited_at ? String(m.edited_at) : null,
    deletedAt: m.deleted_at ? String(m.deleted_at) : null,
  };
}

export async function insertBusinessChatMessageRow(
  supabaseAdmin: SupabaseClient,
  payload: {
    id: string;
    conversationId: string;
    senderId: string;
    senderRole: "manufacturer" | "supplier";
    messageType: string;
    content: string;
    metadata?: Record<string, any>;
    nowIso: string;
  }
) {
  let insRes = await supabaseAdmin
    .from("new_business_messages")
    .insert({
      id: payload.id,
      conversation_id: payload.conversationId,
      sender_id: payload.senderId,
      sender_role: payload.senderRole,
      text: payload.content,
      content: payload.content,
      message_type: payload.messageType,
      metadata: payload.metadata ?? {},
      delivery_status: "sent",
      timestamp: payload.nowIso,
      created_at: payload.nowIso,
      updated_at: payload.nowIso,
    })
    .select("*")
    .single();

  if (
    insRes.error &&
    String(insRes.error.message || "").toLowerCase().includes("chk_new_biz_msg_type")
  ) {
    insRes = await supabaseAdmin
      .from("new_business_messages")
      .insert({
        id: payload.id,
        conversation_id: payload.conversationId,
        sender_id: payload.senderId,
        sender_role: payload.senderRole,
        text: payload.content,
        content: payload.content,
        message_type: "system",
        metadata: payload.metadata ?? {},
        delivery_status: "sent",
        timestamp: payload.nowIso,
        created_at: payload.nowIso,
        updated_at: payload.nowIso,
      })
      .select("*")
      .single();
  }

  return insRes;
}

export async function updateChatMessagePaymentMetadata(
  supabaseAdmin: SupabaseClient,
  chatMessageId: string | null | undefined,
  patch: Record<string, unknown>,
  nowIso: string
): Promise<void> {
  if (!chatMessageId) return;
  const { data: msgRow } = await supabaseAdmin
    .from("new_business_messages")
    .select("metadata")
    .eq("id", String(chatMessageId))
    .maybeSingle();

  await supabaseAdmin
    .from("new_business_messages")
    .update({
      metadata: {
        ...(msgRow?.metadata && typeof msgRow.metadata === "object" ? msgRow.metadata : {}),
        ...patch,
      },
      updated_at: nowIso,
    })
    .eq("id", String(chatMessageId));
}

export async function recordB2bHistory(
  supabaseAdmin: SupabaseClient,
  entry: {
    paymentRequestId: string;
    purchaseOrderId: string;
    conversationId: string;
    supplierUserId: string;
    manufacturerUserId: string;
    amountInr: number;
    amountPaise: number;
    razorpayOrderId: string;
    razorpayPaymentId?: string | null;
    paymentStatus: SupplierPaymentStatus;
    eventSource: "supplier_request" | "checkout_verify" | "status_reconcile" | "supplier_cancel" | "system";
    failureReason?: string | null;
    createdAt: string;
    paidAt?: string | null;
  }
): Promise<void> {
  await supabaseAdmin.from("new_supplier_payment_history").insert({
    id: `sph-${crypto.randomUUID()}`,
    payment_request_id: entry.paymentRequestId,
    purchase_order_id: entry.purchaseOrderId,
    conversation_id: entry.conversationId,
    supplier_user_id: entry.supplierUserId,
    manufacturer_user_id: entry.manufacturerUserId,
    amount_inr: entry.amountInr,
    amount_paise: entry.amountPaise,
    currency: "INR",
    razorpay_order_id: entry.razorpayOrderId,
    razorpay_payment_id: entry.razorpayPaymentId ?? null,
    payment_status: entry.paymentStatus,
    event_source: entry.eventSource,
    failure_reason: entry.failureReason ?? null,
    created_at: entry.createdAt,
    paid_at: entry.paidAt ?? null,
  });
}

export async function finalizeVerifiedB2bPayment(
  supabaseAdmin: SupabaseClient,
  params: {
    row: any;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    paymentMethod: string;
    finalStatus: "PAID" | "AUTHORIZED";
    signatureVerified: boolean;
    eventSource: "checkout_verify" | "status_reconcile";
    nowIso: string;
  }
): Promise<{ ok: true; updatedReq: any } | { ok: false; error: string }> {
  const { row, finalStatus, nowIso } = params;
  const paidAtIso = finalStatus === "PAID" ? nowIso : null;

  const { data: updatedReq, error: updErr } = await supabaseAdmin
    .from("new_supplier_payment_requests")
    .update({
      status: finalStatus,
      razorpay_payment_id: params.razorpayPaymentId,
      razorpay_signature_verified: params.signatureVerified,
      payment_method: params.paymentMethod,
      failure_reason:
        finalStatus === "AUTHORIZED"
          ? "Payment is authorized by issuer and awaiting capture in Razorpay."
          : null,
      paid_at: paidAtIso,
      updated_at: nowIso,
    })
    .eq("id", String(row.id))
    .select("*")
    .single();

  if (updErr || !updatedReq) {
    return { ok: false, error: updErr?.message || "Unable to update payment request record." };
  }

  await recordB2bHistory(supabaseAdmin, {
    paymentRequestId: String(row.id),
    purchaseOrderId: String(row.purchase_order_id),
    conversationId: String(row.conversation_id),
    supplierUserId: String(row.supplier_user_id),
    manufacturerUserId: String(row.manufacturer_user_id),
    amountInr: Number(row.agreed_amount_inr),
    amountPaise: Number(row.amount_paise),
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    paymentStatus: finalStatus,
    eventSource: params.eventSource,
    failureReason:
      finalStatus === "AUTHORIZED"
        ? "Payment authorized by bank; capture required before marking PAID."
        : null,
    createdAt: nowIso,
    paidAt: paidAtIso,
  });

  if (finalStatus === "PAID") {
    await supabaseAdmin
      .from("purchase_orders")
      .update({
        payment_status: "PAID",
        paid_amount: Number(row.agreed_amount_inr),
        paid_at: paidAtIso,
        razorpay_order_id: params.razorpayOrderId,
        razorpay_payment_id: params.razorpayPaymentId,
        latest_payment_request_id: String(row.id),
        updated_at: nowIso,
      })
      .eq("id", String(row.purchase_order_id));

    await updateChatMessagePaymentMetadata(
      supabaseAdmin,
      row.chat_message_id,
      {
        paymentStatus: "PAID",
        razorpayPaymentId: params.razorpayPaymentId,
        paymentMethod: params.paymentMethod,
        paidAt: paidAtIso,
      },
      nowIso
    );

    try {
      await supabaseAdmin.from("notifications").upsert(
        {
          id: `biz-pay-paid-${row.id}`,
          user_id: String(row.supplier_user_id),
          role: "supplier",
          icon: "checkmark-circle-outline",
          title: `Payment Received: ${formatInrAmount(Number(row.agreed_amount_inr))}`,
          body: `${row.manufacturer_name || "Manufacturer"} paid ${formatInrAmount(
            Number(row.agreed_amount_inr)
          )} for Order ${row.purchase_order_id} (Payment ID: ${params.razorpayPaymentId}).`,
          time_label: "Just now",
          target_route: `/supplier/newDirectManufacturerChat?conversationId=${encodeURIComponent(
            String(row.conversation_id)
          )}`,
          unread: true,
        },
        { onConflict: "id" }
      );
    } catch {
      // Non-fatal notification insert
    }
  } else {
    // AUTHORIZED: keep purchase_order NOT PAID and update chat card metadata to AUTHORIZED
    await supabaseAdmin
      .from("purchase_orders")
      .update({
        payment_status: "AUTHORIZED",
        razorpay_order_id: params.razorpayOrderId,
        razorpay_payment_id: params.razorpayPaymentId,
        latest_payment_request_id: String(row.id),
        updated_at: nowIso,
      })
      .eq("id", String(row.purchase_order_id))
      .neq("payment_status", "PAID");

    await updateChatMessagePaymentMetadata(
      supabaseAdmin,
      row.chat_message_id,
      {
        paymentStatus: "AUTHORIZED",
        razorpayPaymentId: params.razorpayPaymentId,
        paymentMethod: params.paymentMethod,
      },
      nowIso
    );
  }

  return { ok: true, updatedReq };
}
