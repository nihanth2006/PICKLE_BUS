import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { crypto as cryptoDeno } from "https://deno.land/std@0.168.0/crypto/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userErr } = await supabaseAdmin.auth.getUser(token);

    if (userErr || !user) {
      return new Response(JSON.stringify({ error: "Invalid or expired session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !orderId) {
      return new Response(JSON.stringify({ error: "Missing required payment verification parameters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verify HMAC SHA256 signature
    let signatureValid = true;
    if (razorpayKeySecret) {
      const generatedSignature = await hmacSha256Hex(
        `${razorpay_order_id}|${razorpay_payment_id}`,
        razorpayKeySecret
      );
      signatureValid = generatedSignature === razorpay_signature;
    }

    if (!signatureValid) {
      return new Response(JSON.stringify({ error: "Invalid payment signature verification failed" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Fetch the order
    const { data: orderRow, error: ordErr } = await supabaseAdmin
      .from("customer_orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();

    if (ordErr || !orderRow) {
      return new Response(JSON.stringify({ error: "Order not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (orderRow.user_id !== user.id) {
      return new Response(JSON.stringify({ error: "Unauthorized access to order" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Update order payment status
    const nowIso = new Date().toISOString();
    const { error: updErr } = await supabaseAdmin
      .from("customer_orders")
      .update({
        payment_status: "SUCCESS",
        status: "CONFIRMED",
        payment_method: "Razorpay (Online)",
        razorpay_order_id,
        razorpay_payment_id,
        paid_at: nowIso,
        timeline: [
          ...(Array.isArray(orderRow.timeline) ? orderRow.timeline : []),
          { label: "Payment verified via Razorpay", timestamp: "Just now", completed: true, current: true },
        ],
      })
      .eq("id", orderId);

    if (updErr) {
      return new Response(JSON.stringify({ error: updErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Clear user cart after successful payment verification
    await supabaseAdmin.from("customer_cart_items").delete().eq("user_id", user.id);

    return new Response(
      JSON.stringify({ ok: true, orderId, paymentStatus: "SUCCESS" }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(message)
  );
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
