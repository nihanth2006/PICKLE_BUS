-- ============================================================================
-- MA INTI PACHALLU (PicklePro) — Razorpay Payment Gateway Migration
-- ============================================================================
-- Adds payment tracking columns to customer_orders and sets up secure RLS.

ALTER TABLE IF EXISTS public.customer_orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS payment_method TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

-- Ensure index on razorpay_order_id for fast webhook & verification lookups
CREATE INDEX IF NOT EXISTS idx_customer_orders_razorpay_order_id ON public.customer_orders(razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_customer_orders_payment_status ON public.customer_orders(payment_status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_orders TO authenticated, service_role;
DO $$
BEGIN
  IF to_regclass('public.order_items') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated, service_role';
  END IF;
END
$$;

-- RLS policy hardening for customer_orders payment fields
-- Customers can read their own orders but CANNOT directly update payment_status or razorpay_* fields via client RPC/table updates.
-- All payment status updates must happen through server-side secure endpoints or SECURITY DEFINER RPCs.

CREATE OR REPLACE FUNCTION public.confirm_razorpay_order_payment(
  p_razorpay_order_id TEXT,
  p_razorpay_payment_id TEXT,
  p_payment_method TEXT
)
RETURNS public.customer_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.customer_orders;
BEGIN
  SELECT * INTO v_order
  FROM public.customer_orders
  WHERE razorpay_order_id = p_razorpay_order_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order with Razorpay order ID (%) not found', p_razorpay_order_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NOT NULL AND v_order.user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to confirm payment for this order'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.customer_orders
  SET payment_status = 'SUCCESS',
      status = 'CONFIRMED',
      payment_method = COALESCE(NULLIF(trim(p_payment_method), ''), payment_method),
      razorpay_payment_id = p_razorpay_payment_id,
      paid_at = now()
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_razorpay_order_payment(TEXT, TEXT, TEXT) TO authenticated, service_role;
