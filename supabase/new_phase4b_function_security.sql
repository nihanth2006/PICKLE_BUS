-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4B Database Functions, RPC & Trigger Security
-- Strictly Additive, Non-Destructive, Idempotent Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Critical Vulnerabilities Remediated:
--   1. `public.confirm_razorpay_order_payment` previously granted EXECUTE to
--      `authenticated`, allowing any customer to mark their own order SUCCESS /
--      CONFIRMED without Razorpay HMAC verification. Now locked strictly to
--      `service_role` with internal server-caller + replay checks.
--   2. Internal `SECURITY DEFINER` DDL helper functions and FEFO/FIFO stock
--      mutation RPCs had default `PUBLIC` EXECUTE privileges. Now revoked from
--      `PUBLIC`, `anon`, and `authenticated` and locked to `service_role`.
--   3. Defense-in-depth database triggers added to prevent client-side payment
--      tampering on `customer_orders`, `new_supplier_payment_requests`, and
--      `new_supplier_payment_history`, and to protect Approved/Active recipe
--      versions from unauthorized overwrite or deletion.
--   4. Automated sweep guarantees `SET search_path = public` on every
--      `SECURITY DEFINER` function in `public`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. LOCK DOWN `confirm_razorpay_order_payment` (CRITICAL PAYMENT VULNERABILITY)
-- ----------------------------------------------------------------------------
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
  v_order public.customer_orders;
