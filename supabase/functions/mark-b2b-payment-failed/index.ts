import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
  rzpFetchOrderPayments,
} from "../_shared/razorpay.ts";
import {
  finalizeVerifiedB2bPayment,
  mapSupplierPaymentRequestRow,
  normalizeSupplierPaymentStatus,
  recordB2bHistory,
  updateChatMessagePaymentMetadata,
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

    const { user, supabaseAdmin } = auth;
    const body = await req.json().catch(() => ({}));
    const paymentRequestId = String(body?.paymentRequestId ?? "").trim();
    const failureReason = String(body?.reason ?? "Payment failed during checkout").trim();
    const isCancelledOnly = Boolean(body?.cancelledOnly);

    if (!paymentRequestId) {
      return jsonResponse({ ok: false, error: "paymentRequestId is required." }, 400);
    }

    const { data: row, error } = await supabaseAdmin
      .from("new_supplier_payment_requests")
      .select("*")
      .eq("id", paymentRequestId)
      .maybeSingle();

    if (error || !row) {
      return jsonResponse(
        { ok: false, error: error?.message || "Payment request not found." },
        error ? 500 : 404
      );
    }

    if (String(row.manufacturer_user_id) !== user.id) {
      return jsonResponse({ ok: false, error: "Forbidden." }, 403);
    }

    if (normalizeSupplierPaymentStatus(row.status) === "PAID") {
      return jsonResponse({ ok: true, paymentRequest: mapSupplierPaymentRequestRow(row) });
    }

    // Closing modal keeps PENDING so user can retry Pay Now
    if (isCancelledOnly) {
      return jsonResponse({ ok: true, paymentRequest: mapSupplierPaymentRequestRow(row) });
    }

    // Never overwrite a payment that actually succeeded or authorized in Razorpay
    const rzpCreds = resolveRazorpaySecrets();
    const nowIso = new Date().toISOString();
    if (rzpCreds.ok && row.razorpay_order_id) {
      const paymentsRes = await rzpFetchOrderPayments(rzpCreds, String(row.razorpay_order_id));
      if (paymentsRes.ok) {
        const expectedPaise = Number(row.amount_paise ?? 0);
        const captured = paymentsRes.payments.find(
          (p: any) =>
            String(p?.status || "").toLowerCase() === "captured" &&
            String(p?.currency || "").toUpperCase() === "INR" &&
            Number(p?.amount) === expectedPaise
        );
        if (captured) {
          const fin = await finalizeVerifiedB2bPayment(supabaseAdmin, {
            row,
            razorpayOrderId: String(row.razorpay_order_id),
            razorpayPaymentId: String(captured.id),
            paymentMethod: String(captured.method || "razorpay"),
            finalStatus: "PAID",
            signatureVerified: Boolean(row.razorpay_signature_verified),
            eventSource: "status_reconcile",
            nowIso,
          });
          if (fin.ok) {
            return jsonResponse({
              ok: true,
              reconciledToPaid: true,
              paymentRequest: mapSupplierPaymentRequestRow(fin.updatedReq),
            });
          }
        }
      }
    }

    const { data: updated } = await supabaseAdmin
      .from("new_supplier_payment_requests")
      .update({
        status: "FAILED",
        failure_reason: failureReason,
        updated_at: nowIso,
      })
      .eq("id", paymentRequestId)
      .neq("status", "PAID")
      .select("*")
      .maybeSingle();

    await recordB2bHistory(supabaseAdmin, {
      paymentRequestId,
      purchaseOrderId: String(row.purchase_order_id),
      conversationId: String(row.conversation_id),
      supplierUserId: String(row.supplier_user_id),
      manufacturerUserId: String(row.manufacturer_user_id),
      amountInr: Number(row.agreed_amount_inr),
      amountPaise: Number(row.amount_paise),
      razorpayOrderId: String(row.razorpay_order_id),
      paymentStatus: "FAILED",
      eventSource: "checkout_verify",
      failureReason,
      createdAt: nowIso,
    });

    await updateChatMessagePaymentMetadata(
      supabaseAdmin,
      row.chat_message_id,
      { paymentStatus: "FAILED", failureReason },
      nowIso
    );

    return jsonResponse({
      ok: true,
      paymentRequest: updated
        ? mapSupplierPaymentRequestRow(updated)
        : mapSupplierPaymentRequestRow(row),
    });
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Unable to record payment failure." },
      500
    );
  }
});
