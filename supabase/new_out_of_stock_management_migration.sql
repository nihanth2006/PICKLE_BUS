-- ============================================================================
-- PICKLEPRO – OUT OF STOCK MANAGEMENT & NOTIFY ME MIGRATION (HARDENED RLS)
-- ============================================================================

-- 1. Extend existing customer_products table without modifying or deleting any of the 56 products
ALTER TABLE IF EXISTS public.customer_products
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS manual_out_of_stock BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS out_of_stock_reason TEXT,
  ADD COLUMN IF NOT EXISTS availability_updated_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS availability_updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

GRANT SELECT ON public.customer_products TO anon;
GRANT SELECT, UPDATE ON public.customer_products TO authenticated, service_role;

-- 2. Customer "Notify Me" subscriptions table
CREATE TABLE IF NOT EXISTS public.new_customer_stock_notifications (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.customer_products(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'SUBSCRIBED' CHECK (status IN ('SUBSCRIBED', 'NOTIFIED')),
  notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT unique_customer_product_sub UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_new_stock_notif_product_status
  ON public.new_customer_stock_notifications (product_id, status);

CREATE INDEX IF NOT EXISTS idx_new_stock_notif_user
  ON public.new_customer_stock_notifications (user_id, status);

-- 3. Strict Row Level Security on new_customer_stock_notifications
ALTER TABLE public.new_customer_stock_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.new_customer_stock_notifications FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.new_customer_stock_notifications TO authenticated, service_role;

DROP POLICY IF EXISTS "Customer manage own stock notifications" ON public.new_customer_stock_notifications;
DROP POLICY IF EXISTS "Customers read own stock notifications" ON public.new_customer_stock_notifications;
DROP POLICY IF EXISTS "Customers insert own stock notifications" ON public.new_customer_stock_notifications;
DROP POLICY IF EXISTS "Customers update own stock notifications" ON public.new_customer_stock_notifications;
DROP POLICY IF EXISTS "Customers delete own stock notifications" ON public.new_customer_stock_notifications;
DROP POLICY IF EXISTS "Manufacturers and admins manage stock notifications" ON public.new_customer_stock_notifications;

CREATE POLICY "Customers read own stock notifications"
  ON public.new_customer_stock_notifications FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Customers insert own stock notifications"
  ON public.new_customer_stock_notifications FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Customers update own stock notifications"
  ON public.new_customer_stock_notifications FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Customers delete own stock notifications"
  ON public.new_customer_stock_notifications FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Manufacturers and admins manage stock notifications"
  ON public.new_customer_stock_notifications FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.manufacturer_profiles mp
      WHERE mp.id = auth.uid() AND mp.status = 'Approved'
    )
    OR public.is_admin()
  );

-- 4. Allow Approved Manufacturers and Admins to update customer_products availability cleanly
DROP POLICY IF EXISTS "Approved manufacturers update product availability" ON public.customer_products;
CREATE POLICY "Approved manufacturers update product availability"
  ON public.customer_products FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.manufacturer_profiles mp
      WHERE mp.id = auth.uid() AND mp.status = 'Approved'
    )
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.manufacturer_profiles mp
      WHERE mp.id = auth.uid() AND mp.status = 'Approved'
    )
    OR public.is_admin()
  );
