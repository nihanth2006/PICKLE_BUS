-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4A Schema Integrity & Reconciliation SQL
-- Strictly Additive, Non-Destructive, Idempotent Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Rules strictly observed:
--   - Zero DROP TABLE / TRUNCATE / DELETE / DROP COLUMN statements.
--   - Zero destructive CASCADE operations.
--   - Preserves all 56 pickle products, product images, recipes & versions,
--     orders, invoices, user profiles, verification documents, and payments.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. RESOLVE `public.new_order_invoices` SCHEMA MISMATCH (ADDITIVE & SAFE)
-- ----------------------------------------------------------------------------
-- Problem verified against live cloud schema:
--   - Canonical table has: customer_user_id (NOT NULL), manufacturer_user_id,
--     order_number (NOT NULL), manufacturer_snapshot, customer_snapshot,
--     items_snapshot.
--   - Existing Razorpay `_shared/customerOrders.ts` and `server.ts` callers
--     upsert customer_id, manufacturer_id, invoice_snapshot and omit order_number.
-- Solution:
--   - Add compatibility columns (`invoice_snapshot`, `customer_id`, `manufacturer_id`)
--     additively without removing or renaming canonical columns.
--   - Add BEFORE INSERT OR UPDATE trigger `new_reconcile_order_invoice_fields()`
--     that keeps canonical & compatibility fields synchronized and guarantees
--     `order_number` is always populated from snapshot or `customer_orders`.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_order_invoices'
  ) THEN
    ALTER TABLE public.new_order_invoices
      ADD COLUMN IF NOT EXISTS invoice_snapshot JSONB,
      ADD COLUMN IF NOT EXISTS customer_id UUID,
      ADD COLUMN IF NOT EXISTS manufacturer_id UUID;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.new_reconcile_order_invoice_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_number TEXT;
  v_order_user_id UUID;
  v_order_mfg_id UUID;
BEGIN
  -- 1. Symmetrically reconcile customer_user_id <-> customer_id
  IF NEW.customer_user_id IS NULL AND NEW.customer_id IS NOT NULL THEN
    NEW.customer_user_id := NEW.customer_id;
  ELSIF NEW.customer_id IS NULL AND NEW.customer_user_id IS NOT NULL THEN
    NEW.customer_id := NEW.customer_user_id;
  END IF;

  -- 2. Symmetrically reconcile manufacturer_user_id <-> manufacturer_id
  IF NEW.manufacturer_user_id IS NULL AND NEW.manufacturer_id IS NOT NULL THEN
    NEW.manufacturer_user_id := NEW.manufacturer_id;
  ELSIF NEW.manufacturer_id IS NULL AND NEW.manufacturer_user_id IS NOT NULL THEN
    NEW.manufacturer_id := NEW.manufacturer_user_id;
  END IF;

  -- 3. Resolve missing order_number / user_id / manufacturer_id from customer_orders
  IF NEW.order_id IS NOT NULL AND (
    NEW.order_number IS NULL
    OR btrim(NEW.order_number) = ''
    OR NEW.customer_user_id IS NULL
  ) THEN
    SELECT co.order_number, co.user_id, co.manufacturer_id
    INTO v_order_number, v_order_user_id, v_order_mfg_id
    FROM public.customer_orders co
    WHERE co.id = NEW.order_id
    LIMIT 1;

    IF NEW.order_number IS NULL OR btrim(NEW.order_number) = '' THEN
      NEW.order_number := COALESCE(
        NULLIF(btrim(COALESCE(NEW.invoice_snapshot->>'orderNumber', '')), ''),
        NULLIF(btrim(COALESCE(v_order_number, '')), ''),
        NEW.order_id
      );
    END IF;

    IF NEW.customer_user_id IS NULL AND v_order_user_id IS NOT NULL THEN
      NEW.customer_user_id := v_order_user_id;
      NEW.customer_id := v_order_user_id;
    END IF;

    IF NEW.manufacturer_user_id IS NULL AND v_order_mfg_id IS NOT NULL THEN
      NEW.manufacturer_user_id := v_order_mfg_id;
      NEW.manufacturer_id := v_order_mfg_id;
    END IF;
  END IF;

  -- Final safety guarantee for order_number NOT NULL
  IF NEW.order_number IS NULL OR btrim(NEW.order_number) = '' THEN
    NEW.order_number := COALESCE(
      NULLIF(btrim(COALESCE(NEW.invoice_snapshot->>'orderNumber', '')), ''),
      NEW.order_id,
      NEW.invoice_number
    );
  END IF;

  -- 4. Populate split snapshot columns from invoice_snapshot when split columns are empty
  IF NEW.invoice_snapshot IS NOT NULL AND jsonb_typeof(NEW.invoice_snapshot) = 'object' THEN
    IF (NEW.manufacturer_snapshot IS NULL OR NEW.manufacturer_snapshot = '{}'::jsonb)
       AND (NEW.invoice_snapshot ? 'manufacturer') THEN
      NEW.manufacturer_snapshot := COALESCE(NEW.invoice_snapshot->'manufacturer', '{}'::jsonb);
    END IF;

    IF (NEW.customer_snapshot IS NULL OR NEW.customer_snapshot = '{}'::jsonb)
       AND (NEW.invoice_snapshot ? 'customer') THEN
      NEW.customer_snapshot := COALESCE(NEW.invoice_snapshot->'customer', '{}'::jsonb);
    END IF;

    IF (NEW.items_snapshot IS NULL OR NEW.items_snapshot = '[]'::jsonb)
       AND (NEW.invoice_snapshot ? 'items') THEN
      NEW.items_snapshot := COALESCE(NEW.invoice_snapshot->'items', '[]'::jsonb);
    END IF;
  END IF;

  NEW.updated_at := COALESCE(NEW.updated_at, now());
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_order_invoices'
  ) THEN
    DROP TRIGGER IF EXISTS trg_new_reconcile_order_invoice_fields ON public.new_order_invoices;
    CREATE TRIGGER trg_new_reconcile_order_invoice_fields
      BEFORE INSERT OR UPDATE ON public.new_order_invoices
      FOR EACH ROW
      EXECUTE FUNCTION public.new_reconcile_order_invoice_fields();

    -- Safe non-destructive backfill for existing invoice rows
    UPDATE public.new_order_invoices
    SET
      customer_id = COALESCE(customer_id, customer_user_id),
      manufacturer_id = COALESCE(manufacturer_id, manufacturer_user_id)
    WHERE customer_id IS NULL
       OR (manufacturer_id IS NULL AND manufacturer_user_id IS NOT NULL);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. HARDEN SUPPLIER PROFILE ANTI-SELF-APPROVAL TRIGGER FOR LIVE SCHEMA
