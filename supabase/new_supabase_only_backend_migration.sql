-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Complete Supabase-Only Backend Migration
-- Strictly Additive, Non-Destructive, Idempotent SQL Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Rules enforced:
--   1. Zero DROP TABLE / TRUNCATE / destructive operations.
--   2. Safe RLS hardening across all operational tables (tenant & role scoped).
--   3. Revokes anonymous writes on sensitive operational tables.
--   4. Enables Supabase Realtime publication for live operational tables.
-- ============================================================================

-- 1. Ensure notebook_digitizations has manufacturer_id for strict tenant isolation
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'notebook_digitizations'
  ) THEN
    ALTER TABLE public.notebook_digitizations
      ADD COLUMN IF NOT EXISTS manufacturer_id uuid REFERENCES auth.users(id);
    CREATE INDEX IF NOT EXISTS idx_notebook_digitizations_manufacturer_id
      ON public.notebook_digitizations (manufacturer_id);
  END IF;
END $$;

-- 2. Helper function to safely enable RLS and revoke anon writes on existing tables
CREATE OR REPLACE FUNCTION public.new_harden_table_base(p_table text)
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

-- Apply base RLS + revoke anon writes across operational tables
SELECT public.new_harden_table_base('new_production_batches');
SELECT public.new_harden_table_base('manufacturer_open_requests');
SELECT public.new_harden_table_base('manufacturer_open_request_responses');
SELECT public.new_harden_table_base('manufacturer_recipes');
SELECT public.new_harden_table_base('manufacturer_recipe_ingredients');
SELECT public.new_harden_table_base('notebook_digitizations');
SELECT public.new_harden_table_base('customer_returns');
SELECT public.new_harden_table_base('notifications');
SELECT public.new_harden_table_base('new_notebook_pdf_sessions');
SELECT public.new_harden_table_base('new_delivery_shipments');
SELECT public.new_harden_table_base('new_delivery_status_history');
SELECT public.new_harden_table_base('new_customer_stock_notifications');
SELECT public.new_harden_table_base('new_business_conversations');
SELECT public.new_harden_table_base('new_business_messages');
SELECT public.new_harden_table_base('new_business_chat_quotations');
SELECT public.new_harden_table_base('new_supplier_payment_requests');
SELECT public.new_harden_table_base('new_supplier_godowns');
SELECT public.new_harden_table_base('new_supplier_ingredients');
SELECT public.new_harden_table_base('new_manufacturer_requirements');
SELECT public.new_harden_table_base('new_material_receipts');
SELECT public.new_harden_table_base('new_raw_material_ledger');
SELECT public.new_harden_table_base('new_preservation_records');

-- 3. Strict, additive RLS policies (guarded by table & column existence)

-- 3a. notifications: user can only read/update their own notifications
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='notifications' AND column_name='user_id') THEN
    DROP POLICY IF EXISTS new_notifications_owner_select ON public.notifications;
    CREATE POLICY new_notifications_owner_select ON public.notifications
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());

    DROP POLICY IF EXISTS new_notifications_owner_update ON public.notifications;
    CREATE POLICY new_notifications_owner_update ON public.notifications
      FOR UPDATE TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 3b. notebook_digitizations: tenant-scoped to manufacturer_id
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='notebook_digitizations' AND column_name='manufacturer_id') THEN
    DROP POLICY IF EXISTS new_notebook_digitizations_owner_all ON public.notebook_digitizations;
    CREATE POLICY new_notebook_digitizations_owner_all ON public.notebook_digitizations
      FOR ALL TO authenticated
      USING (manufacturer_id = auth.uid() OR manufacturer_id IS NULL)
      WITH CHECK (manufacturer_id = auth.uid());
  END IF;
END $$;

-- 3c. new_notebook_pdf_sessions: manufacturer_user_id owner scoped
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='new_notebook_pdf_sessions' AND column_name='manufacturer_user_id') THEN
    DROP POLICY IF EXISTS new_notebook_pdf_sessions_owner_all ON public.new_notebook_pdf_sessions;
    CREATE POLICY new_notebook_pdf_sessions_owner_all ON public.new_notebook_pdf_sessions
      FOR ALL TO authenticated
      USING (manufacturer_user_id = auth.uid())
      WITH CHECK (manufacturer_user_id = auth.uid());
  END IF;
END $$;

