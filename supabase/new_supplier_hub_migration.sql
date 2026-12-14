-- ============================================================================
-- PICKLEPRO: SUPPLIER HUB COMPLETE MARKETPLACE & PRIVACY MIGRATION
-- ============================================================================
-- File: supabase/new_supplier_hub_migration.sql
-- Purpose:
--   1. Multi-godown warehouse registry (new_supplier_godowns)
--   2. Raw agricultural ingredient stock listings (new_supplier_ingredients)
--   3. Stock adjustment & reservation ledger (new_ingredient_stock_logs)
--   4. Manufacturer ingredient enquiries / requirements (new_manufacturer_requirements)
--   5. Extend existing Business Chat (new_business_conversations, new_business_messages)
--      with Supplier Hub context + strict participant-only RLS policies
--   6. Atomic PostgreSQL RPCs for stock sync, godown sync, and safe delete
--   7. Supabase Storage bucket & RLS policies on fpo-marketplace-media
-- ============================================================================

BEGIN;

-- Ensure helper functions exist safely (idempotent)
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Ensure service_role & authenticated profile resolution grants work reliably
GRANT SELECT ON public.manufacturer_profiles TO service_role;
GRANT SELECT ON public.customer_profiles TO service_role;
GRANT SELECT ON public.supplier_profiles TO authenticated, service_role;

-- Allow authenticated B2B users (Suppliers / Manufacturers) to read basic public profile display names
DROP POLICY IF EXISTS "Authenticated B2B users can view supplier profiles" ON public.supplier_profiles;
CREATE POLICY "Authenticated B2B users can view supplier profiles"
  ON public.supplier_profiles FOR SELECT TO authenticated
  USING (true);

-- ============================================================================
-- 1. SUPPLIER GODOWNS / WAREHOUSES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.new_supplier_godowns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  godown_name TEXT NOT NULL CHECK (length(trim(godown_name)) >= 2),
  address TEXT NOT NULL CHECK (length(trim(address)) >= 3),
  city TEXT NOT NULL CHECK (length(trim(city)) >= 2),
  state TEXT NOT NULL CHECK (length(trim(state)) >= 2),
  postal_code TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_new_supplier_godowns_name_city
  ON public.new_supplier_godowns (supplier_user_id, lower(trim(godown_name)), lower(trim(city)));

CREATE INDEX IF NOT EXISTS idx_new_supplier_godowns_owner
  ON public.new_supplier_godowns (supplier_user_id, is_active);

CREATE INDEX IF NOT EXISTS idx_new_supplier_godowns_city_state
  ON public.new_supplier_godowns (lower(city), lower(state));

DROP TRIGGER IF EXISTS trg_touch_new_supplier_godowns ON public.new_supplier_godowns;
CREATE TRIGGER trg_touch_new_supplier_godowns
  BEFORE UPDATE ON public.new_supplier_godowns
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.new_supplier_godowns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read active godowns or own" ON public.new_supplier_godowns;
CREATE POLICY "Authenticated users read active godowns or own"
  ON public.new_supplier_godowns FOR SELECT TO authenticated
  USING (is_active = true OR auth.uid() = supplier_user_id OR public.is_admin());

DROP POLICY IF EXISTS "Suppliers insert own godowns" ON public.new_supplier_godowns;
CREATE POLICY "Suppliers insert own godowns"
  ON public.new_supplier_godowns FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = supplier_user_id);

DROP POLICY IF EXISTS "Suppliers update own godowns" ON public.new_supplier_godowns;
CREATE POLICY "Suppliers update own godowns"
  ON public.new_supplier_godowns FOR UPDATE TO authenticated
  USING (auth.uid() = supplier_user_id OR public.is_admin())
  WITH CHECK (auth.uid() = supplier_user_id OR public.is_admin());

DROP POLICY IF EXISTS "Suppliers delete own godowns" ON public.new_supplier_godowns;
CREATE POLICY "Suppliers delete own godowns"
  ON public.new_supplier_godowns FOR DELETE TO authenticated
  USING (auth.uid() = supplier_user_id OR public.is_admin());