-- ----------------------------------------------------------------------------
-- Live supplier_profiles uses `verification_status` ('Pending', 'Under Review',
-- 'Verified', 'Rejected') and `status` rather than a boolean `verified` column.
-- Guard all three column conventions safely via to_jsonb(NEW) / to_jsonb(OLD).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.new_guard_supplier_profile_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
  is_admin_caller BOOLEAN := false;
  v_new_json JSONB := to_jsonb(NEW);
  v_old_json JSONB := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  v_new_ver_status TEXT := lower(trim(COALESCE(v_new_json->>'verification_status', '')));
  v_old_ver_status TEXT := lower(trim(COALESCE(v_old_json->>'verification_status', '')));
  v_new_status TEXT := lower(trim(COALESCE(v_new_json->>'status', '')));
  v_old_status TEXT := lower(trim(COALESCE(v_old_json->>'status', '')));
BEGIN
  is_client_caller :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF is_client_caller THEN
    BEGIN
      is_admin_caller := public.is_admin();
    EXCEPTION WHEN undefined_function THEN
      is_admin_caller := false;
    END;

    IF NOT is_admin_caller THEN
      IF TG_OP = 'INSERT' THEN
        IF (v_new_json ? 'verified' AND COALESCE((v_new_json->>'verified')::boolean, false) = true)
           OR v_new_ver_status IN ('verified', 'approved')
           OR v_new_status IN ('verified', 'approved') THEN
          RAISE EXCEPTION 'Only an administrator may approve supplier verification'
            USING ERRCODE = '42501';
        END IF;
      ELSIF TG_OP = 'UPDATE' THEN
        IF ((v_new_json ? 'verified')
            AND COALESCE((v_new_json->>'verified')::boolean, false) IS DISTINCT FROM COALESCE((v_old_json->>'verified')::boolean, false)
            AND COALESCE((v_new_json->>'verified')::boolean, false) = true)
           OR (v_new_ver_status IS DISTINCT FROM v_old_ver_status AND v_new_ver_status IN ('verified', 'approved'))
           OR (v_new_status IS DISTINCT FROM v_old_status AND v_new_status IN ('verified', 'approved')) THEN
          RAISE EXCEPTION 'Suppliers cannot self-approve their own verification status'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'supplier_profiles'
  ) THEN
    DROP TRIGGER IF EXISTS trg_new_guard_supplier_profile_verification ON public.supplier_profiles;
    CREATE TRIGGER trg_new_guard_supplier_profile_verification
      BEFORE INSERT OR UPDATE ON public.supplier_profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.new_guard_supplier_profile_verification();
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. ENSURE `platform_user_roles` & `platform_roles` HAVE RLS ENABLED
-- ----------------------------------------------------------------------------
-- Local SQL declared policies on `platform_user_roles` without an explicit
-- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` in all migration paths.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'platform_user_roles'
  ) THEN
    ALTER TABLE public.platform_user_roles ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.platform_user_roles FROM anon;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'platform_roles'
  ) THEN
    ALTER TABLE public.platform_roles ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.platform_roles FROM anon;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. ADDITIVE OWNER TRACKING ON `new_production_batches` (PRESERVING ALL 17 ROWS)
-- ----------------------------------------------------------------------------
-- Live `new_production_batches` currently lacks `owner_id` UUID for strict
-- tenant attribution, while `new_supabase_only_backend_migration.sql` checks
-- for `owner_id`. Add nullable `owner_id` without modifying any existing rows.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'new_production_batches'
  ) THEN
    ALTER TABLE public.new_production_batches
      ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. SAFE `updated_at` RECONCILIATION ON CORE MUTABLE TABLES
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.new_touch_updated_at_generic()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
  target_tables TEXT[] := ARRAY[
    'customer_orders',
    'customer_returns',
    'new_order_invoices',
    'manufacturer_recipes',
    'manufacturer_open_requests',
    'manufacturer_open_request_responses'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'updated_at'
    ) THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_new_phase4a_touch_%I ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_new_phase4a_touch_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.new_touch_updated_at_generic();',
        tbl,
        tbl
      );
    END IF;
  END LOOP;
END $$;
