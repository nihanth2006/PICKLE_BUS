import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
  rzpCreateOrder,
} from "../_shared/razorpay.ts";
import {
  appendCustomerPaymentEvent,
  computeTrustedCustomerTotals,
  generateInvoiceNumber,
  resolveCustomerProfileSnapshot,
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
    const existingOrderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";

    // Flow A: Retry / create Razorpay order for an existing unpaid customer_orders row owned by caller
    if (existingOrderId && (!Array.isArray(body?.items) || body.items.length === 0)) {
      const { data: existingOrder, error: ordErr } = await supabaseAdmin
        .from("customer_orders")
        .select("*")
        .eq("id", existingOrderId)
        .maybeSingle();

      if (ordErr) {
        return jsonResponse({ ok: false, error: ordErr.message }, 500);
      }
      if (!existingOrder) {
        return jsonResponse({ ok: false, error: "Customer order not found." }, 404);
      }
      if (String(existingOrder.user_id) !== user.id) {
        return jsonResponse({ ok: false, error: "Unauthorized access to order." }, 403);
      }

      const currentPayStatus = String(existingOrder.payment_status ?? "").toUpperCase();
      if (currentPayStatus === "PAID" || currentPayStatus === "SUCCESS") {
        return jsonResponse({ ok: false, error: "This order has already been PAID." }, 409);
      }

      const amountInPaise = Math.round(Number(existingOrder.total ?? 0) * 100);
      if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
        return jsonResponse({ ok: false, error: "Order amount must be at least ₹1.00." }, 400);
      }

      const rzpOrderRes = await rzpCreateOrder(rzpCreds, {
        amountPaise: amountInPaise,
        currency: "INR",
        receipt: existingOrderId,
        notes: {
          flow: "customer_checkout_retry",
          user_id: user.id,
          picklepro_order_id: existingOrderId,
        },
      });

      if (!rzpOrderRes.ok) {
        return jsonResponse(
          { ok: false, error: `Razorpay order creation failed: ${rzpOrderRes.error}` },
          rzpOrderRes.status
        );
      }

      const razorpayOrderId = String(rzpOrderRes.order.id);
      const nowIso = new Date().toISOString();
      const nextEvents = appendCustomerPaymentEvent(existingOrder.payment_events, {
        status: "CREATED",
        source: "create-payment-order",
        razorpayOrderId,
        amountPaise: amountInPaise,
        at: nowIso,
      });

      const { error: updErr } = await supabaseAdmin
        .from("customer_orders")
        .update({
          razorpay_order_id: razorpayOrderId,
          payment_status: "PENDING",
          payment_updated_at: nowIso,
          payment_events: nextEvents,
        })
        .eq("id", existingOrderId);

      if (updErr) {
        await supabaseAdmin
          .from("customer_orders")
          .update({ razorpay_order_id: razorpayOrderId, payment_status: "PENDING" })
          .eq("id", existingOrderId);
      }

      return jsonResponse({
        ok: true,
        orderId: existingOrderId,
        razorpayOrderId,
        amount: amountInPaise,
        currency: "INR",
        keyId: rzpCreds.keyId,
        razorpayMode: rzpCreds.mode,
      });
    }

    // Flow B: New cart checkout with trusted DB catalog pricing + stock validation
    const address =
      typeof body?.address === "string" && body.address.trim()
        ? body.address.trim()
        : "Default Delivery Address";
    const promoCode = typeof body?.promoCode === "string" ? body.promoCode.trim() : "";

    let rawItems = Array.isArray(body?.items) ? body.items : [];
    if (rawItems.length === 0) {
      const { data: dbCart, error: cartErr } = await supabaseAdmin
        .from("customer_cart_items")
        .select("*")
        .eq("user_id", user.id);

      if (cartErr) {
        return jsonResponse({ ok: false, error: cartErr.message }, 500);
      }
      rawItems = (dbCart ?? []).map((item: any) => ({
        productId: item.product_id,
        name: item.name,
        maker: item.maker || "MA INTI PACHALLU",
        sizeLabel: item.size_label,
        unitPrice: Number(item.unit_price),
        quantity: Number(item.quantity),
        image: item.image || "",
      }));
    }

    const totals = await computeTrustedCustomerTotals(supabaseAdmin, rawItems, promoCode);
    if (!totals.ok) {
      return jsonResponse(
        {
          ok: false,
          code: totals.code,
          error: totals.error,
          unavailableItems: totals.unavailableItems,
        },
        totals.status
      );
    }

    const orderId = `PP-C-${Math.floor(290000 + Math.random() * 900000)}`;
    const rzpOrderRes = await rzpCreateOrder(rzpCreds, {
      amountPaise: totals.amountInPaise,
      currency: "INR",
      receipt: orderId,
      notes: {
        flow: "customer_checkout",
        user_id: user.id,
        picklepro_order_id: orderId,
      },
    });

    if (!rzpOrderRes.ok) {
      return jsonResponse(
        { ok: false, error: `Razorpay order creation failed: ${rzpOrderRes.error}` },
        rzpOrderRes.status
      );
    }

    const razorpayOrderId = String(rzpOrderRes.order.id);
    const nowIso = new Date().toISOString();
    const dateLabel = nowIso.split("T")[0];
    const expectedDate = new Date(Date.now() + 5 * 86400000).toISOString().split("T")[0];
    const initialTimeline = [
      { label: "Order placed", timestamp: "Just now", completed: true },
      {
        label: "Awaiting payment verification",
        timestamp: "Pending",
        completed: false,
        current: true,
      },
    ];
    const initialEvents = [
      {
        status: "CREATED",
        source: "create-payment-order",
        razorpayOrderId,
        amountPaise: totals.amountInPaise,
        at: nowIso,
      },
    ];

    const customerSnap = await resolveCustomerProfileSnapshot(supabaseAdmin, user);
    const primaryMfgId = totals.items[0]?.manufacturerId ?? null;
    const primaryMfgProfileId = totals.items[0]?.manufacturerProfileId ?? null;
    const invoiceNumber = generateInvoiceNumber(orderId);

    const baseRow = {
      id: orderId,
      user_id: user.id,
      date_label: dateLabel,
      status: "PENDING",
      payment_status: "PENDING",
      expected_date: expectedDate,
      items: totals.items,
      subtotal: totals.subtotal,
      discount: totals.discount,
      tax: totals.tax,
      total: totals.total,
      address,
      payment_method: "Razorpay",
      razorpay_order_id: razorpayOrderId,
      timeline: initialTimeline,
    };

    let insRes = await supabaseAdmin.from("customer_orders").insert({
      ...baseRow,
      order_number: orderId,
      customer_profile_id: customerSnap.profileId,
      customer_name: customerSnap.name,
      customer_phone: customerSnap.phone,
      customer_email: customerSnap.email,
      manufacturer_id: primaryMfgId,
      manufacturer_profile_id: primaryMfgProfileId,
      invoice_number: invoiceNumber,
      razorpay_signature_verified: false,
      payment_events: initialEvents,
      payment_updated_at: nowIso,
    });

    // Graceful fallback if optional audit/routing columns haven't been added yet
    if (insRes.error && /column|schema cache/i.test(insRes.error.message)) {
      insRes = await supabaseAdmin.from("customer_orders").insert(baseRow);
    }

    if (insRes.error) {
      return jsonResponse(
        { ok: false, error: `Unable to initialize order record: ${insRes.error.message}` },
        500
      );
    }

    const itemPids = Array.from(new Set(totals.items.map((i) => i.productId).filter(Boolean)));
    const { data: validProds } =
      itemPids.length > 0
        ? await supabaseAdmin.from("customer_products").select("id").in("id", itemPids)
        : { data: [] };
    const validCatalogSet = new Set((validProds ?? []).map((p: any) => String(p.id)));

    for (const item of totals.items) {
      if (!validCatalogSet.has(item.productId)) continue;
      const baseItemRow = {
        order_id: orderId,
        product_id: item.productId,
        product_name: item.name,
        maker: item.maker,
        size_label: item.sizeLabel,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        image: item.image,
      };
      let { error: itemErr } = await supabaseAdmin.from("order_items").upsert(
        {
          ...baseItemRow,
          manufacturer_id: item.manufacturerId ?? primaryMfgId,
          manufacturer_profile_id: item.manufacturerProfileId ?? primaryMfgProfileId,
          weight_grams: item.weightGrams,
          item_subtotal: item.lineTotal,
          item_status: "NEW_ORDER",
        },
        { onConflict: "order_id,product_id,size_label" }
      );
      if (itemErr && /column|schema cache/i.test(itemErr.message)) {
        const retry = await supabaseAdmin
          .from("order_items")
          .upsert(baseItemRow, { onConflict: "order_id,product_id,size_label" });
        itemErr = retry.error;
      }
      if (itemErr) break;
    }

    return jsonResponse({
      ok: true,
      orderId,
      razorpayOrderId,
      amount: totals.amountInPaise,
      currency: "INR",
      keyId: rzpCreds.keyId,
      razorpayMode: rzpCreds.mode,
    });
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Internal server error." }, 500);
  }
});