GRANT ALL ON public.new_supplier_godowns TO postgres, authenticated, service_role;

-- ============================================================================
-- 2. SUPPLIER RAW INGREDIENT LISTINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.new_supplier_ingredients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  godown_id UUID NOT NULL REFERENCES public.new_supplier_godowns(id) ON DELETE RESTRICT,
  supplier_business_name TEXT NOT NULL DEFAULT '',
  ingredient_name TEXT NOT NULL CHECK (length(trim(ingredient_name)) >= 2),
  ingredient_category TEXT NOT NULL CHECK (length(trim(ingredient_category)) >= 2),
  total_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (total_quantity_kg >= 0),
  available_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (available_quantity_kg >= 0),
  reserved_quantity_kg NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (reserved_quantity_kg >= 0),
  sold_quantity_kg NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (sold_quantity_kg >= 0),
  quality_grade TEXT NOT NULL CHECK (length(trim(quality_grade)) >= 2),
  custom_quality_specs TEXT NOT NULL DEFAULT '',
  price_per_kg NUMERIC(12, 2) NULL CHECK (price_per_kg IS NULL OR price_per_kg > 0),
  available_from_date DATE NOT NULL,
  godown_name TEXT NOT NULL CHECK (length(trim(godown_name)) >= 2),
  godown_address TEXT NOT NULL CHECK (length(trim(godown_address)) >= 3),
  city TEXT NOT NULL CHECK (length(trim(city)) >= 2),
  state TEXT NOT NULL CHECK (length(trim(state)) >= 2),
  postal_code TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  stock_status TEXT NOT NULL DEFAULT 'Available' CHECK (stock_status IN ('Available', 'Reserved', 'Sold Out')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_supplier_ingredients_owner
  ON public.new_supplier_ingredients (supplier_user_id, is_active, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_supplier_ingredients_godown
  ON public.new_supplier_ingredients (godown_id);

CREATE INDEX IF NOT EXISTS idx_new_supplier_ingredients_name
  ON public.new_supplier_ingredients (lower(ingredient_name));

CREATE INDEX IF NOT EXISTS idx_new_supplier_ingredients_city_state
  ON public.new_supplier_ingredients (lower(city), lower(state));

CREATE INDEX IF NOT EXISTS idx_new_supplier_ingredients_status_qty
  ON public.new_supplier_ingredients (stock_status, is_active, available_quantity_kg DESC);

DROP TRIGGER IF EXISTS trg_touch_new_supplier_ingredients ON public.new_supplier_ingredients;
CREATE TRIGGER trg_touch_new_supplier_ingredients
  BEFORE UPDATE ON public.new_supplier_ingredients
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.new_supplier_ingredients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users read active ingredient listings or own" ON public.new_supplier_ingredients;
CREATE POLICY "Authenticated users read active ingredient listings or own"
  ON public.new_supplier_ingredients FOR SELECT TO authenticated
  USING (is_active = true OR auth.uid() = supplier_user_id OR public.is_admin());

DROP POLICY IF EXISTS "Suppliers insert own ingredient listings" ON public.new_supplier_ingredients;
CREATE POLICY "Suppliers insert own ingredient listings"
  ON public.new_supplier_ingredients FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = supplier_user_id
    AND EXISTS (
      SELECT 1 FROM public.new_supplier_godowns g
      WHERE g.id = godown_id AND g.supplier_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Suppliers update own ingredient listings" ON public.new_supplier_ingredients;
CREATE POLICY "Suppliers update own ingredient listings"
  ON public.new_supplier_ingredients FOR UPDATE TO authenticated
  USING (auth.uid() = supplier_user_id OR public.is_admin())
  WITH CHECK (auth.uid() = supplier_user_id OR public.is_admin());

DROP POLICY IF EXISTS "Suppliers delete own ingredient listings" ON public.new_supplier_ingredients;
CREATE POLICY "Suppliers delete own ingredient listings"
  ON public.new_supplier_ingredients FOR DELETE TO authenticated
  USING (auth.uid() = supplier_user_id OR public.is_admin());

GRANT ALL ON public.new_supplier_ingredients TO postgres, authenticated, service_role;

-- ============================================================================
-- 3. STOCK AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.new_ingredient_stock_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ingredient_id UUID NOT NULL REFERENCES public.new_supplier_ingredients(id) ON DELETE CASCADE,
  supplier_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  change_type TEXT NOT NULL CHECK (
    change_type IN (
      'CREATED',
      'STOCK_ADDED',
      'STOCK_REDUCED',
      'STOCK_SET',
      'ENQUIRY_CONFIRMED_RESERVED',
      'ENQUIRY_RELEASED',
      'SOLD_OUT',
      'DEACTIVATED',
      'REACTIVATED',
      'LOCATION_SYNCED',
      'EDITED'
    )
  ),
  delta_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
  previous_available_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
  new_available_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
  previous_reserved_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
  new_reserved_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reference_requirement_id UUID NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_ingredient_stock_logs_ing
  ON public.new_ingredient_stock_logs (ingredient_id, created_at DESC);

ALTER TABLE public.new_ingredient_stock_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Suppliers read own stock logs" ON public.new_ingredient_stock_logs;
CREATE POLICY "Suppliers read own stock logs"
  ON public.new_ingredient_stock_logs FOR SELECT TO authenticated
  USING (auth.uid() = supplier_user_id OR public.is_admin());

DROP POLICY IF EXISTS "Suppliers insert own stock logs" ON public.new_ingredient_stock_logs;
CREATE POLICY "Suppliers insert own stock logs"
  ON public.new_ingredient_stock_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = supplier_user_id OR public.is_admin());

GRANT ALL ON public.new_ingredient_stock_logs TO postgres, authenticated, service_role;

-- ============================================================================
-- 4. MANUFACTURER REQUIREMENTS / PROCUREMENT ENQUIRIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.new_manufacturer_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_business_name TEXT NOT NULL DEFAULT '',
  supplier_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ingredient_listing_id UUID NOT NULL REFERENCES public.new_supplier_ingredients(id) ON DELETE RESTRICT,
  ingredient_name TEXT NOT NULL CHECK (length(trim(ingredient_name)) >= 2),
  required_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (required_quantity_kg > 0),
  required_quality_grade TEXT NOT NULL DEFAULT '',
  desired_purchase_date DATE NOT NULL,
  desired_delivery_date DATE NOT NULL,
  manufacturer_delivery_location TEXT NOT NULL CHECK (length(trim(manufacturer_delivery_location)) >= 3),
  additional_requirements TEXT NOT NULL DEFAULT '',
  godown_name TEXT NOT NULL DEFAULT '',
  supplier_city TEXT NOT NULL DEFAULT '',
  supplier_state TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_discussion', 'confirmed', 'rejected', 'cancelled', 'fulfilled')
  ),
  supplier_response_note TEXT NOT NULL DEFAULT '',
  stock_reserved_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_mfg_requirements_mfg
  ON public.new_manufacturer_requirements (manufacturer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_mfg_requirements_sup
  ON public.new_manufacturer_requirements (supplier_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_mfg_requirements_listing
  ON public.new_manufacturer_requirements (ingredient_listing_id);

DROP TRIGGER IF EXISTS trg_touch_new_manufacturer_requirements ON public.new_manufacturer_requirements;
CREATE TRIGGER trg_touch_new_manufacturer_requirements
  BEFORE UPDATE ON public.new_manufacturer_requirements
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- Trigger: enforce requirement creation validity without reserving/deducting stock
CREATE OR REPLACE FUNCTION public.validate_new_manufacturer_requirement_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing public.new_supplier_ingredients;
BEGIN
  SELECT * INTO v_listing
  FROM public.new_supplier_ingredients
  WHERE id = NEW.ingredient_listing_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingredient listing not found' USING ERRCODE = '22023';
  END IF;

  IF NOT v_listing.is_active OR v_listing.stock_status = 'Sold Out' OR v_listing.available_quantity_kg <= 0 THEN
    RAISE EXCEPTION 'Cannot submit requirement for a Sold Out or inactive listing' USING ERRCODE = '22023';
  END IF;

  IF NEW.required_quantity_kg > v_listing.available_quantity_kg THEN
    RAISE EXCEPTION 'Required quantity (% kg) exceeds available stock (% kg)',
      NEW.required_quantity_kg, v_listing.available_quantity_kg
      USING ERRCODE = '22023';
  END IF;

  IF NEW.desired_delivery_date < NEW.desired_purchase_date THEN
    RAISE EXCEPTION 'Desired delivery date cannot be earlier than desired purchase date' USING ERRCODE = '22023';
  END IF;

  -- Bind authoritative listing/supplier metadata server-side
  NEW.supplier_user_id := v_listing.supplier_user_id;
  NEW.ingredient_name := v_listing.ingredient_name;
  NEW.godown_name := v_listing.godown_name;
  NEW.supplier_city := v_listing.city;
  NEW.supplier_state := v_listing.state;
  NEW.status := 'pending';
  NEW.stock_reserved_at := NULL;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_new_mfg_req_insert ON public.new_manufacturer_requirements;
CREATE TRIGGER trg_validate_new_mfg_req_insert
  BEFORE INSERT ON public.new_manufacturer_requirements
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_new_manufacturer_requirement_insert();

ALTER TABLE public.new_manufacturer_requirements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants read own manufacturer requirements" ON public.new_manufacturer_requirements;
CREATE POLICY "Participants read own manufacturer requirements"
  ON public.new_manufacturer_requirements FOR SELECT TO authenticated
  USING (
    auth.uid() = manufacturer_user_id
    OR auth.uid() = supplier_user_id
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Manufacturers create own requirements" ON public.new_manufacturer_requirements;
CREATE POLICY "Manufacturers create own requirements"
  ON public.new_manufacturer_requirements FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = manufacturer_user_id);

DROP POLICY IF EXISTS "Participants update own requirements" ON public.new_manufacturer_requirements;
CREATE POLICY "Participants update own requirements"
  ON public.new_manufacturer_requirements FOR UPDATE TO authenticated
  USING (
    auth.uid() = manufacturer_user_id
    OR auth.uid() = supplier_user_id
    OR public.is_admin()
  )
  WITH CHECK (
    auth.uid() = manufacturer_user_id
    OR auth.uid() = supplier_user_id
    OR public.is_admin()
  );

GRANT ALL ON public.new_manufacturer_requirements TO postgres, authenticated, service_role;

-- ============================================================================
-- 5. EXTEND EXISTING BUSINESS CHAT & HARDEN PARTICIPANT PRIVACY RLS
-- ============================================================================
ALTER TABLE public.new_business_conversations
  ADD COLUMN IF NOT EXISTS ingredient_listing_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS requirement_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS desired_purchase_date TEXT NULL,
  ADD COLUMN IF NOT EXISTS desired_delivery_date TEXT NULL,
  ADD COLUMN IF NOT EXISTS godown_name TEXT NULL,
  ADD COLUMN IF NOT EXISTS supplier_city TEXT NULL,
  ADD COLUMN IF NOT EXISTS supplier_state TEXT NULL,
  ADD COLUMN IF NOT EXISTS last_message TEXT NULL;

ALTER TABLE public.new_business_messages
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_new_biz_conv_mfg
  ON public.new_business_conversations (manufacturer_user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_conv_sup
  ON public.new_business_conversations (supplier_user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_msg_conv
  ON public.new_business_messages (conversation_id, timestamp ASC);

-- Replace permissive open policies with strict participant-only RLS
DROP POLICY IF EXISTS "Enable all on new_business_conversations" ON public.new_business_conversations;
DROP POLICY IF EXISTS "Enable all on new_business_messages" ON public.new_business_messages;
DROP POLICY IF EXISTS "Participants read own conversations" ON public.new_business_conversations;
DROP POLICY IF EXISTS "Participants create conversations" ON public.new_business_conversations;
DROP POLICY IF EXISTS "Participants update own conversations" ON public.new_business_conversations;
DROP POLICY IF EXISTS "Participants read own messages" ON public.new_business_messages;
DROP POLICY IF EXISTS "Participants insert own messages" ON public.new_business_messages;

CREATE POLICY "Participants read own conversations"
  ON public.new_business_conversations FOR SELECT TO authenticated
  USING (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
    OR public.is_admin()
  );

CREATE POLICY "Participants create conversations"
  ON public.new_business_conversations FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
    OR public.is_admin()
  );

CREATE POLICY "Participants update own conversations"
  ON public.new_business_conversations FOR UPDATE TO authenticated
  USING (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
    OR public.is_admin()
  )
  WITH CHECK (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
    OR public.is_admin()
  );

CREATE POLICY "Participants read own messages"
  ON public.new_business_messages FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.new_business_conversations c
      WHERE c.id = conversation_id
        AND (
          auth.uid()::text = c.manufacturer_user_id
          OR auth.uid()::text = c.supplier_user_id
        )
    )
  );

CREATE POLICY "Participants insert own messages"
  ON public.new_business_messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid()::text = sender_id
    AND EXISTS (
      SELECT 1 FROM public.new_business_conversations c
      WHERE c.id = conversation_id
        AND (
          auth.uid()::text = c.manufacturer_user_id
          OR auth.uid()::text = c.supplier_user_id
        )
    )
  );

REVOKE ALL ON public.new_business_conversations FROM anon;
REVOKE ALL ON public.new_business_messages FROM anon;
GRANT ALL ON public.new_business_conversations TO postgres, authenticated, service_role;
GRANT ALL ON public.new_business_messages TO postgres, authenticated, service_role;

-- ============================================================================
-- 6. ATOMIC SERVER-ENFORCED POSTGRESQL RPCs
-- ============================================================================

-- 6A. Update Godown and sync physical address/city/state across linked ingredients
CREATE OR REPLACE FUNCTION public.new_update_godown_and_sync_ingredients(
  p_godown_id UUID,
  p_godown_name TEXT,
  p_address TEXT,
  p_city TEXT,
  p_state TEXT,
  p_postal_code TEXT DEFAULT ''
)
RETURNS public.new_supplier_godowns
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_godown public.new_supplier_godowns;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_godown
  FROM public.new_supplier_godowns
  WHERE id = p_godown_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Godown not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_godown.supplier_user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to modify this godown' USING ERRCODE = '42501';
  END IF;

  IF length(trim(COALESCE(p_city, ''))) < 2 OR length(trim(COALESCE(p_state, ''))) < 2 THEN
    RAISE EXCEPTION 'City and State are mandatory for every godown' USING ERRCODE = '22023';
  END IF;

  UPDATE public.new_supplier_godowns
  SET godown_name = trim(p_godown_name),
      address = trim(p_address),
      city = trim(p_city),
      state = trim(p_state),
      postal_code = trim(COALESCE(p_postal_code, '')),
      updated_at = now()
  WHERE id = p_godown_id
  RETURNING * INTO v_godown;

  UPDATE public.new_supplier_ingredients
  SET godown_name = v_godown.godown_name,
      godown_address = v_godown.address,
      city = v_godown.city,
      state = v_godown.state,
      postal_code = v_godown.postal_code,
      updated_at = now()
  WHERE godown_id = p_godown_id;

  RETURN v_godown;
END;
$$;

-- 6B. Atomic stock quantity & status update with audit log
CREATE OR REPLACE FUNCTION public.new_adjust_ingredient_stock(
  p_ingredient_id UUID,
  p_new_available_kg NUMERIC,
  p_stock_status TEXT DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT NULL,
  p_note TEXT DEFAULT ''
)
RETURNS public.new_supplier_ingredients
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.new_supplier_ingredients;
  v_prev_avail NUMERIC;
  v_next_avail NUMERIC;
  v_next_status TEXT;
  v_next_active BOOLEAN;
  v_change_type TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.new_supplier_ingredients
  WHERE id = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingredient listing not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_row.supplier_user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to modify this ingredient listing' USING ERRCODE = '42501';
  END IF;

  v_prev_avail := v_row.available_quantity_kg;
  v_next_avail := GREATEST(0, ROUND(COALESCE(p_new_available_kg, v_prev_avail)::numeric, 2));
  v_next_active := COALESCE(p_is_active, v_row.is_active);

  v_next_status := COALESCE(
    NULLIF(trim(p_stock_status), ''),
    CASE
      WHEN v_next_avail = 0 THEN 'Sold Out'
      WHEN v_row.reserved_quantity_kg > 0 AND v_next_avail = 0 THEN 'Reserved'
      ELSE 'Available'
    END
  );

  IF v_next_status = 'Sold Out' THEN
    v_next_avail := 0;
  END IF;

  IF v_next_status NOT IN ('Available', 'Reserved', 'Sold Out') THEN
    RAISE EXCEPTION 'Invalid stock status: %', v_next_status USING ERRCODE = '22023';
  END IF;

  v_change_type := CASE
    WHEN v_next_active = false AND v_row.is_active = true THEN 'DEACTIVATED'
    WHEN v_next_active = true AND v_row.is_active = false THEN 'REACTIVATED'
    WHEN v_next_status = 'Sold Out' THEN 'SOLD_OUT'
    WHEN v_next_avail > v_prev_avail THEN 'STOCK_ADDED'
    WHEN v_next_avail < v_prev_avail THEN 'STOCK_REDUCED'
    ELSE 'STOCK_SET'
  END;

  UPDATE public.new_supplier_ingredients
  SET available_quantity_kg = v_next_avail,
      total_quantity_kg = GREATEST(total_quantity_kg, v_next_avail + reserved_quantity_kg + sold_quantity_kg),
      stock_status = v_next_status,
      is_active = v_next_active,
      updated_at = now()
  WHERE id = p_ingredient_id
  RETURNING * INTO v_row;

  INSERT INTO public.new_ingredient_stock_logs (
    ingredient_id,
    supplier_user_id,
    actor_user_id,
    change_type,
    delta_kg,
    previous_available_kg,
    new_available_kg,
    previous_reserved_kg,
    new_reserved_kg,
    note
  )
  VALUES (
    v_row.id,
    v_row.supplier_user_id,
    v_uid,
    v_change_type,
    v_next_avail - v_prev_avail,
    v_prev_avail,
    v_next_avail,
    v_row.reserved_quantity_kg,
    v_row.reserved_quantity_kg,
    trim(COALESCE(p_note, ''))
  );

  RETURN v_row;
END;
$$;

-- 6C. Atomic Confirm / Reserve / Reject / Fulfill Manufacturer Requirement
CREATE OR REPLACE FUNCTION public.new_confirm_requirement_and_reserve_stock(
  p_requirement_id UUID,
  p_action TEXT,
  p_supplier_note TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.new_manufacturer_requirements;
  v_ing public.new_supplier_ingredients;
  v_prev_avail NUMERIC;
  v_prev_res NUMERIC;
  v_next_avail NUMERIC;
  v_next_res NUMERIC;
  v_next_sold NUMERIC;
  v_next_status TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req
  FROM public.new_manufacturer_requirements
  WHERE id = p_requirement_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Requirement not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_req.supplier_user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the owning supplier may confirm or update this requirement' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_ing
  FROM public.new_supplier_ingredients
  WHERE id = v_req.ingredient_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Linked ingredient listing not found' USING ERRCODE = 'P0002';
  END IF;

  v_prev_avail := v_ing.available_quantity_kg;
  v_prev_res := v_ing.reserved_quantity_kg;

  IF p_action = 'confirm' THEN
    IF v_req.status NOT IN ('pending', 'in_discussion') THEN
      RAISE EXCEPTION 'Requirement is already %', v_req.status USING ERRCODE = '22023';
    END IF;
    IF v_ing.available_quantity_kg < v_req.required_quantity_kg THEN
      RAISE EXCEPTION 'Insufficient available stock (% kg available, % kg requested)',
        v_ing.available_quantity_kg, v_req.required_quantity_kg
        USING ERRCODE = '22023';
    END IF;

    v_next_avail := v_ing.available_quantity_kg - v_req.required_quantity_kg;
    v_next_res := v_ing.reserved_quantity_kg + v_req.required_quantity_kg;
    v_next_status := CASE
      WHEN v_next_avail = 0 AND v_next_res > 0 THEN 'Reserved'
      WHEN v_next_avail = 0 THEN 'Sold Out'
      ELSE 'Available'
    END;

    UPDATE public.new_supplier_ingredients
    SET available_quantity_kg = v_next_avail,
        reserved_quantity_kg = v_next_res,
        stock_status = v_next_status,
        updated_at = now()
    WHERE id = v_ing.id
    RETURNING * INTO v_ing;

    UPDATE public.new_manufacturer_requirements
    SET status = 'confirmed',
        supplier_response_note = trim(COALESCE(p_supplier_note, '')),
        stock_reserved_at = now(),
        updated_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

    INSERT INTO public.new_ingredient_stock_logs (
      ingredient_id, supplier_user_id, actor_user_id, change_type, delta_kg,
      previous_available_kg, new_available_kg, previous_reserved_kg, new_reserved_kg,
      reference_requirement_id, note
    )
    VALUES (
      v_ing.id, v_ing.supplier_user_id, v_uid, 'ENQUIRY_CONFIRMED_RESERVED',
      -v_req.required_quantity_kg, v_prev_avail, v_next_avail, v_prev_res, v_next_res,
      v_req.id, COALESCE(NULLIF(trim(p_supplier_note), ''), 'Confirmed manufacturer requirement and reserved stock')
    );

  ELSIF p_action = 'reject' THEN
    IF v_req.status = 'confirmed' THEN
      v_next_avail := v_ing.available_quantity_kg + v_req.required_quantity_kg;
      v_next_res := GREATEST(0, v_ing.reserved_quantity_kg - v_req.required_quantity_kg);
      UPDATE public.new_supplier_ingredients
      SET available_quantity_kg = v_next_avail,
          reserved_quantity_kg = v_next_res,
          stock_status = CASE WHEN v_next_avail > 0 THEN 'Available' ELSE stock_status END,
          updated_at = now()
      WHERE id = v_ing.id
      RETURNING * INTO v_ing;

      INSERT INTO public.new_ingredient_stock_logs (
        ingredient_id, supplier_user_id, actor_user_id, change_type, delta_kg,
        previous_available_kg, new_available_kg, previous_reserved_kg, new_reserved_kg,
        reference_requirement_id, note
      )
      VALUES (
        v_ing.id, v_ing.supplier_user_id, v_uid, 'ENQUIRY_RELEASED',
        v_req.required_quantity_kg, v_prev_avail, v_next_avail, v_prev_res, v_next_res,
        v_req.id, COALESCE(NULLIF(trim(p_supplier_note), ''), 'Released reserved stock after cancellation/rejection')
      );
    END IF;

    UPDATE public.new_manufacturer_requirements
    SET status = 'rejected',
        supplier_response_note = trim(COALESCE(p_supplier_note, '')),
        updated_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;

  ELSIF p_action = 'fulfill' THEN
    IF v_req.status <> 'confirmed' THEN
      RAISE EXCEPTION 'Only confirmed requirements can be marked fulfilled' USING ERRCODE = '22023';
    END IF;

    v_next_res := GREATEST(0, v_ing.reserved_quantity_kg - v_req.required_quantity_kg);
    v_next_sold := v_ing.sold_quantity_kg + v_req.required_quantity_kg;
    v_next_status := CASE
      WHEN v_ing.available_quantity_kg = 0 AND v_next_res = 0 THEN 'Sold Out'
      WHEN v_ing.available_quantity_kg = 0 AND v_next_res > 0 THEN 'Reserved'
      ELSE 'Available'
    END;

    UPDATE public.new_supplier_ingredients
    SET reserved_quantity_kg = v_next_res,
        sold_quantity_kg = v_next_sold,
        stock_status = v_next_status,
        updated_at = now()
    WHERE id = v_ing.id
    RETURNING * INTO v_ing;

    UPDATE public.new_manufacturer_requirements
    SET status = 'fulfilled',
        supplier_response_note = trim(COALESCE(p_supplier_note, '')),
        updated_at = now()
    WHERE id = v_req.id
    RETURNING * INTO v_req;
  ELSE
    RAISE EXCEPTION 'Unsupported action: %', p_action USING ERRCODE = '22023';
  END IF;

  RETURN jsonb_build_object(
    'requirement', to_jsonb(v_req),
    'ingredient', to_jsonb(v_ing)
  );
END;
$$;

-- 6D. Safe delete listing (blocked if linked to active transactions/requirements/chats)
CREATE OR REPLACE FUNCTION public.new_delete_supplier_ingredient(
  p_ingredient_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.new_supplier_ingredients;
  v_has_reqs BOOLEAN;
  v_has_chats BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM public.new_supplier_ingredients
  WHERE id = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingredient listing not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_row.supplier_user_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to delete this listing' USING ERRCODE = '42501';
  END IF;

  IF v_row.reserved_quantity_kg > 0 OR v_row.sold_quantity_kg > 0 THEN
    RAISE EXCEPTION 'Cannot delete listing with reserved or sold stock. Mark Sold Out or deactivate instead.' USING ERRCODE = '23503';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.new_manufacturer_requirements
    WHERE ingredient_listing_id = p_ingredient_id
      AND status IN ('pending', 'in_discussion', 'confirmed', 'fulfilled')
  ) INTO v_has_reqs;

  IF v_has_reqs THEN
    RAISE EXCEPTION 'Cannot delete listing linked to manufacturer requirements. Deactivate listing instead.' USING ERRCODE = '23503';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.new_business_conversations
    WHERE ingredient_listing_id = p_ingredient_id::text
  ) INTO v_has_chats;

  IF v_has_chats THEN
    RAISE EXCEPTION 'Cannot delete listing linked to active business chat negotiations. Deactivate listing instead.' USING ERRCODE = '23503';
  END IF;

  DELETE FROM public.new_supplier_ingredients WHERE id = p_ingredient_id;
  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.new_update_godown_and_sync_ingredients(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.new_adjust_ingredient_stock(UUID, NUMERIC, TEXT, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.new_confirm_requirement_and_reserve_stock(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.new_delete_supplier_ingredient(UUID) TO authenticated;

-- ============================================================================
-- 7. SUPABASE STORAGE BUCKET & POLICIES (fpo-marketplace-media)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('fpo-marketplace-media', 'fpo-marketplace-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read fpo marketplace media" ON storage.objects;
CREATE POLICY "Public read fpo marketplace media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'fpo-marketplace-media');

DROP POLICY IF EXISTS "Suppliers upload own marketplace media" ON storage.objects;
CREATE POLICY "Suppliers upload own marketplace media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fpo-marketplace-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Suppliers update own marketplace media" ON storage.objects;
CREATE POLICY "Suppliers update own marketplace media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'fpo-marketplace-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Suppliers delete own marketplace media" ON storage.objects;
CREATE POLICY "Suppliers delete own marketplace media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'fpo-marketplace-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

COMMIT;
