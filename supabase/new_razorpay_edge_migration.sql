-- ============================================================================
-- MA INTI PACHALLU (PICKLEPRO)
-- ADDITIVE MIGRATION FOR WEBHOOKLESS SUPABASE EDGE FUNCTION RAZORPAY PAYMENTS
-- ============================================================================
-- Safe, idempotent migration:
-- - Preserves all existing tables, rows, and RLS policies
-- - Adds Razorpay audit & verification columns to customer_orders
-- - Extends new_supplier_payment_requests & new_supplier_payment_history
--   constraints for 'REFUNDED' and 'status_reconcile' (no webhook required)

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. EXTEND customer_orders WITH RAZORPAY VERIFICATION & AUDIT TRAIL FIELDS
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.customer_orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_signature_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS payment_failure_reason TEXT,
  ADD COLUMN IF NOT EXISTS payment_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_customer_orders_razorpay_order_id
  ON public.customer_orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customer_orders_payment_status
  ON public.customer_orders (payment_status);

-- Ensure authenticated customers can read their own orders while payment status
-- mutations happen exclusively via Supabase Edge Functions using service_role.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'customer_orders'
  ) THEN
    ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "customer_orders_owner_select" ON public.customer_orders;
    CREATE POLICY "customer_orders_owner_select"
      ON public.customer_orders
      FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. EXTEND B2B PAYMENT TABLES FOR REFUNDED & WEBHOOKLESS RECONCILIATION
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.new_supplier_payment_requests
  DROP CONSTRAINT IF EXISTS new_supplier_payment_requests_status_check;

ALTER TABLE IF EXISTS public.new_supplier_payment_requests
  ADD CONSTRAINT new_supplier_payment_requests_status_check
  CHECK (
    status IN (
      'CREATED',
      'PENDING',
      'AUTHORIZED',
      'PAID',
      'FAILED',
      'CANCELLED',
      'EXPIRED',
      'REFUNDED'
    )
  );

ALTER TABLE IF EXISTS public.new_supplier_payment_history
  DROP CONSTRAINT IF EXISTS new_supplier_payment_history_payment_status_check;

ALTER TABLE IF EXISTS public.new_supplier_payment_history
  ADD CONSTRAINT new_supplier_payment_history_payment_status_check
  CHECK (
    payment_status IN (
      'CREATED',
      'PENDING',
      'AUTHORIZED',
      'PAID',
      'FAILED',
      'CANCELLED',
      'EXPIRED',
      'REFUNDED'
    )
  );

ALTER TABLE IF EXISTS public.new_supplier_payment_history
  DROP CONSTRAINT IF EXISTS new_supplier_payment_history_event_source_check;

ALTER TABLE IF EXISTS public.new_supplier_payment_history
  ADD CONSTRAINT new_supplier_payment_history_event_source_check
  CHECK (
    event_source IN (
      'supplier_request',
      'checkout_verify',
      'status_reconcile',
      'razorpay_webhook',
      'supplier_cancel',
      'system'
    )
  );

COMMIT;
