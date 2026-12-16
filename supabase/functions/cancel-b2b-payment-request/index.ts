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
    const reason = String(body?.reason ?? "Cancelled by supplier").trim();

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

    if (String(row.supplier_user_id) !== user.id) {
      return jsonResponse(
        { ok: false, error: "Only the requesting supplier can cancel this payment request." },
        403
      );
    }

    const currentStatus = normalizeSupplierPaymentStatus(row.status);
    if (currentStatus === "PAID") {
      return jsonResponse(
        { ok: false, error: "Completed payments cannot be cancelled or modified." },
        409
      );
    }
    if (currentStatus === "CANCELLED") {
      return jsonResponse({
        ok: true,
        idempotent: true,
        paymentRequest: mapSupplierPaymentRequestRow(row),
      });
    }

    // Reconcile against Razorpay before cancelling so an already-captured payment is never wrongly cancelled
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
          return jsonResponse(
            {
              ok: false,
              error:
                "Payment was already captured in Razorpay and has been reconciled to PAID. It cannot be cancelled.",
              paymentRequest: fin.ok ? mapSupplierPaymentRequestRow(fin.updatedReq) : undefined,
            },
            409
          );
        }
      }
    }

    const { data: updated, error: updErr } = await supabaseAdmin
      .from("new_supplier_payment_requests")
      .update({
        status: "CANCELLED",
        failure_reason: reason,
        cancelled_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", paymentRequestId)
      .select("*")
      .single();

    if (updErr || !updated) {
      return jsonResponse(
        { ok: false, error: updErr?.message || "Unable to cancel payment request." },
        500
      );
    }

    await recordB2bHistory(supabaseAdmin, {
      paymentRequestId,
      purchaseOrderId: String(row.purchase_order_id),
      conversationId: String(row.conversation_id),
      supplierUserId: String(row.supplier_user_id),
      manufacturerUserId: String(row.manufacturer_user_id),
      amountInr: Number(row.agreed_amount_inr),
      amountPaise: Number(row.amount_paise),
      razorpayOrderId: String(row.razorpay_order_id),
      paymentStatus: "CANCELLED",
      eventSource: "supplier_cancel",
      failureReason: reason,
      createdAt: nowIso,
    });

    await supabaseAdmin
      .from("purchase_orders")
      .update({ payment_status: "UNPAID", updated_at: nowIso })
      .eq("id", String(row.purchase_order_id))
      .neq("payment_status", "PAID");

    await updateChatMessagePaymentMetadata(
      supabaseAdmin,
      row.chat_message_id,
      { paymentStatus: "CANCELLED", failureReason: reason },
      nowIso
    );

    return jsonResponse({
      ok: true,
      paymentRequest: mapSupplierPaymentRequestRow(updated),
    });
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Unable to cancel payment request." },
      500
    );
  }
});
