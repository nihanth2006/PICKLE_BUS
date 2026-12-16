import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
} from "../_shared/razorpay.ts";
import {
  canParticipantAccessConversation,
  fetchConversationEligiblePurchaseOrders,
  isActiveSupplierPaymentStatus,
  isMissingSupplierPaymentTableErr,
  mapSupplierPaymentHistoryRow,
  mapSupplierPaymentRequestRow,
  normalizeSupplierPaymentStatus,
} from "../_shared/b2bPayments.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== "POST" && req.method !== "GET") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405);
  }

  try {
    const auth = await authenticateRequestUser(req);
    if (!auth.ok) return auth.response;

    const { user, supabaseAdmin } = auth;
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const conversationId = String(
      body?.conversationId ?? url.searchParams.get("conversationId") ?? ""
    ).trim();
    const orderId = String(body?.orderId ?? url.searchParams.get("orderId") ?? "").trim();

    if (!conversationId) {
      return jsonResponse({ ok: false, error: "conversationId is required." }, 400);
    }

    const { data: conv, error: convErr } = await supabaseAdmin
      .from("new_business_conversations")
      .select("*")
      .eq("id", conversationId)
      .maybeSingle();

    if (convErr || !conv) {
      return jsonResponse(
        { ok: false, error: convErr?.message || "Conversation not found." },
        convErr ? 500 : 404
      );
    }

    if (!canParticipantAccessConversation(user.id, conv)) {
      return jsonResponse({ ok: false, error: "Forbidden: participant access required." }, 403);
    }

    const supId = String(conv.supplier_user_id);
    const mfgId = String(conv.manufacturer_user_id);

    // 1. Load eligible orders for this conversation
    const matchedOrders = await fetchConversationEligiblePurchaseOrders(
      supabaseAdmin,
      supId,
      mfgId
    );
    const orderIds = matchedOrders.map((o: any) => String(o.id));
    const activeByOrder = new Map<string, string>();
    if (orderIds.length > 0) {
      const { data: existingReqs } = await supabaseAdmin
        .from("new_supplier_payment_requests")
        .select("id, purchase_order_id, status")
        .in("purchase_order_id", orderIds);

      for (const r of existingReqs ?? []) {
        const st = normalizeSupplierPaymentStatus(r.status);
        if (isActiveSupplierPaymentStatus(st)) {
          activeByOrder.set(String(r.purchase_order_id), String(r.id));
        }
      }
    }

    const orders = matchedOrders.map((po: any) => {
      const id = String(po.id);
      return {
        id,
        productName: String(po.raw_material || po.ingredient_name || "Raw Material"),
        quantity: Number(po.quantity ?? po.quantity_ordered ?? 0),
        unit: String(po.unit || "kg"),
        pricePerUnit: Number(po.price_per_unit ?? po.agreed_price_per_unit ?? 0),
        totalValue: Number(po.total_value ?? 0),
        status: String(po.status || "CONFIRMED"),
        paymentStatus: String(po.payment_status || "UNPAID"),
        createdAt: String(po.created_at || new Date().toISOString()),
        hasActivePaymentRequest: activeByOrder.has(id),
        activePaymentRequestId: activeByOrder.get(id) ?? null,
      };
    });

    // 2. Load payment requests & history
    let reqQuery = supabaseAdmin
      .from("new_supplier_payment_requests")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(50);

    let histQuery = supabaseAdmin
      .from("new_supplier_payment_history")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (orderId) {
      reqQuery = reqQuery.eq("purchase_order_id", orderId);
      histQuery = histQuery.eq("purchase_order_id", orderId);
    }

    const [reqsRes, histRes] = await Promise.all([reqQuery, histQuery]);
    const rzpCreds = resolveRazorpaySecrets();

    if (reqsRes.error && isMissingSupplierPaymentTableErr(reqsRes.error)) {
      return jsonResponse({
        ok: true,
        orders,
        paymentRequests: [],
        history: [],
        migrationRequired: true,
        razorpayConfigured: rzpCreds.ok,
        razorpayMode: rzpCreds.mode,
      });
    }
    if (reqsRes.error) {
      return jsonResponse({ ok: false, error: reqsRes.error.message }, 500);
    }

    return jsonResponse({
      ok: true,
      orders,
      paymentRequests: (reqsRes.data ?? []).map(mapSupplierPaymentRequestRow),
      history: histRes.error ? [] : (histRes.data ?? []).map(mapSupplierPaymentHistoryRow),
      razorpayConfigured: rzpCreds.ok,
      razorpayMode: rzpCreds.mode,
    });
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Unable to load B2B payment data." }, 500);
  }
});
