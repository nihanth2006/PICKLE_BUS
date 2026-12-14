import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-razorpay-signature",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") ?? "";

    const signature = req.headers.get("x-razorpay-signature") || "";
    const rawBody = await req.text();

    if (webhookSecret && signature) {
      const generatedSignature = await hmacSha256Hex(rawBody, webhookSecret);
      if (generatedSignature !== signature) {
        return new Response(JSON.stringify({ error: "Invalid webhook signature" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const event = JSON.parse(rawBody);
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    const eventType = event.event;
    const payloadEntity = event.payload?.payment?.entity || event.payload?.order?.entity;

    if (!payloadEntity) {
      return new Response(JSON.stringify({ received: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const razorpayOrderId = payloadEntity.order_id || payloadEntity.id;
    const razorpayPaymentId = payloadEntity.id;

    if (eventType === "order.paid" || eventType === "payment.captured") {
      await supabaseAdmin
        .from("customer_orders")
        .update({
          payment_status: "SUCCESS",
          status: "CONFIRMED",
          razorpay_payment_id: razorpayPaymentId,
          paid_at: new Date().toISOString(),
        })
        .eq("razorpay_order_id", razorpayOrderId)
        .eq("payment_status", "PENDING");
    } else if (eventType === "payment.failed") {
      await supabaseAdmin
        .from("customer_orders")
        .update({
          payment_status: "FAILED",
        })
        .eq("razorpay_order_id", razorpayOrderId)
        .eq("payment_status", "PENDING");
    }

    return new Response(JSON.stringify({ status: "ok" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || "Webhook error" }), {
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
