import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  parseJsonBody,
} from "../_shared/newSupabaseAuth.ts";

function normalizeOrderStatus(raw: unknown): string {
  const s = String(raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (s === "DELIVERED" || s === "COMPLETED") return "DELIVERED";
  return s || "NEW_ORDER";
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user } = auth;
  const callerId = user.id;
  const body = await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? (req.method === "GET" ? "list" : "create"))
    .trim()
    .toLowerCase();

  try {
    if (action === "list") {
      const { data, error } = await supabaseAdmin
        .from("customer_returns")
        .select("*")
        .eq("user_id", callerId)
        .order("created_at", { ascending: false });

      if (error) {
        return jsonResponse({ ok: false, error: error.message }, 500);
      }

      return jsonResponse({
        ok: true,
        returns: (data ?? []).map((row: any) => ({
          id: String(row.id),
          orderId: String(row.order_id),
          productName: String(row.product_name),
          reason: String(row.reason),
          notes: String(row.notes),
          status: row.status,
          image: row.image ?? undefined,
          createdAt: String(row.created_at_label || row.created_at || ""),
        })),
      });
    }

    if (action === "create") {
      const rawOrderId = String(body.orderId ?? "").trim();
      const productName = String(body.productName ?? "").trim().slice(0, 180);
      const reason = String(body.reason ?? "").trim().slice(0, 200);
      const notes = String(body.notes ?? "").trim().slice(0, 2000);
      const rawImage = typeof body.image === "string" ? body.image.trim() : "";
      let image: string | null = null;
      if (rawImage) {
        const lowerImg = rawImage.toLowerCase();
        if (
          lowerImg.startsWith("https://") ||
          lowerImg.startsWith("http://") ||
          lowerImg.startsWith("data:image/") ||
          rawImage.startsWith("/")
        ) {
          image = rawImage.slice(0, 2000);
        } else {
          return jsonResponse({ ok: false, error: "Invalid attachment image URL format." }, 400);
        }
      }

      if (!rawOrderId) {
        return jsonResponse(
          { ok: false, error: "Please select a valid order for your return request." },
          400
        );
      }
      if (!productName) {
        return jsonResponse({ ok: false, error: "Please select the item from your order." }, 400);
      }
      if (!reason) {
        return jsonResponse({ ok: false, error: "Please select a return reason." }, 400);
      }
      if (!notes) {
        return jsonResponse({ ok: false, error: "Please add brief details about the issue." }, 400);
      }

      const { data: ownedOrders, error: orderErr } = await supabaseAdmin
        .from("customer_orders")
        .select("id, user_id, order_number, status, manufacturer_id")
        .eq("user_id", callerId);

      if (orderErr) {
        return jsonResponse({ ok: false, error: orderErr.message }, 500);
      }

      const matchedOrder = (ownedOrders ?? []).find((row: any) => {
        const idVal = String(row.id ?? "").trim().toLowerCase();
        const numVal = String(row.order_number ?? "").trim().toLowerCase();
        const target = rawOrderId.toLowerCase();
        return idVal === target || (Boolean(numVal) && numVal === target);
      });

      if (!matchedOrder) {
        return jsonResponse(
          {
            ok: false,
            error: "Order not found in your account. You can only raise return tickets for your own orders.",
          },
          403
        );
      }

      const normalizedStatus = normalizeOrderStatus(matchedOrder.status);
      if (normalizedStatus !== "DELIVERED") {
        return jsonResponse(
          {
            ok: false,
            error: `Return & refund tickets can only be raised for delivered orders (current status: ${normalizedStatus}).`,
          },
          400
        );
      }

      const canonicalOrderId = String(matchedOrder.id);
      const canonicalOrderNumber = String(matchedOrder.order_number || matchedOrder.id);

      const { data: existingReturns, error: existingErr } = await supabaseAdmin
        .from("customer_returns")
        .select("id, order_id, product_name, status")
        .eq("user_id", callerId);

      if (!existingErr && Array.isArray(existingReturns)) {
        const duplicate = existingReturns.find((r: any) => {
          const ref = String(r.order_id ?? "").trim().toLowerCase();
          const sameOrder =
            ref === canonicalOrderId.toLowerCase() || ref === canonicalOrderNumber.toLowerCase();
          const sameProduct =
            String(r.product_name ?? "").trim().toLowerCase() === productName.toLowerCase();
          return sameOrder && sameProduct;
        });

        if (duplicate) {
          return jsonResponse(
            {
              ok: false,
              duplicate: true,
              error: `A return ticket (${duplicate.id}) has already been raised for this item in Order #${canonicalOrderNumber}.`,
            },
            409
          );
        }
      }

      const now = new Date();
      const months = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
      const createdAtLabel = `${String(now.getDate()).padStart(2, "0")} ${
        months[now.getMonth()]
      } ${now.getFullYear()}`;
      const returnId = `RET-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("customer_returns")
        .insert({
          id: returnId,
          user_id: callerId,
          order_id: canonicalOrderNumber,
          product_name: productName,
          reason,
          notes,
          status: "UNDER REVIEW",
          image,
          created_at_label: createdAtLabel,
        })
        .select("*")
        .single();

      if (insertErr) {
        return jsonResponse({ ok: false, error: insertErr.message }, 500);
      }

      // Notify assigned manufacturer about customer return ticket (non-fatal)
      if (matchedOrder.manufacturer_id) {
        try {
          await supabaseAdmin.from("notifications").upsert(
            {
              id: `N-RET-${returnId}`,
              user_id: String(matchedOrder.manufacturer_id),
              role: "manufacturer",
              icon: "return-up-back-outline",
              title: `Return Ticket ${returnId} Raised`,
              body: `Customer requested return for ${productName} in Order #${canonicalOrderNumber}: ${reason}.`,
              time_label: "Just now",
              target_route: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(
                canonicalOrderId
              )}`,
              unread: true,
            },
            { onConflict: "id", ignoreDuplicates: true }
          );
        } catch {
          // Non-fatal notification insert
        }
      }

      return jsonResponse(
        {
          ok: true,
          returnRequest: {
            id: String(inserted.id),
            orderId: String(inserted.order_id),
            productName: String(inserted.product_name),
            reason: String(inserted.reason),
            notes: String(inserted.notes),
            status: inserted.status,
            image: inserted.image ?? undefined,
            createdAt: String(inserted.created_at_label || createdAtLabel),
          },
        },
        201
      );
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Customer returns operation failed." },
      500
    );
  }
});