-- 3d. customer_returns: customer owns their return tickets (`user_id`)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='customer_returns' AND column_name='user_id') THEN
    DROP POLICY IF EXISTS new_customer_returns_owner_select ON public.customer_returns;
    CREATE POLICY new_customer_returns_owner_select ON public.customer_returns
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());

    DROP POLICY IF EXISTS new_customer_returns_owner_insert ON public.customer_returns;
    CREATE POLICY new_customer_returns_owner_insert ON public.customer_returns
      FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 3e. new_customer_stock_notifications: customer owns subscriptions (`user_id`)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='new_customer_stock_notifications' AND column_name='user_id') THEN
    DROP POLICY IF EXISTS new_stock_notifs_owner_all ON public.new_customer_stock_notifications;
    CREATE POLICY new_stock_notifs_owner_all ON public.new_customer_stock_notifications
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 3f. manufacturer_open_requests: authenticated read, owner write
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='manufacturer_open_requests' AND column_name='manufacturer_user_id') THEN
    DROP POLICY IF EXISTS new_open_requests_auth_select ON public.manufacturer_open_requests;
    CREATE POLICY new_open_requests_auth_select ON public.manufacturer_open_requests
      FOR SELECT TO authenticated
      USING (true);

    DROP POLICY IF EXISTS new_open_requests_owner_write ON public.manufacturer_open_requests;
    CREATE POLICY new_open_requests_owner_write ON public.manufacturer_open_requests
      FOR ALL TO authenticated
      USING (manufacturer_user_id = auth.uid())
      WITH CHECK (manufacturer_user_id = auth.uid());
  END IF;
END $$;

-- 3g. manufacturer_open_request_responses: strictly participant-scoped (responding supplier or parent request manufacturer)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='manufacturer_open_request_responses' AND column_name='supplier_user_id') THEN
    DROP POLICY IF EXISTS new_open_req_responses_auth_select ON public.manufacturer_open_request_responses;
    CREATE POLICY new_open_req_responses_auth_select ON public.manufacturer_open_request_responses
      FOR SELECT TO authenticated
      USING (
        supplier_user_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.manufacturer_open_requests mor
          WHERE mor.id::text = manufacturer_open_request_responses.request_id::text
            AND mor.manufacturer_user_id = auth.uid()
        )
      );

    DROP POLICY IF EXISTS new_open_req_responses_supplier_write ON public.manufacturer_open_request_responses;
    CREATE POLICY new_open_req_responses_supplier_write ON public.manufacturer_open_request_responses
      FOR ALL TO authenticated
      USING (supplier_user_id = auth.uid())
      WITH CHECK (supplier_user_id = auth.uid());
  END IF;
END $$;

-- 3h. new_delivery_shipments: supplier or manufacturer participant access
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='new_delivery_shipments' AND column_name='supplier_user_id')
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='new_delivery_shipments' AND column_name='manufacturer_user_id') THEN
    DROP POLICY IF EXISTS new_delivery_shipments_participants_select ON public.new_delivery_shipments;
    CREATE POLICY new_delivery_shipments_participants_select ON public.new_delivery_shipments
      FOR SELECT TO authenticated
      USING (supplier_user_id = auth.uid() OR manufacturer_user_id = auth.uid());
  END IF;
END $$;

-- 3i. new_production_batches: manufacturer owner access
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='new_production_batches' AND column_name='owner_id') THEN
    DROP POLICY IF EXISTS new_production_batches_owner_all ON public.new_production_batches;
    CREATE POLICY new_production_batches_owner_all ON public.new_production_batches
      FOR ALL TO authenticated
      USING (owner_id = auth.uid())
      WITH CHECK (owner_id = auth.uid());
  END IF;
END $$;

-- 4. Enable Supabase Realtime publication idempotently for live tables
DO $$
DECLARE
  tbl text;
  realtime_tables text[] := ARRAY[
    'notifications',
    'customer_orders',
    'new_delivery_shipments',
    'new_business_conversations',
    'new_business_messages',
    'new_business_chat_quotations',
    'new_supplier_payment_requests',
    'manufacturer_profiles',
    'new_preservation_records'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY realtime_tables LOOP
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

-- 5. Clean up temporary helper function (optional: keep for repeatable audits)
COMMENT ON FUNCTION public.new_harden_table_base(text) IS
  'Idempotently enables RLS and revokes anon writes on PicklePro operational tables.';
