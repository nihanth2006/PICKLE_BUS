-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Stage 3.1 Customer Role RLS & Realtime SQL
-- Strictly Additive, Non-Destructive, Idempotent SQL Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Preserves all existing tables and data. Zero DROP TABLE / TRUNCATE statements.
-- Hardens Customer-owned tables with exact verified column names (`user_id` / `customer_id`).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.new_harden_customer_table(p_table text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = p_table
  ) THEN
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', p_table);
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON TABLE public.%I FROM anon;', p_table);
  END IF;
END;
$$;

-- Enable RLS & revoke anon writes across Customer operational tables
SELECT public.new_harden_customer_table('customer_orders');
SELECT public.new_harden_customer_table('order_items');
SELECT public.new_harden_customer_table('customer_returns');
SELECT public.new_harden_customer_table('new_customer_stock_notifications');
SELECT public.new_harden_customer_table('new_order_invoices');
SELECT public.new_harden_customer_table('notifications');
SELECT public.new_harden_customer_table('customer_cart_items');
SELECT public.new_harden_customer_table('customer_addresses');
SELECT public.new_harden_customer_table('customer_wishlist');

-- 1. customer_orders: customer can read their own orders (mutations go through Edge Functions / RPCs)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customer_orders' AND column_name = 'user_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_customer_orders_owner_select ON public.customer_orders;
    CREATE POLICY new_stage31_customer_orders_owner_select ON public.customer_orders
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());
  END IF;
END $$;

-- 2. order_items: customer can read line items belonging strictly to their own orders
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'order_items' AND column_name = 'order_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customer_orders' AND column_name = 'user_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_order_items_owner_select ON public.order_items;
    CREATE POLICY new_stage31_order_items_owner_select ON public.order_items
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = order_items.order_id::text
            AND co.user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- 3. customer_returns: customer can read & insert strictly their own return tickets (`user_id`)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'customer_returns' AND column_name = 'user_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_customer_returns_owner_select ON public.customer_returns;
    CREATE POLICY new_stage31_customer_returns_owner_select ON public.customer_returns
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());

    DROP POLICY IF EXISTS new_stage31_customer_returns_owner_insert ON public.customer_returns;
    CREATE POLICY new_stage31_customer_returns_owner_insert ON public.customer_returns
      FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 4. new_customer_stock_notifications: customer owns their Notify Me subscriptions (`user_id`)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_customer_stock_notifications' AND column_name = 'user_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_stock_notifs_owner_all ON public.new_customer_stock_notifications;
    CREATE POLICY new_stage31_stock_notifs_owner_all ON public.new_customer_stock_notifications
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 5. new_order_invoices: customer/manufacturer can read strictly their own invoices (`customer_user_id` / `manufacturer_user_id`)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_order_invoices' AND column_name = 'customer_user_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_order_invoices_owner_select ON public.new_order_invoices;
    CREATE POLICY new_stage31_order_invoices_owner_select ON public.new_order_invoices
      FOR SELECT TO authenticated
      USING (
        customer_user_id = auth.uid()
        OR manufacturer_user_id = auth.uid()
      );
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_order_invoices' AND column_name = 'customer_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_order_invoices_owner_select ON public.new_order_invoices;
    CREATE POLICY new_stage31_order_invoices_owner_select ON public.new_order_invoices
      FOR SELECT TO authenticated
      USING (customer_id = auth.uid());
  END IF;
END $$;

-- 6. notifications: user can read and mark read strictly their own notifications (`user_id`)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'user_id'
  ) THEN
    DROP POLICY IF EXISTS new_stage31_notifications_owner_select ON public.notifications;
    CREATE POLICY new_stage31_notifications_owner_select ON public.notifications
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());

    DROP POLICY IF EXISTS new_stage31_notifications_owner_update ON public.notifications;
    CREATE POLICY new_stage31_notifications_owner_update ON public.notifications
      FOR UPDATE TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 7. Ensure Customer Realtime tables are registered in supabase_realtime publication
DO $$
DECLARE
  tbl text;
  customer_rt_tables text[] := ARRAY['customer_orders', 'notifications'];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY customer_rt_tables LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = tbl
      ) AND NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;
