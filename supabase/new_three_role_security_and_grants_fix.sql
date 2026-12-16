-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Three-Role Audit Security, RLS & Grants Fix
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- STRICTLY ADDITIVE, NON-DESTRUCTIVE, IDEMPOTENT MIGRATION:
--   - ZERO DROP TABLE, ZERO TRUNCATE, ZERO DELETE, ZERO DROP COLUMN.
--   - NEVER alters Supabase-managed schemas (storage, extensions, graphql, auth, realtime).
--   - Fixes exact policy-name gap on new_business_conversations & new_business_messages
--     where Phase 4B dropped "Enable all" instead of "Enable all on new_business_*".
--   - Installs strict participant-only SELECT / INSERT / UPDATE policies on Business Chat
--     and Delivery Tracking tables so cross-role workflows remain strictly isolated.
--   - Revokes broad TRUNCATE / TRIGGER / REFERENCES privileges from anon & authenticated
--     across ALL public schema tables and tightens ALTER DEFAULT PRIVILEGES IN SCHEMA public.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. REVOKE EXCESSIVE TRUNCATE / TRIGGER / REFERENCES PRIVILEGES IN PUBLIC SCHEMA
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLE public.%I FROM anon, authenticated;', r.tablename);
  END LOOP;
END $$;

-- Ensure future tables created in public do not inherit TRUNCATE / TRIGGER / REFERENCES for client roles
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. CLOSE LEGACY "Enable all on new_business_*" POLICIES & ENFORCE PARTICIPANT ISOLATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_business_conversations'
  ) THEN
    ALTER TABLE public.new_business_conversations ENABLE ROW LEVEL SECURITY;

    -- Drop exact legacy overpermissive policy name from new_manufacturer_business_chat.sql
    DROP POLICY IF EXISTS "Enable all on new_business_conversations" ON public.new_business_conversations;
    DROP POLICY IF EXISTS "Enable all" ON public.new_business_conversations;

    REVOKE ALL ON TABLE public.new_business_conversations FROM anon;
    REVOKE DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.new_business_conversations FROM authenticated;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.new_business_conversations TO authenticated;

    DROP POLICY IF EXISTS new_audit_biz_conv_select ON public.new_business_conversations;
    CREATE POLICY new_audit_biz_conv_select ON public.new_business_conversations
      FOR SELECT TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );

    DROP POLICY IF EXISTS new_audit_biz_conv_insert ON public.new_business_conversations;
    CREATE POLICY new_audit_biz_conv_insert ON public.new_business_conversations
      FOR INSERT TO authenticated
      WITH CHECK (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
      );

    DROP POLICY IF EXISTS new_audit_biz_conv_update ON public.new_business_conversations;
    CREATE POLICY new_audit_biz_conv_update ON public.new_business_conversations
      FOR UPDATE TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      )
      WITH CHECK (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_business_messages'
  ) THEN
    ALTER TABLE public.new_business_messages ENABLE ROW LEVEL SECURITY;

    -- Drop exact legacy overpermissive policy name from new_manufacturer_business_chat.sql
    DROP POLICY IF EXISTS "Enable all on new_business_messages" ON public.new_business_messages;
    DROP POLICY IF EXISTS "Enable all" ON public.new_business_messages;

    REVOKE ALL ON TABLE public.new_business_messages FROM anon;
    REVOKE DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.new_business_messages FROM authenticated;
    GRANT SELECT, INSERT ON TABLE public.new_business_messages TO authenticated;

    DROP POLICY IF EXISTS new_audit_biz_msg_select ON public.new_business_messages;
    CREATE POLICY new_audit_biz_msg_select ON public.new_business_messages
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin()
        OR EXISTS (
          SELECT 1 FROM public.new_business_conversations c
          WHERE c.id = new_business_messages.conversation_id
            AND (
              c.manufacturer_user_id::text = auth.uid()::text
              OR c.supplier_user_id::text = auth.uid()::text
            )
        )
      );

    DROP POLICY IF EXISTS new_audit_biz_msg_insert ON public.new_business_messages;
    CREATE POLICY new_audit_biz_msg_insert ON public.new_business_messages
      FOR INSERT TO authenticated
      WITH CHECK (
        sender_id::text = auth.uid()::text
        AND EXISTS (
          SELECT 1 FROM public.new_business_conversations c
          WHERE c.id = new_business_messages.conversation_id
            AND (
              c.manufacturer_user_id::text = auth.uid()::text
              OR c.supplier_user_id::text = auth.uid()::text
            )
        )
      );
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_business_chat_quotations'
  ) THEN
    ALTER TABLE public.new_business_chat_quotations ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.new_business_chat_quotations FROM anon;
    REVOKE DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.new_business_chat_quotations FROM authenticated;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.new_business_chat_quotations TO authenticated;

    DROP POLICY IF EXISTS new_audit_biz_quot_select ON public.new_business_chat_quotations;
    CREATE POLICY new_audit_biz_quot_select ON public.new_business_chat_quotations
      FOR SELECT TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );

    DROP POLICY IF EXISTS new_audit_biz_quot_insert ON public.new_business_chat_quotations;
    CREATE POLICY new_audit_biz_quot_insert ON public.new_business_chat_quotations
      FOR INSERT TO authenticated
      WITH CHECK (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
      );

    DROP POLICY IF EXISTS new_audit_biz_quot_update ON public.new_business_chat_quotations;
    CREATE POLICY new_audit_biz_quot_update ON public.new_business_chat_quotations
      FOR UPDATE TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      )
      WITH CHECK (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. DELIVERY TRACKING PARTICIPANT & SUPPLIER-ONLY WRITE ISOLATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_delivery_shipments'
  ) THEN
    ALTER TABLE public.new_delivery_shipments ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.new_delivery_shipments FROM anon;
    REVOKE DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.new_delivery_shipments FROM authenticated;
    GRANT SELECT, INSERT, UPDATE ON TABLE public.new_delivery_shipments TO authenticated;

    DROP POLICY IF EXISTS new_audit_deliveries_select ON public.new_delivery_shipments;
    CREATE POLICY new_audit_deliveries_select ON public.new_delivery_shipments
      FOR SELECT TO authenticated
      USING (
        supplier_user_id::text = auth.uid()::text
        OR manufacturer_user_id::text = auth.uid()::text
        OR public.is_admin()
      );

    DROP POLICY IF EXISTS new_audit_deliveries_supplier_insert ON public.new_delivery_shipments;
    CREATE POLICY new_audit_deliveries_supplier_insert ON public.new_delivery_shipments
      FOR INSERT TO authenticated
      WITH CHECK (supplier_user_id::text = auth.uid()::text OR public.is_super_admin());

    DROP POLICY IF EXISTS new_audit_deliveries_supplier_update ON public.new_delivery_shipments;
    CREATE POLICY new_audit_deliveries_supplier_update ON public.new_delivery_shipments
      FOR UPDATE TO authenticated
      USING (supplier_user_id::text = auth.uid()::text OR public.is_super_admin())
      WITH CHECK (supplier_user_id::text = auth.uid()::text OR public.is_super_admin());
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_delivery_status_history'
  ) THEN
    ALTER TABLE public.new_delivery_status_history ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.new_delivery_status_history FROM anon;
    REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.new_delivery_status_history FROM authenticated;
    GRANT SELECT, INSERT ON TABLE public.new_delivery_status_history TO authenticated;

    DROP POLICY IF EXISTS new_audit_delivery_hist_select ON public.new_delivery_status_history;
    CREATE POLICY new_audit_delivery_hist_select ON public.new_delivery_status_history
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.new_delivery_shipments s
          WHERE s.id = new_delivery_status_history.shipment_id
            AND (
              s.supplier_user_id::text = auth.uid()::text
              OR s.manufacturer_user_id::text = auth.uid()::text
            )
        )
      );

    DROP POLICY IF EXISTS new_audit_delivery_hist_insert ON public.new_delivery_status_history;
    CREATE POLICY new_audit_delivery_hist_insert ON public.new_delivery_status_history
      FOR INSERT TO authenticated
      WITH CHECK (
        updated_by::text = auth.uid()::text
        AND EXISTS (
          SELECT 1 FROM public.new_delivery_shipments s
          WHERE s.id = new_delivery_status_history.shipment_id
            AND s.supplier_user_id::text = auth.uid()::text
        )
      );
  END IF;
END $$;
