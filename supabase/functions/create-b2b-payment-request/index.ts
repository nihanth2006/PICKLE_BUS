import {
  authenticateRequestUser,
  formatInrAmount,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
  rzpCreateLiveQrCode,
  rzpCreateOrder,
  validateRupeesToPaise,
} from "../_shared/razorpay.ts";
import {
  canCreatePaymentRequestForOrder,
  insertBusinessChatMessageRow,
  isMissingSupplierPaymentTableErr,
  mapBusinessMessageRow,
  mapSupplierPaymentRequestRow,
  normalizeSupplierPaymentStatus,
  recordB2bHistory,
  resolvePartyDisplayNames,
  verifyOrderParticipantOwnership,
} from "../_shared/b2bPayments.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed. Use POST." }, 405);
  }

  try {
    const auth = await authenticateRequestUser(req);
    if (!auth.ok) return auth.response;

    const rzpCreds = resolveRazorpaySecrets();
    if (!rzpCreds.ok) {
      return jsonResponse({ ok: false, error: rzpCreds.error }, 503);
    }

    const { user, supabaseAdmin } = auth;
    const body = await req.json().catch(() => ({}));
    const conversationId = String(body?.conversationId ?? "").trim();
    const purchaseOrderId = String(body?.orderId ?? body?.purchaseOrderId ?? "").trim();
    const description = String(body?.description ?? "").trim();
    const remarks = String(body?.remarks ?? "").trim();

    if (!conversationId || !purchaseOrderId) {
      return jsonResponse(
        {
          ok: false,
          error: "Both conversationId and a linked orderId are required to create a payment request.",
        },
        400
      );
    }

    const amountCheck = validateRupeesToPaise(body?.agreedAmountInr ?? body?.amount);
    if (!amountCheck.ok || !amountCheck.amountInr || !amountCheck.amountPaise) {
      return jsonResponse({ ok: false, error: amountCheck.error || "Invalid payment amount." }, 400);
    }

    const [{ data: conv, error: convErr }, { data: poRow, error: poErr }] = await Promise.all([
      supabaseAdmin
        .from("new_business_conversations")
        .select("*")
        .eq("id", conversationId)
        .maybeSingle(),
      supabaseAdmin.from("purchase_orders").select("*").eq("id", purchaseOrderId).maybeSingle(),
    ]);

    if (convErr || !conv) {
      return jsonResponse(
        { ok: false, error: convErr?.message || "Conversation not found." },
        convErr ? 500 : 404
      );
    }
    if (poErr) {
      return jsonResponse({ ok: false, error: poErr.message }, 500);
    }
    if (!poRow) {
      return jsonResponse(
        {
          ok: false,
          error: `Order ${purchaseOrderId} was not found. Every payment request must link to an existing order.`,
        },
        404
      );
    }

    const ownership = verifyOrderParticipantOwnership({
      actorUserId: user.id,
      conversationSupplierId: String(conv.supplier_user_id),
      conversationManufacturerId: String(conv.manufacturer_user_id),
      orderSupplierIds: [poRow.supplier_user_id, poRow.fpo_id],
      orderManufacturerId: poRow.manufacturer_id,
    });
    if (!ownership.ok) {
      return jsonResponse({ ok: false, error: ownership.error }, 403);
    }

    const existingReqsRes = await supabaseAdmin
      .from("new_supplier_payment_requests")
      .select("id, status")
      .eq("purchase_order_id", purchaseOrderId);

    if (existingReqsRes.error) {
      if (isMissingSupplierPaymentTableErr(existingReqsRes.error)) {
        return jsonResponse(
          {
            ok: false,
            error:
              "Supplier payment tables are not initialized. Run supabase/new_supplier_payment_migration.sql and supabase/new_razorpay_edge_migration.sql.",
          },
          503
        );
      }
      return jsonResponse({ ok: false, error: existingReqsRes.error.message }, 500);
    }

    const existingStatuses = (existingReqsRes.data ?? []).map((r: any) =>
      normalizeSupplierPaymentStatus(r.status)
    );
    const eligibility = canCreatePaymentRequestForOrder({
      orderPaymentStatus: poRow.payment_status,
      existingRequestStatuses: existingStatuses,
    });
    if (!eligibility.ok) {
      return jsonResponse({ ok: false, error: eligibility.error }, 409);
    }

    const randHex = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
    const paymentRequestId = `PAYREQ-${new Date()
      .toISOString()
      .slice(0, 10)
      .replace(/-/g, "")}-${randHex}`;

    const productName = String(
      poRow.raw_material || poRow.ingredient_name || conv.ingredient_name || "Raw Material"
    );
    const quantity = Number(poRow.quantity ?? poRow.quantity_ordered ?? conv.required_quantity ?? 0);
    const unit = String(poRow.unit || conv.unit || "kg");
    const finalDescription =
      description || `Agreed payment for ${purchaseOrderId} (${productName})`;

    const partyNames = await resolvePartyDisplayNames(supabaseAdmin, [
      String(conv.supplier_user_id),
      String(conv.manufacturer_user_id),
    ]);
    const supplierName =
      partyNames.get(String(conv.supplier_user_id))?.supplierName ||
      String(conv.supplier_name || poRow.fpo_name || "Verified Supplier");
    const manufacturerName =
      partyNames.get(String(conv.manufacturer_user_id))?.manufacturerName ||
      String(conv.manufacturer_name || poRow.manufacturer_name || "Manufacturer Partner");

    const receiptId = `${purchaseOrderId}-${paymentRequestId.slice(-6)}`.slice(0, 40);
    const rzpOrderRes = await rzpCreateOrder(rzpCreds, {
      amountPaise: amountCheck.amountPaise,
      currency: "INR",
      receipt: receiptId,
      notes: {
        flow: "supplier_manufacturer_b2b",
        picklepro_order_id: purchaseOrderId,
        payment_request_id: paymentRequestId,
        conversation_id: conversationId,
        supplier_user_id: String(conv.supplier_user_id),
        manufacturer_user_id: String(conv.manufacturer_user_id),
        product_name: productName.slice(0, 100),
      },
    });

    if (!rzpOrderRes.ok) {
      return jsonResponse(
        { ok: false, error: `Razorpay payment request creation failed: ${rzpOrderRes.error}` },
        rzpOrderRes.status
      );
    }

    const razorpayOrderId = String(rzpOrderRes.order.id);
    const nowIso = new Date().toISOString();
    const expiresAtIso = new Date(Date.now() + 7 * 86400000).toISOString();

    const qrResult = await rzpCreateLiveQrCode(rzpCreds, {
      name: `${supplierName} - ${purchaseOrderId}`,
      amountPaise: amountCheck.amountPaise,
      description: finalDescription,
      closeByEpochSec: Math.floor(Date.now() / 1000) + 7 * 86400,
      notes: {
        picklepro_order_id: purchaseOrderId,
        payment_request_id: paymentRequestId,
        razorpay_order_id: razorpayOrderId,
      },
    });

    const chatMessageId = `msg-${crypto.randomUUID()}`;
    const insReq = await supabaseAdmin
      .from("new_supplier_payment_requests")
      .insert({
        id: paymentRequestId,
        conversation_id: conversationId,
        purchase_order_id: purchaseOrderId,
        supplier_user_id: String(conv.supplier_user_id),
        supplier_name: supplierName,
        manufacturer_user_id: String(conv.manufacturer_user_id),
        manufacturer_name: manufacturerName,
        product_name: productName,
        quantity,
        unit,
        agreed_amount_inr: amountCheck.amountInr,
        amount_paise: amountCheck.amountPaise,
        currency: "INR",
        description: finalDescription,
        remarks: remarks || null,
        razorpay_mode: rzpCreds.mode,
        razorpay_order_id: razorpayOrderId,
        razorpay_qr_code_id: qrResult?.qrCodeId ?? null,
        razorpay_qr_image_url: qrResult?.qrImageUrl ?? null,
        status: "PENDING",
        chat_message_id: chatMessageId,
        expires_at: expiresAtIso,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select("*")
      .single();

    if (insReq.error || !insReq.data) {
      const isConflict = String(insReq.error?.code ?? "") === "23505";
      return jsonResponse(
        {
          ok: false,
          error: isConflict
            ? "An active payment request already exists for this order."
            : insReq.error?.message || "Unable to save payment request.",
        },
        isConflict ? 409 : 500
      );
    }

    await recordB2bHistory(supabaseAdmin, {
      paymentRequestId,
      purchaseOrderId,
      conversationId,
      supplierUserId: String(conv.supplier_user_id),
      manufacturerUserId: String(conv.manufacturer_user_id),
      amountInr: amountCheck.amountInr,
      amountPaise: amountCheck.amountPaise,
      razorpayOrderId,
      paymentStatus: "PENDING",
      eventSource: "supplier_request",
      createdAt: nowIso,
    });

    await supabaseAdmin
      .from("purchase_orders")
      .update({
        latest_payment_request_id: paymentRequestId,
        razorpay_order_id: razorpayOrderId,
        payment_status: "PENDING",
        updated_at: nowIso,
      })
      .eq("id", purchaseOrderId);

    const mappedRequest = mapSupplierPaymentRequestRow(insReq.data);
    const cardSummaryText = `Payment Request: ${formatInrAmount(
      amountCheck.amountInr
    )} for Order ${purchaseOrderId} (${productName})`;

    const insMsg = await insertBusinessChatMessageRow(supabaseAdmin, {
      id: chatMessageId,
      conversationId,
      senderId: user.id,
      senderRole: "supplier",
      messageType: "payment_request",
      content: cardSummaryText,
      metadata: {
        cardType: "payment_request",
        paymentRequestId,
        purchaseOrderId,
        productName,
        quantity,
        unit,
        agreedAmountInr: amountCheck.amountInr,
        amountPaise: amountCheck.amountPaise,
        supplierName,
        description: finalDescription,
        remarks: remarks || null,
        razorpayOrderId,
        razorpayMode: rzpCreds.mode,
        razorpayQrImageUrl: qrResult?.qrImageUrl ?? null,
        paymentStatus: "PENDING",
      },
      nowIso,
    });

    try {
      await supabaseAdmin.from("notifications").upsert(
        {
          id: `biz-pay-req-${paymentRequestId}`,
          user_id: String(conv.manufacturer_user_id),
          role: "manufacturer",
          icon: "card-outline",
          title: `Payment Request ${formatInrAmount(amountCheck.amountInr)}`,
          body: `${supplierName} requested ${formatInrAmount(
            amountCheck.amountInr
          )} for Order ${purchaseOrderId} (${productName}).`,
          time_label: "Just now",
          target_route: `/manufacturer/newManufacturerChatConversation?conversationId=${encodeURIComponent(
            conversationId
          )}`,
          unread: true,
        },
        { onConflict: "id" }
      );
    } catch {
      // Non-fatal notification insert
    }

    return jsonResponse(
      {
        ok: true,
        paymentRequest: mappedRequest,
        message: insMsg.data ? mapBusinessMessageRow(insMsg.data) : null,
        razorpayKeyId: rzpCreds.keyId,
        razorpayMode: rzpCreds.mode,
      },
      201
    );
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Unable to generate Razorpay payment request." },
      500
    );
  }
});
