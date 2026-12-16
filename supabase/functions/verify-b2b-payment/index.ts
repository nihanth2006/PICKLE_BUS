import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
  rzpFetchPayment,
  verifyRazorpaySignatureHmac,
} from "../_shared/razorpay.ts";
import {
  finalizeVerifiedB2bPayment,
  mapSupplierPaymentRequestRow,
  normalizeSupplierPaymentStatus,
  recordB2bHistory,
  updateChatMessagePaymentMetadata,
  validateRazorpayPaymentMatch,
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
    const paymentRequestId = String(body?.paymentRequestId ?? "").trim();
    const razorpayOrderId = String(body?.razorpay_order_id ?? "").trim();
    const razorpayPaymentId = String(body?.razorpay_payment_id ?? "").trim();
    const razorpaySignature = String(body?.razorpay_signature ?? "").trim();

    if (!paymentRequestId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return jsonResponse(
        {
          ok: false,
          error:
            "Missing required Razorpay verification fields (paymentRequestId, razorpay_order_id, razorpay_payment_id, razorpay_signature).",
        },
        400
      );
    }

    const { data: row, error: fetchErr } = await supabaseAdmin
      .from("new_supplier_payment_requests")
      .select("*")
      .eq("id", paymentRequestId)
      .maybeSingle();

    if (fetchErr || !row) {
      return jsonResponse(
        { ok: false, error: fetchErr?.message || "Payment request not found." },
        fetchErr ? 500 : 404
      );
    }

    if (String(row.manufacturer_user_id) !== user.id) {
      return jsonResponse(
        {
          ok: false,
          error: "Forbidden: only the assigned manufacturer for this order can verify payment.",
        },
        403
      );
    }

    // Idempotency
    if (
      normalizeSupplierPaymentStatus(row.status) === "PAID" &&
      String(row.razorpay_payment_id ?? "") === razorpayPaymentId
    ) {
      return jsonResponse({
        ok: true,
        idempotent: true,
        paymentRequest: mapSupplierPaymentRequestRow(row),
        orderPaymentStatus: "PAID",
      });
    }

    if (String(row.razorpay_order_id) !== razorpayOrderId) {
      return jsonResponse(
        { ok: false, error: "Razorpay Order ID does not match this payment request." },
        400
      );
    }

    // 1. Constant-time HMAC-SHA256 signature verification
    const sigOk = await verifyRazorpaySignatureHmac({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      keySecret: rzpCreds.keySecret,
    });

    const nowIso = new Date().toISOString();
    if (!sigOk) {
      await recordB2bHistory(supabaseAdmin, {
        paymentRequestId,
        purchaseOrderId: String(row.purchase_order_id),
        conversationId: String(row.conversation_id),
        supplierUserId: String(row.supplier_user_id),
        manufacturerUserId: String(row.manufacturer_user_id),
        amountInr: Number(row.agreed_amount_inr),
        amountPaise: Number(row.amount_paise),
        razorpayOrderId,
        razorpayPaymentId,
        paymentStatus: "FAILED",
        eventSource: "checkout_verify",
        failureReason: "Invalid Razorpay HMAC-SHA256 signature.",
        createdAt: nowIso,
      });

      return jsonResponse(
        {
          ok: false,
          error: "Payment signature verification failed. Order was NOT marked paid.",
        },
        400
      );
    }

    // 2. Fetch authoritative payment status from Razorpay Payments API
    const payRes = await rzpFetchPayment(rzpCreds, razorpayPaymentId);
    if (!payRes.ok) {
      return jsonResponse(
        { ok: false, error: `Razorpay payment verification failed: ${payRes.error}` },
        payRes.status
      );
    }

    const rzpPayment = payRes.payment;
    const paymentMethod = rzpPayment.method ? String(rzpPayment.method) : "razorpay";

    const match = validateRazorpayPaymentMatch({
      expectedRazorpayOrderId: String(row.razorpay_order_id),
      expectedAmountPaise: Number(row.amount_paise),
      expectedCurrency: String(row.currency || "INR"),
      expectedOrderId: String(row.purchase_order_id),
      actualRazorpayOrderId: rzpPayment.order_id,
      actualPaymentId: rzpPayment.id,
      actualAmountPaise: Number(rzpPayment.amount),
      actualCurrency: rzpPayment.currency,
      actualStatus: rzpPayment.status,
      notesPickleProOrderId: rzpPayment.notes?.picklepro_order_id,
    });

    if (!match.ok) {
      await supabaseAdmin
        .from("new_supplier_payment_requests")
        .update({
          status: match.resolvedStatus,
          razorpay_payment_id: razorpayPaymentId,
          failure_reason: match.error || "Razorpay payment validation failed.",
          updated_at: nowIso,
        })
        .eq("id", paymentRequestId)
        .neq("status", "PAID");

      await recordB2bHistory(supabaseAdmin, {
        paymentRequestId,
        purchaseOrderId: String(row.purchase_order_id),
        conversationId: String(row.conversation_id),
        supplierUserId: String(row.supplier_user_id),
        manufacturerUserId: String(row.manufacturer_user_id),
        amountInr: Number(row.agreed_amount_inr),
        amountPaise: Number(row.amount_paise),
        razorpayOrderId,
        razorpayPaymentId,
        paymentStatus: match.resolvedStatus,
        eventSource: "checkout_verify",
        failureReason: match.error || "Payment verification mismatch.",
        createdAt: nowIso,
      });

      await updateChatMessagePaymentMetadata(
        supabaseAdmin,
        row.chat_message_id,
        {
          paymentStatus: match.resolvedStatus,
          failureReason: match.error || "Payment verification mismatch.",
        },
        nowIso
      );

      return jsonResponse(
        { ok: false, error: match.error || "Payment verification failed. Order was NOT marked paid." },
        400
      );
    }

    const finalStatus = match.resolvedStatus === "PAID" ? "PAID" : "AUTHORIZED";
    const fin = await finalizeVerifiedB2bPayment(supabaseAdmin, {
      row,
      razorpayOrderId,
      razorpayPaymentId,
      paymentMethod,
      finalStatus,
      signatureVerified: true,
      eventSource: "checkout_verify",
      nowIso,
    });

    if (!fin.ok) {
      return jsonResponse({ ok: false, error: fin.error }, 500);
    }

    if (finalStatus === "AUTHORIZED") {
      return jsonResponse(
        {
          ok: false,
          captured: false,
          paymentRequest: mapSupplierPaymentRequestRow(fin.updatedReq),
          orderPaymentStatus: "AUTHORIZED",
          error:
            "Payment is authorized by your bank but not yet captured in Razorpay. Tap Check Payment Status shortly to confirm capture.",
        },
        409
      );
    }

    return jsonResponse({
      ok: true,
      paymentRequest: mapSupplierPaymentRequestRow(fin.updatedReq),
      orderPaymentStatus: "PAID",
    });
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Unable to verify Razorpay payment." },
      500
    );
  }
});
