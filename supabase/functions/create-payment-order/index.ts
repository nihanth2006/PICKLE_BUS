import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
    const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID") ?? "";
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
    const address = body.address || "Default Delivery Address";

    // Fetch user cart items from database
    const { data: cartItems, error: cartErr } = await supabaseAdmin
      .from("customer_cart_items")
      .select("*")
      .eq("user_id", user.id);

    if (cartErr || !cartItems || cartItems.length === 0) {
      return new Response(JSON.stringify({ error: "Your cart is empty" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Calculate subtotal, tax, total securely on the server
    let subtotal = 0;
    const itemsForOrder = cartItems.map((item: any) => {
      const lineTotal = Number(item.unit_price) * Number(item.quantity);
      subtotal += lineTotal;
      return {
        productId: item.product_id,
        name: item.name,
        maker: item.maker || "MA INTI PACHALLU",
        sizeLabel: item.size_label,
        unitPrice: Number(item.unit_price),
        quantity: Number(item.quantity),
        image: item.image || "",
      };
    });

    const tax = Math.round(subtotal * 0.085);
    const total = subtotal + tax;
    const amountInPaise = Math.round(total * 100);

    const orderId = `PP-C-${Math.floor(290000 + Math.random() * 90000)}`;

    // Create Razorpay Order via Razorpay Orders API
    let razorpayOrderId = `order_${Math.random().toString(36).substring(2, 15)}`;
    if (razorpayKeyId && razorpayKeySecret) {
      const credentials = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          "Authorization": `Basic ${credentials}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountInPaise,
          currency: "INR",
          receipt: orderId,
          notes: {
            user_id: user.id,
            picklepro_order_id: orderId,
          },
        }),
      });

      if (rzpRes.ok) {
        const rzpData = await rzpRes.json();
        razorpayOrderId = rzpData.id;
      }
    }

    // Save pending customer order in DB
    const { error: insErr } = await supabaseAdmin.from("customer_orders").insert({
      id: orderId,
      user_id: user.id,
      date_label: new Date().toISOString().split("T")[0],
      status: "PENDING",
      payment_status: "PENDING",
      expected_date: new Date(Date.now() + 5 * 86400000).toISOString().split("T")[0],
      items: itemsForOrder,
      subtotal,
      discount: 0,
      tax,
      total,
      address,
      payment_method: "Razorpay",
      razorpay_order_id: razorpayOrderId,
      timeline: [
        { label: "Order placed", timestamp: "Just now", completed: true },
        { label: "Awaiting payment verification", timestamp: "Pending", completed: false, current: true },
      ],
    });

    if (insErr) {
      return new Response(JSON.stringify({ error: insErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Insert order items
    for (const item of itemsForOrder) {
      await supabaseAdmin.from("order_items").upsert({
        order_id: orderId,
        product_id: item.productId,
        product_name: item.name,
        maker: item.maker,
        size_label: item.sizeLabel,
        unit_price: item.unitPrice,
        quantity: item.quantity,
        image: item.image,
      }, { onConflict: "order_id,product_id,size_label" });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        orderId,
        razorpayOrderId,
        amount: amountInPaise,
        currency: "INR",
        keyId: razorpayKeyId || "rzp_test_demo123",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
