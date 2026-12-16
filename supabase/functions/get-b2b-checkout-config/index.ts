import {
  authenticateRequestUser,
  handleCors,
  jsonResponse,
  resolveRazorpaySecrets,
} from "../_shared/razorpay.ts";
import {
  isActiveSupplierPaymentStatus,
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

    const rzpCreds = resolveRazorpaySecrets();
    if (!rzpCreds.ok) {
      return jsonResponse({ ok: false, error: rzpCreds.error }, 503);
    }

    const { user, supabaseAdmin } = auth;
    const url = new URL(req.url);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const paymentRequestId = String(
      body?.paymentRequestId ?? url.searchParams.get("paymentRequestId") ?? ""
    ).trim();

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
      return jsonResponse(
        { ok: false, error: "Only the assigned manufacturer for this order can initiate payment." },
        403
      );
    }

    const currentStatus = normalizeSupplierPaymentStatus(row.status);
    if (currentStatus === "PAID") {
      return jsonResponse({ ok: false, error: "This payment request has already been PAID." }, 409);
    }
    if (!isActiveSupplierPaymentStatus(currentStatus)) {
      return jsonResponse(
        {
          ok: false,
          error: `Payment request is ${currentStatus} and cannot be paid. Ask the supplier to generate a new request.`,
        },
        409
      );
    }

    return jsonResponse({
      ok: true,
      keyId: rzpCreds.keyId,
      razorpayMode: rzpCreds.mode,
      razorpayOrderId: String(row.razorpay_order_id),
      amountPaise: Number(row.amount_paise),
      agreedAmountInr: Number(row.agreed_amount_inr),
      currency: "INR",
      orderId: String(row.purchase_order_id),
      paymentRequestId: String(row.id),
      supplierName: String(row.supplier_name || "Verified Supplier"),
      description: String(row.description || `Order ${row.purchase_order_id}`),
    });
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Unable to prepare Razorpay checkout." },
      500
    );
  }
});
