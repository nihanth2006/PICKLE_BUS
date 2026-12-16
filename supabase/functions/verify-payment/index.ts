import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
  rzpFetchPayment,
  verifyRazorpaySignatureHmac,
} from "../_shared/razorpay.ts";
import {
  appendCustomerPaymentEvent,
  buildVerifiedTimeline,
  enrichConfirmedCustomerOrder,
  mapCustomerOrderResponse,
} from "../_shared/customerOrders.ts";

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
    const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
    const razorpayOrderId =
      typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
    const razorpayPaymentId =
      typeof body?.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
    const razorpaySignature =
      typeof body?.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";

    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return jsonResponse(
        {
          ok: false,
          error:
            "Missing required payment verification parameters (orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature).",
        },
        400
      );
    }

    // 1. Fetch order & enforce caller ownership
    const { data: orderRow, error: ordErr } = await supabaseAdmin
      .from("customer_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (ordErr) {
      return jsonResponse({ ok: false, error: ordErr.message }, 500);
    }
    if (!orderRow) {
      return jsonResponse({ ok: false, error: `Order (${orderId}) not found.` }, 404);
    }
    if (String(orderRow.user_id) !== user.id) {
      return jsonResponse({ ok: false, error: "Unauthorized access to order." }, 403);
    }
    if (orderRow.razorpay_order_id && String(orderRow.razorpay_order_id) !== razorpayOrderId) {
      return jsonResponse(
        { ok: false, error: "Razorpay order ID mismatch for this order." },
        400
      );
    }

    // 2. Idempotency check if already verified as PAID
    const currentPayStatus = String(orderRow.payment_status ?? "").toUpperCase();
    if (
      (currentPayStatus === "PAID" || currentPayStatus === "SUCCESS") &&
      String(orderRow.razorpay_payment_id ?? "") === razorpayPaymentId
    ) {
      return jsonResponse({
        ok: true,
        idempotent: true,
        orderId,
        paymentStatus: "PAID",
        order: mapCustomerOrderResponse(orderRow),
      });
    }

    // 3. Constant-time HMAC-SHA256 signature verification
    const signatureValid = await verifyRazorpaySignatureHmac({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      keySecret: rzpCreds.keySecret,
    });

    const nowIso = new Date().toISOString();
    if (!signatureValid) {
      const failEvents = appendCustomerPaymentEvent(orderRow.payment_events, {
        status: "FAILED",
        source: "verify-payment",
        razorpayOrderId,
        razorpayPaymentId,
        reason: "Invalid Razorpay HMAC-SHA256 signature.",
        at: nowIso,
      });
      try {
        await supabaseAdmin
          .from("customer_orders")
          .update({
            payment_failure_reason: "Invalid Razorpay signature.",
            payment_events: failEvents,
            payment_updated_at: nowIso,
          })
          .eq("id", orderId);
      } catch {
        // Non-fatal audit update
      }

      return jsonResponse(
        {
          ok: false,
          error: "Invalid payment signature verification failed. Order was NOT marked paid.",
        },
        400
      );
    }

    // 4. Fetch authoritative payment record directly from Razorpay Payments API
    const payRes = await rzpFetchPayment(rzpCreds, razorpayPaymentId);
    if (!payRes.ok) {
      return jsonResponse(
        {
          ok: false,
          error: `Razorpay payment API verification failed: ${payRes.error}`,
        },
        payRes.status
      );
    }

    const rzpPayment = payRes.payment;
    const expectedPaise = Math.round(Number(orderRow.total ?? 0) * 100);
    const actualOrderId = String(rzpPayment.order_id ?? "").trim();
    const actualCurrency = String(rzpPayment.currency ?? "").trim().toUpperCase();
    const actualAmount = Number(rzpPayment.amount);
    const actualStatus = String(rzpPayment.status ?? "").trim().toLowerCase();

    if (actualOrderId !== razorpayOrderId) {
      return jsonResponse(
        { ok: false, error: "Razorpay payment does not belong to this Razorpay order ID." },
        400
      );
    }
    if (actualCurrency !== "INR") {
      return jsonResponse(
        { ok: false, error: `Invalid payment currency: expected INR, got ${actualCurrency}.` },
        400
      );
    }
    if (!Number.isFinite(actualAmount) || actualAmount !== expectedPaise) {
      return jsonResponse(
        {
          ok: false,
          error: `Payment amount mismatch: expected ${expectedPaise} paise, received ${actualAmount} paise.`,
        },
        400
      );
    }

    // NEVER mark PAID unless Razorpay confirms status === 'captured'
    if (actualStatus === "authorized") {
      const authEvents = appendCustomerPaymentEvent(orderRow.payment_events, {
        status: "AUTHORIZED",
        source: "verify-payment",
        razorpayOrderId,
        razorpayPaymentId,
        amountPaise: actualAmount,
        reason: "Authorized by bank but not yet captured by Razorpay.",
        at: nowIso,
      });
      const authUpdate = await supabaseAdmin
        .from("customer_orders")
        .update({
          payment_status: "AUTHORIZED",
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature_verified: true,
          payment_failure_reason: "Payment is authorized by bank and awaiting capture.",
          payment_events: authEvents,
          payment_updated_at: nowIso,
        })
        .eq("id", orderId);

      if (authUpdate.error) {
        await supabaseAdmin
          .from("customer_orders")
          .update({
            payment_status: "AUTHORIZED",
            razorpay_order_id: razorpayOrderId,
            razorpay_payment_id: razorpayPaymentId,
          })
          .eq("id", orderId);
      }

      return jsonResponse(
        {
          ok: false,
          paymentStatus: "AUTHORIZED",
          captured: false,
          orderId,
          error:
            "Payment is authorized by your bank but not yet captured in Razorpay. Tap Check Payment Status shortly to confirm capture.",
        },
        409
      );
    }

    if (actualStatus === "failed") {
      const reason =
        String(rzpPayment.error_description || rzpPayment.error_reason || "Payment failed in Razorpay.").trim();
      const failEvents = appendCustomerPaymentEvent(orderRow.payment_events, {
        status: "FAILED",
        source: "verify-payment",
        razorpayOrderId,
        razorpayPaymentId,
        amountPaise: actualAmount,
        reason,
        at: nowIso,
      });
      await supabaseAdmin
        .from("customer_orders")
        .update({
          payment_status: "FAILED",
          razorpay_payment_id: razorpayPaymentId,
          payment_failure_reason: reason,
          payment_events: failEvents,
          payment_updated_at: nowIso,
        })
        .eq("id", orderId)
        .neq("payment_status", "PAID");

      return jsonResponse({ ok: false, paymentStatus: "FAILED", error: reason }, 400);
    }

    if (actualStatus !== "captured") {
      return jsonResponse(
        {
          ok: false,
          paymentStatus: actualStatus.toUpperCase() || "PENDING",
          error: `Payment status is "${actualStatus || "unknown"}" and is not captured yet.`,
        },
        409
      );
    }

    // 5. Captured & verified -> mark PAID & CONFIRMED
    const verifiedTimeline = buildVerifiedTimeline(
      orderRow.timeline,
      "Payment verified via Razorpay"
    );
    const paidEvents = appendCustomerPaymentEvent(orderRow.payment_events, {
      status: "PAID",
      source: "verify-payment",
      razorpayOrderId,
      razorpayPaymentId,
      amountPaise: actualAmount,
      at: nowIso,
    });

    const basePaidFields = {
      payment_status: "PAID",
      status: "CONFIRMED",
      payment_method: "Razorpay (Online)",
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      paid_at: nowIso,
      timeline: verifiedTimeline,
    };

    let updRes = await supabaseAdmin
      .from("customer_orders")
      .update({
        ...basePaidFields,
        razorpay_signature_verified: true,
        payment_failure_reason: null,
        payment_events: paidEvents,
        payment_updated_at: nowIso,
      })
      .eq("id", orderId)
      .select("*")
      .single();

    if (updRes.error && /column|schema cache/i.test(updRes.error.message)) {
      updRes = await supabaseAdmin
        .from("customer_orders")
        .update(basePaidFields)
        .eq("id", orderId)
        .select("*")
        .single();
    }

    if (updRes.error || !updRes.data) {
      return jsonResponse(
        { ok: false, error: updRes.error?.message || "Failed to update verified order." },
        500
      );
    }

    // 6. Clear customer cart + enrich order (manufacturer routing, FEFO/FIFO allocation, invoice, notifications)
    await supabaseAdmin.from("customer_cart_items").delete().eq("user_id", user.id);

    await enrichConfirmedCustomerOrder(supabaseAdmin, {
      orderId,
      customerUser: user,
      address: String(orderRow.address || "Default Delivery Address"),
      items: Array.isArray(orderRow.items) ? orderRow.items : [],
      subtotal: Number(orderRow.subtotal ?? 0),
      discount: Number(orderRow.discount ?? 0),
      tax: Number(orderRow.tax ?? 0),
      total: Number(orderRow.total ?? 0),
      razorpayPaymentId,
      nowIso,
    });

    return jsonResponse({
      ok: true,
      orderId,
      paymentStatus: "PAID",
      order: mapCustomerOrderResponse(updRes.data),
    });
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Internal server error." }, 500);
  }
});
