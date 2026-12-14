-- ============================================================================
-- PICKLEPRO – FIX ORDER ITEMS & CUSTOMER ORDERS PERMISSIONS MIGRATION (HARDENED RLS)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  maker TEXT NOT NULL DEFAULT '',
  size_label TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  image TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id, size_label)
);

ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.customer_orders FROM anon;
REVOKE ALL ON public.order_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_orders TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated, service_role;

DROP POLICY IF EXISTS "Customers manage own orders" ON public.customer_orders;
CREATE POLICY "Customers manage own orders"
  ON public.customer_orders FOR ALL
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Customers manage own order items" ON public.order_items;
CREATE POLICY "Customers manage own order items"
  ON public.order_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id = order_items.order_id
        AND (co.user_id = auth.uid() OR public.is_admin())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id = order_items.order_id
        AND (co.user_id = auth.uid() OR public.is_admin())
    )
  );
