import {
  authenticateRequestUser,
  getSupabaseAdminClient,
  handleCors,
  jsonResponse,
  parseJsonBody,
  requireApprovedManufacturerOrAdmin,
} from "../_shared/newSupabaseAuth.ts";

function evaluateProductAvailability(params: {
  isAvailable: boolean;
  manualOutOfStock: boolean;
  hasTrackedFinishedLots: boolean;
  saleableFinishedJars: number;
}): { isAvailable: boolean; reason: string } {
  if (params.manualOutOfStock || !params.isAvailable) {
    return { isAvailable: false, reason: "MANUALLY_MARKED_OUT_OF_STOCK" };
  }
  if (params.hasTrackedFinishedLots && params.saleableFinishedJars <= 0) {
    return { isAvailable: false, reason: "BATCH_STOCK_DEPLETED" };
  }
  return { isAvailable: true, reason: "IN_STOCK" };
}

async function fetchLiveProductStockMetrics(supabaseAdmin: any) {
  const { data: products, error: prodErr } = await supabaseAdmin
    .from("customer_products")
    .select("*")
    .order("name", { ascending: true });

  if (prodErr) {
    throw new Error(prodErr.message || "Unable to load customer_products.");
  }

  const todayIso = new Date().toISOString().split("T")[0];
  const lotStatsByProduct = new Map<string, { hasLots: boolean; sellableJars: number }>();

  const { data: lots, error: lotsErr } = await supabaseAdmin
    .from("finished_inventory_lots")
    .select(
      "product_id, accepted_jars, reserved_jars, sold_jars, published_to_customer_shop, expiry_date, release_status"
    );

  if (!lotsErr && Array.isArray(lots)) {
    for (const lot of lots) {
      const pid = String(lot.product_id || "");
      if (!pid) continue;
      const entry = lotStatsByProduct.get(pid) || { hasLots: false, sellableJars: 0 };
      entry.hasLots = true;
      const published = lot.published_to_customer_shop !== false;
      const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
      const released =
        !lot.release_status || String(lot.release_status).toUpperCase() === "RELEASED";
      if (published && notExpired && released) {
        const remaining = Math.max(
          0,
          Number(lot.accepted_jars || 0) -
            Number(lot.reserved_jars || 0) -
            Number(lot.sold_jars || 0)
        );
        entry.sellableJars += remaining;
      }
      lotStatsByProduct.set(pid, entry);
    }
  }

  const subscriberCountByProduct = new Map<string, number>();
  const { data: subs, error: subsErr } = await supabaseAdmin
    .from("new_customer_stock_notifications")
    .select("product_id, user_id, status")
    .eq("status", "SUBSCRIBED");

  if (!subsErr && Array.isArray(subs)) {
    const seen = new Map<string, Set<string>>();
    for (const row of subs) {
      const pid = String(row.product_id || "");
      const uid = String(row.user_id || "");
      if (!pid || !uid) continue;
      if (!seen.has(pid)) seen.set(pid, new Set<string>());
      seen.get(pid)!.add(uid);
    }
    for (const [pid, userSet] of seen.entries()) {
      subscriberCountByProduct.set(pid, userSet.size);
    }
  }

  return (products ?? []).map((row: any) => {
    const pid = String(row.id);
    const lotStat = lotStatsByProduct.get(pid) || { hasLots: false, sellableJars: 0 };
    const manualOutOfStock = Boolean(row.manual_out_of_stock);
    const rawIsAvailable = row.is_available !== false;
    const evaluation = evaluateProductAvailability({
      isAvailable: rawIsAvailable,
      manualOutOfStock,
      hasTrackedFinishedLots: lotStat.hasLots,
      saleableFinishedJars: lotStat.sellableJars,
    });
    return {
      id: pid,
      name: String(row.name || ""),
      subtitle: String(row.subtitle || ""),
      category: String(row.category || ""),
      price: Number(row.price || 0),
      weightLabel: String(row.weight_label || "250 g"),
      image: String(row.image || row.image_url || ""),
      isAvailable: evaluation.isAvailable,
      manualOutOfStock,
      availabilityReason: evaluation.reason,
      hasTrackedFinishedLots: lotStat.hasLots,
      saleableFinishedJars: lotStat.sellableJars,
      subscriberCount: subscriberCountByProduct.get(pid) || 0,
      availabilityUpdatedAt: row.availability_updated_at || null,
    };
  });
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    return jsonResponse({ ok: false, error: "Supabase service environment is not configured." }, 503);
  }

  const body = await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? "products").trim().toLowerCase();

  try {
    // Public catalog stock query (guests + authenticated shoppers)
    if (action === "products") {
      const products = await fetchLiveProductStockMetrics(supabaseAdmin);
      return jsonResponse({ ok: true, products });
    }

    // Public/customer cart validation
    if (action === "validate_cart") {
      const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
      const liveProducts = await fetchLiveProductStockMetrics(supabaseAdmin);
      const byId = new Map<string, any>(liveProducts.map((p: any) => [p.id, p]));
      const unavailableItems: Array<{ productId: string; name: string; reason: string }> = [];
      const qtyByProduct = new Map<string, number>();

      for (const item of items) {
        const pid = String(item?.productId || "").trim();
        if (!pid) continue;
        const qty = Math.max(1, Math.min(500, Math.floor(Number(item?.quantity || 1))));
        const live = byId.get(pid);
        if (!live) continue;
        const totalReq = (qtyByProduct.get(pid) ?? 0) + qty;
        qtyByProduct.set(pid, totalReq);
        if (!live.isAvailable || live.manualOutOfStock) {
          unavailableItems.push({
            productId: pid,
            name: live.name || String(item?.name || pid),
            reason: "Currently Out of Stock",
          });
        } else if (live.hasTrackedFinishedLots && live.saleableFinishedJars < totalReq) {
          unavailableItems.push({
            productId: pid,
            name: live.name || String(item?.name || pid),
            reason:
              live.saleableFinishedJars <= 0
                ? "Finished batch stock depleted"
                : `Only ${live.saleableFinishedJars} jars available`,
          });
        }
      }

      return jsonResponse({
        ok: true,
        valid: unavailableItems.length === 0,
        unavailableItems,
        products: liveProducts,
      });
    }

    // Approved Manufacturer / Admin availability toggle + back-in-stock alerts
    if (action === "manufacturer_update") {
      const auth = await requireApprovedManufacturerOrAdmin(req);
      if (!auth.ok) return auth.response;

      const productId = typeof body.productId === "string" ? body.productId.trim() : "";
      const isAvailable = body.isAvailable;
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 240) : "";

      if (!productId || typeof isAvailable !== "boolean") {
        return jsonResponse(
          { ok: false, error: "Valid productId and boolean isAvailable are required." },
          400
        );
      }

      const { data: existingProduct, error: lookupErr } = await supabaseAdmin
        .from("customer_products")
        .select("*")
        .eq("id", productId)
        .maybeSingle();

      if (lookupErr) return jsonResponse({ ok: false, error: lookupErr.message }, 500);
      if (!existingProduct) {
        return jsonResponse({ ok: false, error: "Selected pickle product does not exist." }, 404);
      }

      const productName = String(existingProduct.name || productId);

      if (isAvailable) {
        const todayIso = new Date().toISOString().split("T")[0];
        const { data: productLots } = await supabaseAdmin
          .from("finished_inventory_lots")
          .select(
            "accepted_jars, reserved_jars, sold_jars, published_to_customer_shop, expiry_date, release_status"
          )
          .eq("product_id", productId);

        let hasTracked = false;
        let sellable = 0;
        if (Array.isArray(productLots) && productLots.length > 0) {
          hasTracked = true;
          for (const lot of productLots) {
            const published = lot.published_to_customer_shop !== false;
            const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
            const released =
              !lot.release_status || String(lot.release_status).toUpperCase() === "RELEASED";
            if (published && notExpired && released) {
              sellable += Math.max(
                0,
                Number(lot.accepted_jars || 0) -
                  Number(lot.reserved_jars || 0) -
                  Number(lot.sold_jars || 0)
              );
            }
          }
        }

        if (hasTracked && sellable <= 0) {
          return jsonResponse(
            {
              ok: false,
              code: "NO_SALEABLE_FINISHED_STOCK",
              error: `Cannot mark ${productName} Available because there are 0 saleable finished jars in released lots.`,
            },
            409
          );
        }
      }

      const fullPayload: Record<string, any> = {
        is_available: isAvailable,
        manual_out_of_stock: !isAvailable,
        out_of_stock_reason: isAvailable ? null : reason || "Marked Out of Stock by Manufacturer",
        availability_updated_at: new Date().toISOString(),
        availability_updated_by: auth.user.id,
      };

      let updRes = await supabaseAdmin
        .from("customer_products")
        .update(fullPayload)
        .eq("id", productId)
        .select("*")
        .maybeSingle();

      if (updRes.error && /column .* does not exist|schema cache/i.test(updRes.error.message || "")) {
        updRes = await supabaseAdmin
          .from("customer_products")
          .update({ is_available: isAvailable })
          .eq("id", productId)
          .select("*")
          .maybeSingle();
      }
      if (updRes.error) {
        return jsonResponse({ ok: false, error: updRes.error.message }, 500);
      }

      let notifiedCount = 0;
      if (isAvailable) {
        const { data: activeSubs } = await supabaseAdmin
          .from("new_customer_stock_notifications")
          .select("id, user_id, product_id, status")
          .eq("product_id", productId)
          .eq("status", "SUBSCRIBED");

        if (Array.isArray(activeSubs) && activeSubs.length > 0) {
          const ids = activeSubs.map((s: any) => String(s.id));
          const { data: markedRows, error: markErr } = await supabaseAdmin
            .from("new_customer_stock_notifications")
            .update({ status: "NOTIFIED", updated_at: new Date().toISOString() })
            .in("id", ids)
            .eq("status", "SUBSCRIBED")
            .select("id, user_id");

          const uniqueUsers = new Set<string>(
            (!markErr && Array.isArray(markedRows) ? markedRows : activeSubs).map((r: any) =>
              String(r.user_id)
            )
          );

          for (const targetUid of uniqueUsers) {
            const { error: notifErr } = await supabaseAdmin.from("notifications").insert({
              id: `stock-notif-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
              user_id: targetUid,
              role: "customer",
              icon: "basket-outline",
              title: `${productName} is Back in Stock!`,
              body: `Good news — ${productName} is freshly available again. Order yours before this batch sells out.`,
              time_label: "Just now",
              target_route: `/customer/product/${productId}`,
              unread: true,
            });
            if (!notifErr) notifiedCount += 1;
          }
        }
      }

      const message = isAvailable
        ? notifiedCount > 0
          ? `${productName} is now Available. ${notifiedCount} waiting customer${notifiedCount === 1 ? "" : "s"} notified.`
          : `${productName} has been marked Available and is purchasable again.`
        : `${productName} has been marked Out of Stock. Customers will no longer be able to purchase it.`;

      return jsonResponse({
        ok: true,
        product: {
          id: productId,
          name: productName,
          isAvailable,
          manualOutOfStock: !isAvailable,
        },
        notifiedCount,
        message,
      });
    }

    // Customer-authenticated subscription actions
    if (action === "customer_subscriptions") {
      const auth = await authenticateRequestUser(req);
      if (!auth.ok) return auth.response;

      const { data: rows, error } = await supabaseAdmin
        .from("new_customer_stock_notifications")
        .select("id, user_id, product_id, status, created_at, updated_at")
        .eq("user_id", auth.user.id)
        .order("updated_at", { ascending: false });

      if (error) {
        if (/does not exist|relation/i.test(error.message || "")) {
          return jsonResponse({ ok: true, subscriptions: [] });
        }
        return jsonResponse({ ok: false, error: error.message }, 500);
      }

      const productIds = Array.from(new Set((rows ?? []).map((r: any) => String(r.product_id))));
      const productsById = new Map<string, any>();
      if (productIds.length > 0) {
        const { data: prods } = await supabaseAdmin
          .from("customer_products")
          .select("id, name, price, weight_label, image, image_url, is_available")
          .in("id", productIds);
        for (const p of prods ?? []) {
          productsById.set(String(p.id), p);
        }
      }

      const subscriptions = (rows ?? []).map((r: any) => {
        const prod = productsById.get(String(r.product_id));
        return {
          id: String(r.id),
          userId: String(r.user_id),
          productId: String(r.product_id),
          status: r.status === "NOTIFIED" ? "NOTIFIED" : "SUBSCRIBED",
          createdAt: r.created_at,
          updatedAt: r.updated_at,
          productName: prod?.name || r.product_id,
          productPrice: Number(prod?.price || 0),
          productWeight: prod?.weight_label || "250 g",
          productImage: prod?.image || prod?.image_url || "",
          productIsAvailable: prod ? prod.is_available !== false : false,
        };
      });

      return jsonResponse({ ok: true, subscriptions });
    }

    if (action === "notify_me_subscribe") {
      const auth = await authenticateRequestUser(req);
      if (!auth.ok) return auth.response;

      const productId = typeof body.productId === "string" ? body.productId.trim() : "";
      if (!productId) {
        return jsonResponse({ ok: false, error: "Product ID is required." }, 400);
      }

      const { data: product, error: prodErr } = await supabaseAdmin
        .from("customer_products")
        .select("id, name, is_available")
        .eq("id", productId)
        .maybeSingle();

      if (prodErr) return jsonResponse({ ok: false, error: prodErr.message }, 500);
      if (!product) return jsonResponse({ ok: false, error: "Product not found." }, 404);

      const { data: existing } = await supabaseAdmin
        .from("new_customer_stock_notifications")
        .select("id, status")
        .eq("user_id", auth.user.id)
        .eq("product_id", productId)
        .maybeSingle();

      if (existing && existing.status === "SUBSCRIBED") {
        return jsonResponse({
          ok: true,
          alreadySubscribed: true,
          subscription: {
            id: String(existing.id),
            userId: auth.user.id,
            productId,
            status: "SUBSCRIBED",
          },
          message: `We'll notify you when ${product.name} is available again.`,
        });
      }

      const subId = existing?.id
        ? String(existing.id)
        : `sub-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

      const { error: upsertErr } = await supabaseAdmin
        .from("new_customer_stock_notifications")
        .upsert(
          {
            id: subId,
            user_id: auth.user.id,
            product_id: productId,
            status: "SUBSCRIBED",
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,product_id" }
        );

      if (upsertErr) return jsonResponse({ ok: false, error: upsertErr.message }, 500);

      return jsonResponse({
        ok: true,
        alreadySubscribed: false,
        subscription: {
          id: subId,
          userId: auth.user.id,
          productId,
          status: "SUBSCRIBED",
        },
        message: `We'll notify you when ${product.name} is available again.`,
      });
    }

    if (action === "notify_me_unsubscribe") {
      const auth = await authenticateRequestUser(req);
      if (!auth.ok) return auth.response;

      const productId = typeof body.productId === "string" ? body.productId.trim() : "";
      if (!productId) {
        return jsonResponse({ ok: false, error: "Product ID is required." }, 400);
      }

      const { error } = await supabaseAdmin
        .from("new_customer_stock_notifications")
        .delete()
        .eq("user_id", auth.user.id)
        .eq("product_id", productId);

      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Stock availability operation failed." },
      500
    );
  }
});
