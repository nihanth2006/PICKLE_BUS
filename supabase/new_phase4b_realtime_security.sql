-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4B Supabase Realtime Security Hardening
-- Strictly Additive, Non-Destructive, Idempotent Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Ensures every Realtime-broadcast operational table:
--   1. Is registered in `supabase_realtime` publication (idempotently).
--   2. Has PostgreSQL Row Level Security ENABLED so Realtime evaluates strict
--      participant/owner RLS on every broadcast event (never relying solely
--      on frontend channel filters).
--   3. Has `anon` SELECT/write privileges revoked on private tables so
--      unauthenticated listeners cannot subscribe to private events.
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
  realtime_tables TEXT[] := ARRAY[
    'customer_orders',
    'notifications',
    'manufacturer_open_requests',
    'manufacturer_open_request_responses',
    'new_business_conversations',
    'new_business_messages',
    'new_business_chat_quotations',
    'new_supplier_payment_requests',
    'new_delivery_shipments',
    'new_delivery_status_history',
    'new_preservation_records',
    'manufacturer_profiles',
    'supplier_profiles'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY realtime_tables LOOP
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = tbl
      ) THEN
        -- Enforce RLS & revoke anon access on every private Realtime table
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I FROM anon;', tbl);

        -- Idempotently add table to supabase_realtime publication
        IF NOT EXISTS (
          SELECT 1 FROM pg_publication_tables
          WHERE pubname = 'supabase_realtime'
            AND schemaname = 'public'
            AND tablename = tbl
        ) THEN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
        END IF;
      END IF;
    END LOOP;
  END IF;
END $$;
