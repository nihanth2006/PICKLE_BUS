import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
  rzpFetchOrder,
  rzpFetchOrderPayments,
} from "../_shared/razorpay.ts";
import {
  appendCustomerPaymentEvent,
  buildVerifiedTimeline,
  enrichConfirmedCustomerOrder,
  mapCustomerOrderResponse,
} from "../_shared/customerOrders.ts";
import {
  canParticipantAccessConversation,
  finalizeVerifiedB2bPayment,
  mapSupplierPaymentRequestRow,
  normalizeSupplierPaymentStatus,
  recordB2bHistory,
  updateChatMessagePaymentMetadata,
} from "../_shared/b2bPayments.ts";

/**
 * Webhookless Razorpay reconciliation endpoint for BOTH:
 * - Customer orders (`scope: 'customer'`, `orderId` or `razorpayOrderId`)
 * - B2B supplier payment requests (`scope: 'b2b'`, `paymentRequestId` or `purchaseOrderId` or `razorpayOrderId`)
 *
 * Queries Razorpay's official Orders & Order Payments APIs directly:
 * - Only verified `captured` payments with exact amount & INR currency become `PAID`.
 * - `authorized` uncaptured payments become `AUTHORIZED` (never `PAID`).
 * - Confirmed Razorpay payment failures update `FAILED` with Razorpay's failure description.
 */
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
    const rawScope = String(body?.scope ?? "").trim().toLowerCase();
    const paymentRequestId =
      typeof body?.paymentRequestId === "string" ? body.paymentRequestId.trim() : "";
    const purchaseOrderId =
      typeof body?.purchaseOrderId === "string" ? body.purchaseOrderId.trim() : "";
    const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
    const razorpayOrderIdInput =
      typeof body?.razorpayOrderId === "string" ? body.razorpayOrderId.trim() : "";

    const scope: "b2b" | "customer" =
      rawScope === "b2b" || Boolean(paymentRequestId || purchaseOrderId)
        ? "b2b"
        : "customer";

    if (scope === "b2b") {
      let query = supabaseAdmin.from("new_supplier_payment_requests").select("*");
      if (paymentRequestId) {
        query = query.eq("id", paymentRequestId);
      } else if (purchaseOrderId) {
        query = query
          .eq("purchase_order_id", purchaseOrderId)
          .order("created_at", { ascending: false })
          .limit(1);
      } else if (razorpayOrderIdInput) {
        query = query.eq("razorpay_order_id", razorpayOrderIdInput);
      } else {
        return jsonResponse(
          {
            ok: false,
            error: "Provide paymentRequestId, purchaseOrderId, or razorpayOrderId for B2B reconciliation.",
          },
          400
        );
      }

      const { data: reqRow, error: reqErr } = await query.maybeSingle();
      if (reqErr) {
        return jsonResponse({ ok: false, error: reqErr.message }, 500);
      }
      if (!reqRow) {
        return jsonResponse({ ok: false, error: "Payment request not found." }, 404);
      }
      if (
        !canParticipantAccessConversation(user.id, {
          supplier_user_id: reqRow.supplier_user_id,
          manufacturer_user_id: reqRow.manufacturer_user_id,
        })
      ) {
        return jsonResponse({ ok: false, error: "Forbidden: participant access required." }, 403);
      }

      const currentStatus = normalizeSupplierPaymentStatus(reqRow.status);
      if (currentStatus === "PAID") {
        return jsonResponse({
          ok: true,
          reconciled: false,
          paymentStatus: "PAID",
          paymentRequest: mapSupplierPaymentRequestRow(reqRow),
        });
      }

      const rzpOrderId = String(reqRow.razorpay_order_id || "").trim();
      if (!rzpOrderId) {
        return jsonResponse({ ok: false, error: "Payment request has no Razorpay order ID." }, 400);
      }

      const [orderRes, paymentsRes] = await Promise.all([
        rzpFetchOrder(rzpCreds, rzpOrderId),
        rzpFetchOrderPayments(rzpCreds, rzpOrderId),
      ]);

      if (!paymentsRes.ok) {
        return jsonResponse({ ok: false, error: paymentsRes.error }, paymentsRes.status);
      }

      const expectedPaise = Number(reqRow.amount_paise ?? 0);
      const payments = paymentsRes.payments;
      const capturedPayment = payments.find(
        (p: any) =>
          String(p?.status || "").toLowerCase() === "captured" &&
          String(p?.currency || "").toUpperCase() === "INR" &&
          Number(p?.amount) === expectedPaise
      );

      const nowIso = new Date().toISOString();

      if (capturedPayment) {
        const fin = await finalizeVerifiedB2bPayment(supabaseAdmin, {
          row: reqRow,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: String(capturedPayment.id),
          paymentMethod: String(capturedPayment.method || "razorpay"),
          finalStatus: "PAID",
          signatureVerified: Boolean(reqRow.razorpay_signature_verified),
          eventSource: "status_reconcile",
          nowIso,
        });
        if (!fin.ok) {
          return jsonResponse({ ok: false, error: fin.error }, 500);
        }
        return jsonResponse({
          ok: true,
          reconciled: true,
          paymentStatus: "PAID",
          paymentRequest: mapSupplierPaymentRequestRow(fin.updatedReq),
        });
      }

      const authorizedPayment = payments.find(
        (p: any) =>
          String(p?.status || "").toLowerCase() === "authorized" &&
          String(p?.currency || "").toUpperCase() === "INR" &&
          Number(p?.amount) === expectedPaise
      );

      if (authorizedPayment) {
        const fin = await finalizeVerifiedB2bPayment(supabaseAdmin, {
          row: reqRow,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: String(authorizedPayment.id),
          paymentMethod: String(authorizedPayment.method || "razorpay"),
          finalStatus: "AUTHORIZED",
          signatureVerified: Boolean(reqRow.razorpay_signature_verified),
          eventSource: "status_reconcile",
          nowIso,
        });
        if (!fin.ok) {
          return jsonResponse({ ok: false, error: fin.error }, 500);
        }
        return jsonResponse({
          ok: true,
          reconciled: true,
          paymentStatus: "AUTHORIZED",
          message: "Payment is authorized by bank/issuer and awaiting capture in Razorpay.",
          paymentRequest: mapSupplierPaymentRequestRow(fin.updatedReq),
        });
      }

      const failedPayments = payments.filter(
        (p: any) => String(p?.status || "").toLowerCase() === "failed"
      );
      if (failedPayments.length > 0 && currentStatus !== "CANCELLED") {
        const latestFailed = failedPayments[failedPayments.length - 1];
        const reason = String(
          latestFailed?.error_description ||
            latestFailed?.error_reason ||
            "Razorpay reported payment attempt failed."
        ).trim();

        const { data: updatedFail } = await supabaseAdmin
          .from("new_supplier_payment_requests")
          .update({
            status: "FAILED",
            razorpay_payment_id: String(latestFailed?.id || reqRow.razorpay_payment_id || ""),
            failure_reason: reason,
            updated_at: nowIso,
          })
          .eq("id", String(reqRow.id))
          .neq("status", "PAID")
          .select("*")
          .maybeSingle();

        await recordB2bHistory(supabaseAdmin, {
          paymentRequestId: String(reqRow.id),
          purchaseOrderId: String(reqRow.purchase_order_id),
          conversationId: String(reqRow.conversation_id),
          supplierUserId: String(reqRow.supplier_user_id),
          manufacturerUserId: String(reqRow.manufacturer_user_id),
          amountInr: Number(reqRow.agreed_amount_inr),
          amountPaise: Number(reqRow.amount_paise),
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: latestFailed?.id ? String(latestFailed.id) : null,
          paymentStatus: "FAILED",
          eventSource: "status_reconcile",
          failureReason: reason,
          createdAt: nowIso,
        });

        await updateChatMessagePaymentMetadata(
          supabaseAdmin,
          reqRow.chat_message_id,
          { paymentStatus: "FAILED", failureReason: reason },
          nowIso
        );

        return jsonResponse({
          ok: true,
          reconciled: true,
          paymentStatus: "FAILED",
          message: reason,
          paymentRequest: mapSupplierPaymentRequestRow(updatedFail || reqRow),
        });
      }

      // Check expiry if no payments succeeded
      if (
        reqRow.expires_at &&
        Date.parse(String(reqRow.expires_at)) < Date.now() &&
        currentStatus === "PENDING"
      ) {
        const { data: expRow } = await supabaseAdmin
          .from("new_supplier_payment_requests")
          .update({ status: "EXPIRED", updated_at: nowIso })
          .eq("id", String(reqRow.id))
          .neq("status", "PAID")
          .select("*")
          .maybeSingle();

        await updateChatMessagePaymentMetadata(
          supabaseAdmin,
          reqRow.chat_message_id,
          { paymentStatus: "EXPIRED" },
          nowIso
        );

        return jsonResponse({
          ok: true,
          reconciled: true,
          paymentStatus: "EXPIRED",
          message: "Payment request expired without capture.",
          paymentRequest: mapSupplierPaymentRequestRow(expRow || reqRow),
        });
      }

      const rzpOrderStatus = orderRes.ok ? String(orderRes.order?.status || "") : "";
      return jsonResponse({
        ok: true,
        reconciled: false,
        paymentStatus: currentStatus,
        razorpayOrderStatus: rzpOrderStatus,
        message: "Payment is still awaiting completion in Razorpay.",
        paymentRequest: mapSupplierPaymentRequestRow(reqRow),
      });
    }

    // CUSTOMER RECONCILIATION SCOPE
    let custQuery = supabaseAdmin.from("customer_orders").select("*");
    if (orderId) {
      custQuery = custQuery.eq("id", orderId);
    } else if (razorpayOrderIdInput) {
      custQuery = custQuery.eq("razorpay_order_id", razorpayOrderIdInput);
    } else {
      return jsonResponse(
        { ok: false, error: "Provide orderId or razorpayOrderId to check customer payment status." },
        400
      );
    }

    const { data: orderRow, error: custErr } = await custQuery.maybeSingle();
    if (custErr) {
      return jsonResponse({ ok: false, error: custErr.message }, 500);
    }
    if (!orderRow) {
      return jsonResponse({ ok: false, error: "Customer order not found." }, 404);
    }
    if (String(orderRow.user_id) !== user.id) {
      return jsonResponse({ ok: false, error: "Unauthorized access to order." }, 403);
    }

    const curPayStatus = String(orderRow.payment_status ?? "").toUpperCase();
    if (curPayStatus === "PAID" || curPayStatus === "SUCCESS") {
      return jsonResponse({
        ok: true,
        reconciled: false,
        orderId: String(orderRow.id),
        paymentStatus: "PAID",
        order: mapCustomerOrderResponse(orderRow),
      });
    }

    const rzpOrderId = String(orderRow.razorpay_order_id || "").trim();
    if (!rzpOrderId) {
      return jsonResponse({
        ok: true,
        reconciled: false,
        orderId: String(orderRow.id),
        paymentStatus: curPayStatus || "PENDING",
        message: "Order does not have a Razorpay order ID yet.",
      });
    }

    const paymentsRes = await rzpFetchOrderPayments(rzpCreds, rzpOrderId);
    if (!paymentsRes.ok) {
      return jsonResponse({ ok: false, error: paymentsRes.error }, paymentsRes.status);
    }

    const expectedPaise = Math.round(Number(orderRow.total ?? 0) * 100);
    const payments = paymentsRes.payments;
    const capturedPayment = payments.find(
      (p: any) =>
        String(p?.status || "").toLowerCase() === "captured" &&
        String(p?.currency || "").toUpperCase() === "INR" &&
        Number(p?.amount) === expectedPaise
    );

    const nowIso = new Date().toISOString();
    if (capturedPayment) {
      const paymentId = String(capturedPayment.id);
      const timeline = buildVerifiedTimeline(
        orderRow.timeline,
        "Payment confirmed via Razorpay status check"
      );
      const events = appendCustomerPaymentEvent(orderRow.payment_events, {
        status: "PAID",
        source: "check-payment-status",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: paymentId,
        amountPaise: expectedPaise,
        at: nowIso,
      });

      const baseFields = {
        payment_status: "PAID",
        status: "CONFIRMED",
        payment_method: "Razorpay (Online)",
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: paymentId,
        paid_at: nowIso,
        timeline,
      };

      let updRes = await supabaseAdmin
        .from("customer_orders")
        .update({
          ...baseFields,
          payment_failure_reason: null,
          payment_events: events,
          payment_updated_at: nowIso,
        })
        .eq("id", String(orderRow.id))
        .select("*")
        .single();

      if (updRes.error && /column|schema cache/i.test(updRes.error.message)) {
        updRes = await supabaseAdmin
          .from("customer_orders")
          .update(baseFields)
          .eq("id", String(orderRow.id))
          .select("*")
          .single();
      }

      await supabaseAdmin.from("customer_cart_items").delete().eq("user_id", user.id);

      await enrichConfirmedCustomerOrder(supabaseAdmin, {
        orderId: String(orderRow.id),
        customerUser: user,
        address: String(orderRow.address || "Default Delivery Address"),
        items: Array.isArray(orderRow.items) ? orderRow.items : [],
        subtotal: Number(orderRow.subtotal ?? 0),
        discount: Number(orderRow.discount ?? 0),
        tax: Number(orderRow.tax ?? 0),
        total: Number(orderRow.total ?? 0),
        razorpayPaymentId: paymentId,
        nowIso,
      });

      return jsonResponse({
        ok: true,
        reconciled: true,
        orderId: String(orderRow.id),
        paymentStatus: "PAID",
        razorpayPaymentId: paymentId,
        order: mapCustomerOrderResponse(updRes.data || orderRow),
      });
    }

    const authorizedPayment = payments.find(
      (p: any) =>
        String(p?.status || "").toLowerCase() === "authorized" &&
        String(p?.currency || "").toUpperCase() === "INR" &&
        Number(p?.amount) === expectedPaise
    );

    if (authorizedPayment) {
      const events = appendCustomerPaymentEvent(orderRow.payment_events, {
        status: "AUTHORIZED",
        source: "check-payment-status",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: String(authorizedPayment.id),
        amountPaise: expectedPaise,
        reason: "Authorized by bank but not yet captured.",
        at: nowIso,
      });
      try {
        await supabaseAdmin
          .from("customer_orders")
          .update({
            payment_status: "AUTHORIZED",
            razorpay_payment_id: String(authorizedPayment.id),
            payment_failure_reason: "Authorized by bank and awaiting capture.",
            payment_events: events,
            payment_updated_at: nowIso,
          })
          .eq("id", String(orderRow.id));
      } catch {
        // Non-fatal audit update
      }

      return jsonResponse({
        ok: true,
        reconciled: true,
        orderId: String(orderRow.id),
        paymentStatus: "AUTHORIZED",
        message: "Payment is authorized by your bank and awaiting capture in Razorpay.",
      });
    }

    const failedPayments = payments.filter(
      (p: any) => String(p?.status || "").toLowerCase() === "failed"
    );
    if (failedPayments.length > 0) {
      const latestFailed = failedPayments[failedPayments.length - 1];
      const reason = String(
        latestFailed?.error_description ||
          latestFailed?.error_reason ||
          "Razorpay payment attempt failed."
      ).trim();

      const events = appendCustomerPaymentEvent(orderRow.payment_events, {
        status: "FAILED",
        source: "check-payment-status",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: latestFailed?.id ? String(latestFailed.id) : null,
        reason,
        at: nowIso,
      });

      try {
        await supabaseAdmin
          .from("customer_orders")
          .update({
            payment_status: "FAILED",
            razorpay_payment_id: latestFailed?.id ? String(latestFailed.id) : orderRow.razorpay_payment_id,
            payment_failure_reason: reason,
            payment_events: events,
            payment_updated_at: nowIso,
          })
          .eq("id", String(orderRow.id))
          .neq("payment_status", "PAID");
      } catch {
        // Non-fatal audit update
      }

      return jsonResponse({
        ok: true,
        reconciled: true,
        orderId: String(orderRow.id),
        paymentStatus: "FAILED",
        message: reason,
      });
    }

    return jsonResponse({
      ok: true,
      reconciled: false,
      orderId: String(orderRow.id),
      paymentStatus: curPayStatus || "PENDING",
      message: "No completed payment found in Razorpay yet.",
    });
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Internal server error." }, 500);
  }
});