BEGIN
  -- STRICT SERVER-ONLY GUARD: Reject any browser / authenticated / anon caller.
  -- Only trusted server-side Razorpay verification (`service_role`) may invoke.
  IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
     OR COALESCE(auth.role(), '') IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'Only verified server-side Razorpay verification may confirm order payment'
      USING ERRCODE = '42501';
  END IF;

  IF NULLIF(trim(COALESCE(p_razorpay_order_id, '')), '') IS NULL
     OR NULLIF(trim(COALESCE(p_razorpay_payment_id, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Verified Razorpay order ID and payment ID are required'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.customer_orders
  WHERE razorpay_order_id = trim(p_razorpay_order_id)
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order with Razorpay order ID (%) not found', p_razorpay_order_id
      USING ERRCODE = 'P0002';
  END IF;

  -- Prevent duplicate / conflicting payment replay
  IF upper(COALESCE(v_order.payment_status, '')) IN ('PAID', 'SUCCESS') THEN
    IF COALESCE(v_order.razorpay_payment_id, '') = trim(p_razorpay_payment_id) THEN
      RETURN v_order;
    END IF;
    RAISE EXCEPTION 'Order is already marked PAID with a different Razorpay payment ID'
      USING ERRCODE = '23505';
  END IF;

  UPDATE public.customer_orders
  SET payment_status = 'PAID',
      status = 'CONFIRMED',
      payment_method = COALESCE(NULLIF(trim(p_payment_method), ''), payment_method),
      razorpay_payment_id = trim(p_razorpay_payment_id),
      paid_at = COALESCE(paid_at, now())
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_razorpay_order_payment(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_razorpay_order_payment(TEXT, TEXT, TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. LOCK DOWN INTERNAL DDL HELPER FUNCTIONS & STOCK/FIFO MUTATION RPCs
-- ----------------------------------------------------------------------------
-- All FEFO/FIFO stock mutation RPCs are invoked exclusively by Edge Functions
-- (`service_role`), never directly by browser clients.
DO $$
DECLARE
  fn_sig TEXT;
  server_only_rpcs TEXT[] := ARRAY[
    'public.new_reserve_order_stock_fefo(text, jsonb)',
    'public.new_finalize_order_stock(text)',
    'public.new_release_order_stock(text)',
    'public.new_allocate_fifo_preservation_batches(text, text, uuid, jsonb)',
    'public.new_mark_fifo_allocations_dispatched(text, text)',
    'public.new_restore_fifo_allocations_on_cancel(text)',
    'public.consume_shop_inventory_fefo(text, text, integer)',
    'public.new_harden_customer_table(text)',
    'public.new_harden_table_base(text)',
    'public.new_add_fk_not_valid(text, text, text, text, text, text, text)',
    'public.new_add_check_not_valid(text, text[], text, text)',
    'public.new_create_index_if_cols_exist(text, text, text[], text)',
    'public.expire_stale_listings()'
  ];
BEGIN
  FOREACH fn_sig IN ARRAY server_only_rpcs LOOP
    IF to_regprocedure(fn_sig) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated;', fn_sig);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role;', fn_sig);
    END IF;
  END LOOP;
END $$;

-- Revoke PUBLIC & anon EXECUTE on authenticated-only user/B2B RPCs
DO $$
DECLARE
  fn_sig TEXT;
  auth_only_rpcs TEXT[] := ARRAY[
    'public.get_my_auth_context()',
    'public.register_supplier_onboarding(text, text, text, text, text, text, boolean, text, text, text, text, text)',
    'public.register_manufacturer_role()',
    'public.is_admin()',
    'public.is_super_admin()',
    'public.is_verification_admin()',
    'public.is_approved_manufacturer()',
    'public.new_get_manufacturer_analytics_snapshot(uuid, integer)',
    'public.new_generate_preservation_batch_code(text, date)'
  ];
BEGIN
  FOREACH fn_sig IN ARRAY auth_only_rpcs LOOP
    IF to_regprocedure(fn_sig) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon;', fn_sig);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role;', fn_sig);
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. DEFENSE-IN-DEPTH PAYMENT & ORDER INTEGRITY TRIGGERS
-- ----------------------------------------------------------------------------

-- 3a. Guard `customer_orders` against ANY direct client payment/total/status tampering or deletion
CREATE OR REPLACE FUNCTION public.new_guard_customer_orders_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
BEGIN
  is_client_caller :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF is_client_caller THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Direct deletion of customer orders is prohibited'
        USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'INSERT' THEN
      IF upper(COALESCE(to_jsonb(NEW)->>'payment_status', 'PENDING')) IN ('PAID', 'SUCCESS', 'CAPTURED') THEN
        RAISE EXCEPTION 'Orders cannot be created directly in PAID status from client'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF (to_jsonb(NEW)->>'payment_status') IS DISTINCT FROM (to_jsonb(OLD)->>'payment_status')
         OR (to_jsonb(NEW)->>'razorpay_order_id') IS DISTINCT FROM (to_jsonb(OLD)->>'razorpay_order_id')
         OR (to_jsonb(NEW)->>'razorpay_payment_id') IS DISTINCT FROM (to_jsonb(OLD)->>'razorpay_payment_id')
         OR (to_jsonb(NEW)->>'paid_at') IS DISTINCT FROM (to_jsonb(OLD)->>'paid_at')
         OR (to_jsonb(NEW)->>'subtotal') IS DISTINCT FROM (to_jsonb(OLD)->>'subtotal')
         OR (to_jsonb(NEW)->>'total') IS DISTINCT FROM (to_jsonb(OLD)->>'total')
         OR (to_jsonb(NEW)->>'delivery_charge') IS DISTINCT FROM (to_jsonb(OLD)->>'delivery_charge') THEN
        RAISE EXCEPTION 'Payment status and order pricing fields can only be modified by verified server payment verification'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_orders') THEN
    DROP TRIGGER IF EXISTS trg_new_guard_customer_orders_integrity ON public.customer_orders;
    CREATE TRIGGER trg_new_guard_customer_orders_integrity
      BEFORE INSERT OR UPDATE OR DELETE ON public.customer_orders
      FOR EACH ROW
      EXECUTE FUNCTION public.new_guard_customer_orders_integrity();
  END IF;
END $$;

-- 3b. Guard B2B Payment Tables (`new_supplier_payment_requests` & `new_supplier_payment_history`)
-- Even Verification Administrators, Suppliers, and Manufacturers CANNOT directly alter payment records.
CREATE OR REPLACE FUNCTION public.new_guard_b2b_payment_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
BEGIN
  is_client_caller :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF is_client_caller THEN
    RAISE EXCEPTION 'B2B payment records can only be created or updated through verified Razorpay server functions'
      USING ERRCODE = '42501';
  END IF;

  -- Even for server updates, block downgrading or mutating an already verified PAID payment to another payment ID
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'new_supplier_payment_requests' THEN
    IF upper(COALESCE(to_jsonb(OLD)->>'status', '')) = 'PAID'
       AND COALESCE((to_jsonb(OLD)->>'razorpay_signature_verified')::boolean, false) = true
       AND (
         (to_jsonb(NEW)->>'razorpay_payment_id') IS DISTINCT FROM (to_jsonb(OLD)->>'razorpay_payment_id')
         OR (to_jsonb(NEW)->>'amount_paise') IS DISTINCT FROM (to_jsonb(OLD)->>'amount_paise')
         OR upper(COALESCE(to_jsonb(NEW)->>'status', '')) <> 'PAID'
       ) THEN
      RAISE EXCEPTION 'Verified PAID B2B payment requests are immutable'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_supplier_payment_requests') THEN
    DROP TRIGGER IF EXISTS trg_new_guard_b2b_payment_integrity ON public.new_supplier_payment_requests;
    CREATE TRIGGER trg_new_guard_b2b_payment_integrity
      BEFORE INSERT OR UPDATE OR DELETE ON public.new_supplier_payment_requests
      FOR EACH ROW
      EXECUTE FUNCTION public.new_guard_b2b_payment_integrity();
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_supplier_payment_history') THEN
    DROP TRIGGER IF EXISTS trg_new_guard_b2b_payment_history_integrity ON public.new_supplier_payment_history;
    CREATE TRIGGER trg_new_guard_b2b_payment_history_integrity
      BEFORE INSERT OR UPDATE OR DELETE ON public.new_supplier_payment_history
      FOR EACH ROW
      EXECUTE FUNCTION public.new_guard_b2b_payment_integrity();
  END IF;
END $$;

-- 3c. Protect Approved / Active Recipe Versions From Silent Overwrite or Deletion
CREATE OR REPLACE FUNCTION public.new_guard_approved_recipe_immutability()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
  is_super BOOLEAN := false;
BEGIN
  is_client_caller :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF is_client_caller THEN
    BEGIN
      is_super := public.is_super_admin();
    EXCEPTION WHEN undefined_function THEN
      is_super := false;
    END;

    IF NOT is_super THEN
      IF TG_OP = 'DELETE' AND lower(COALESCE(OLD.status, '')) IN ('approved', 'active') THEN
        RAISE EXCEPTION 'Approved or Active recipe versions cannot be deleted; archive or create a new version instead'
          USING ERRCODE = '42501';
      END IF;

      IF TG_OP = 'UPDATE' AND lower(COALESCE(OLD.status, '')) IN ('approved', 'active') THEN
        -- Allow status transition to Archived, but block mutating ingredients/instructions/yield on approved versions
        IF NEW.ingredients IS DISTINCT FROM OLD.ingredients
           OR NEW.preparation_instructions IS DISTINCT FROM OLD.preparation_instructions
           OR NEW.expected_yield_kg IS DISTINCT FROM OLD.expected_yield_kg
           OR NEW.batch_size_kg IS DISTINCT FROM OLD.batch_size_kg THEN
          RAISE EXCEPTION 'Approved recipe ingredients and instructions are immutable; create a new recipe version'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_recipe_versions') THEN
    DROP TRIGGER IF EXISTS trg_new_guard_approved_recipe_immutability ON public.manufacturer_recipe_versions;
    CREATE TRIGGER trg_new_guard_approved_recipe_immutability
      BEFORE UPDATE OR DELETE ON public.manufacturer_recipe_versions
      FOR EACH ROW
      EXECUTE FUNCTION public.new_guard_approved_recipe_immutability();
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. AUTOMATED `search_path` SWEEP FOR ALL `SECURITY DEFINER` FUNCTIONS IN public
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT
      p.oid::regprocedure AS fn_sig,
      p.proconfig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef = true
      AND (
        p.proconfig IS NULL
        OR NOT EXISTS (
          SELECT 1 FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%'
        )
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public;', rec.fn_sig);
  END LOOP;
END $$;
