-- ============================================================================
-- PICKLEPRO — COMPLETE SUPPLIER HUB, PRIVATE REQUEST ROUTING, PURCHASE ORDER,
-- MATERIAL RECEIVING, RAW MATERIAL INVENTORY & 8-STAGE WORKFLOW MIGRATION
-- ============================================================================
-- SAFE, ADDITIVE, IDEMPOTENT SQL MIGRATION.
-- - Does NOT drop any tables
-- - Does NOT delete any existing user, order, or 56 pickle product records
-- - Does NOT disable Row Level Security (hardens RLS across all workflow tables)
-- - Preserves valid referential integrity across auth.users, profiles, requests,
--   purchase_orders, material receipts, inventory lots, ledger, and batches.
--
-- Execute in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 0. Ensure helper timestamp trigger exists
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Ensure core profile display columns exist across all legacy schema variants
ALTER TABLE IF EXISTS public.supplier_profiles
  ADD COLUMN IF NOT EXISTS org_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_person TEXT NOT NULL DEFAULT '';

-- Helper: check if caller is an active/approved manufacturer (or admin)
CREATE OR REPLACE FUNCTION public.new_is_manufacturer_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.manufacturer_profiles mp
      WHERE mp.id = auth.uid() AND mp.status IN ('Approved', 'Pending', 'Under Review')
    )
    OR EXISTS (
      SELECT 1 FROM public.platform_user_roles pur
      WHERE pur.user_id = auth.uid() AND pur.role_id = 'manufacturer'
    )
    OR EXISTS (
      SELECT 1 FROM public.customer_profiles cp
      WHERE cp.id = auth.uid() AND cp.role = 'manufacturer'
    )
  );
$$;

-- Helper: check if caller is a registered supplier
CREATE OR REPLACE FUNCTION public.new_is_supplier_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.supplier_profiles sp WHERE sp.id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.platform_user_roles pur
      WHERE pur.user_id = auth.uid() AND pur.role_id = 'supplier'
    )
    OR EXISTS (
      SELECT 1 FROM public.customer_profiles cp
      WHERE cp.id = auth.uid() AND cp.role = 'supplier'
    )
    OR EXISTS (
      SELECT 1 FROM public.new_supplier_godowns g WHERE g.supplier_user_id = auth.uid()
    )
  );
$$;

-- ============================================================================
-- 1. PRIVATE REQUEST ROUTING HARDENING (new_manufacturer_requirements)
-- ============================================================================
ALTER TABLE IF EXISTS public.new_manufacturer_requirements
  ADD COLUMN IF NOT EXISTS manufacturer_profile_id UUID REFERENCES public.manufacturer_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supplier_profile_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS accepted_quantity_kg NUMERIC(12, 2) CHECK (accepted_quantity_kg IS NULL OR accepted_quantity_kg > 0),
  ADD COLUMN IF NOT EXISTS proposed_delivery_date DATE,
  ADD COLUMN IF NOT EXISTS responded_by_supplier_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS purchase_order_id TEXT;

CREATE INDEX IF NOT EXISTS idx_new_mfg_req_supplier_private
  ON public.new_manufacturer_requirements (supplier_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_mfg_req_manufacturer_private
  ON public.new_manufacturer_requirements (manufacturer_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_mfg_req_po
  ON public.new_manufacturer_requirements (purchase_order_id)
  WHERE purchase_order_id IS NOT NULL;

-- Backfill profile links where matching profile rows already exist
UPDATE public.new_manufacturer_requirements r
SET manufacturer_profile_id = mp.id
FROM public.manufacturer_profiles mp
WHERE r.manufacturer_profile_id IS NULL AND mp.id = r.manufacturer_user_id;

UPDATE public.new_manufacturer_requirements r
SET supplier_profile_id = sp.id
FROM public.supplier_profiles sp
WHERE r.supplier_profile_id IS NULL AND sp.id = r.supplier_user_id;

-- Prevent recipient or owner hijacking on private requirements
CREATE OR REPLACE FUNCTION public.new_guard_private_requirement_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_client BOOLEAN;
BEGIN
  v_is_client :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF TG_OP = 'INSERT' THEN
    IF NEW.manufacturer_user_id = NEW.supplier_user_id THEN
      RAISE EXCEPTION 'Manufacturer cannot submit a requirement to their own account'
        USING ERRCODE = '22023';
    END IF;
    RETURN NEW;
  END IF;

  IF v_is_client THEN
    IF NEW.manufacturer_user_id IS DISTINCT FROM OLD.manufacturer_user_id
       OR NEW.supplier_user_id IS DISTINCT FROM OLD.supplier_user_id
       OR NEW.ingredient_listing_id IS DISTINCT FROM OLD.ingredient_listing_id THEN
      RAISE EXCEPTION 'Participant and ingredient binding on a private requirement is immutable'
        USING ERRCODE = '42501';
    END IF;

    -- Manufacturer can only cancel their own pending/confirmed request or link a PO
    IF v_uid = OLD.manufacturer_user_id AND v_uid <> OLD.supplier_user_id THEN
      IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('cancelled') THEN
        RAISE EXCEPTION 'Manufacturer cannot set requirement status to %', NEW.status
          USING ERRCODE = '42501';
      END IF;
    END IF;

    -- Selected Supplier can only respond with permitted statuses
    IF v_uid = OLD.supplier_user_id AND v_uid <> OLD.manufacturer_user_id THEN
      IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('confirmed', 'rejected', 'fulfilled') THEN
        RAISE EXCEPTION 'Supplier cannot set requirement status to %', NEW.status
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_guard_private_requirement ON public.new_manufacturer_requirements;
CREATE TRIGGER trg_new_guard_private_requirement
  BEFORE INSERT OR UPDATE ON public.new_manufacturer_requirements
  FOR EACH ROW
  EXECUTE FUNCTION public.new_guard_private_requirement_mutation();

-- Strict private RLS on new_manufacturer_requirements
ALTER TABLE IF EXISTS public.new_manufacturer_requirements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Participants read own manufacturer requirements" ON public.new_manufacturer_requirements;
DROP POLICY IF EXISTS "Participants view own requirements" ON public.new_manufacturer_requirements;
DROP POLICY IF EXISTS "Manufacturers create own requirements" ON public.new_manufacturer_requirements;
DROP POLICY IF EXISTS "Participants update own requirements" ON public.new_manufacturer_requirements;

CREATE POLICY "Participants view own requirements"
  ON public.new_manufacturer_requirements FOR SELECT
  TO authenticated
  USING (
    auth.uid() = manufacturer_user_id
    OR auth.uid() = supplier_user_id
  );

CREATE POLICY "Manufacturers create own requirements"
  ON public.new_manufacturer_requirements FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = manufacturer_user_id
    AND auth.uid() <> supplier_user_id
    AND public.new_is_manufacturer_user()
  );

CREATE POLICY "Participants update own requirements"
  ON public.new_manufacturer_requirements FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = manufacturer_user_id
    OR auth.uid() = supplier_user_id
  )
  WITH CHECK (
    auth.uid() = manufacturer_user_id
    OR auth.uid() = supplier_user_id
  );

-- ============================================================================
-- 2. PURCHASE ORDERS: VALID REFERENTIAL INTEGRITY, DEDUPLICATION & SUPPLIER ACCESS
-- ============================================================================
-- Replace rigid legacy FK on request_id/fpo_id ONLY with proper polymorphic/dual FKs:
--   * manufacturer_id       -> auth.users(id)
--   * manufacturer_profile_id -> public.manufacturer_profiles(id)
--   * supplier_user_id      -> auth.users(id)
--   * supplier_profile_id   -> public.supplier_profiles(id)
--   * source_requirement_id -> public.new_manufacturer_requirements(id)
--   * source_procurement_request_id -> public.procurement_requests(id)
-- This guarantees valid referential integrity for BOTH Supplier Hub requirements
-- and legacy procurement_requests without silently dropping integrity.

ALTER TABLE IF EXISTS public.purchase_orders
  DROP CONSTRAINT IF EXISTS purchase_orders_request_id_fkey,
  DROP CONSTRAINT IF EXISTS purchase_orders_fpo_id_fkey;

ALTER TABLE IF EXISTS public.purchase_orders
  ADD COLUMN IF NOT EXISTS source_type TEXT NOT NULL DEFAULT 'hub_requirement'
    CHECK (source_type IN ('hub_requirement', 'procurement_request', 'direct')),
  ADD COLUMN IF NOT EXISTS source_requirement_id UUID REFERENCES public.new_manufacturer_requirements(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_procurement_request_id TEXT REFERENCES public.procurement_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manufacturer_profile_id UUID REFERENCES public.manufacturer_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supplier_user_id UUID REFERENCES auth.users(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS supplier_profile_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manufacturer_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ingredient_name TEXT,
  ADD COLUMN IF NOT EXISTS raw_material TEXT,
  ADD COLUMN IF NOT EXISTS quantity_ordered NUMERIC(12, 3),
  ADD COLUMN IF NOT EXISTS quantity NUMERIC(12, 3),
  ADD COLUMN IF NOT EXISTS quantity_received NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quantity_accepted NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS accepted_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quantity_rejected NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejected_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS agreed_price_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lot_id TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS delivery_by TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS delivery_address TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  ADD COLUMN IF NOT EXISTS material_receiving_status TEXT NOT NULL DEFAULT 'Awaiting Inspection',
  ADD COLUMN IF NOT EXISTS storage_location TEXT NOT NULL DEFAULT 'Main Raw Material Store',
  ADD COLUMN IF NOT EXISTS accepted_quantity_ordered NUMERIC(12, 3),
  ADD COLUMN IF NOT EXISTS dispatch_vehicle_ref TEXT,
  ADD COLUMN IF NOT EXISTS dispatch_notes TEXT,
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expected_delivery_date DATE;

-- Backfill dual-variant columns on existing purchase_orders rows
UPDATE public.purchase_orders
SET ingredient_name = COALESCE(ingredient_name, raw_material, 'Raw Material'),
    raw_material = COALESCE(raw_material, ingredient_name, 'Raw Material'),
    quantity_ordered = COALESCE(quantity_ordered, quantity, 0),
    quantity = COALESCE(quantity, quantity_ordered, 0),
    quantity_received = GREATEST(COALESCE(quantity_received, 0), COALESCE(received_quantity, 0)),
    received_quantity = GREATEST(COALESCE(quantity_received, 0), COALESCE(received_quantity, 0)),
    quantity_accepted = GREATEST(COALESCE(quantity_accepted, 0), COALESCE(accepted_quantity, 0)),
    accepted_quantity = GREATEST(COALESCE(quantity_accepted, 0), COALESCE(accepted_quantity, 0)),
    quantity_rejected = GREATEST(COALESCE(quantity_rejected, 0), COALESCE(rejected_quantity, 0)),
    rejected_quantity = GREATEST(COALESCE(quantity_rejected, 0), COALESCE(rejected_quantity, 0)),
    agreed_price_per_unit = GREATEST(COALESCE(agreed_price_per_unit, 0), COALESCE(price_per_unit, 0)),
    price_per_unit = GREATEST(COALESCE(agreed_price_per_unit, 0), COALESCE(price_per_unit, 0));

-- Expand allowed status & price constraints on purchase_orders safely
ALTER TABLE IF EXISTS public.purchase_orders
  DROP CONSTRAINT IF EXISTS purchase_orders_status_check,
  DROP CONSTRAINT IF EXISTS purchase_orders_price_per_unit_check;

ALTER TABLE IF EXISTS public.purchase_orders
  ADD CONSTRAINT purchase_orders_price_per_unit_check CHECK (price_per_unit >= 0),
  ADD CONSTRAINT purchase_orders_status_check CHECK (
    status IN (
      'NEW',
      'ACCEPTED',
      'CONFIRMED',
      'PREPARING',
      'IN_TRANSIT',
      'DISPATCHED',
      'DELIVERED',
      'PARTIALLY_RECEIVED',
      'RECEIVED',
      'COMPLETED',
      'REJECTED',
      'CANCELLED'
    )
  );

-- Backfill supplier_user_id & profile IDs on existing rows cleanly (safe whether fpo_id is UUID or TEXT)
UPDATE public.purchase_orders po
SET supplier_user_id = u.id
FROM auth.users u
WHERE po.supplier_user_id IS NULL
  AND po.fpo_id IS NOT NULL
  AND u.id::text = po.fpo_id::text;

UPDATE public.purchase_orders po
SET supplier_profile_id = sp.id
FROM public.supplier_profiles sp
WHERE po.supplier_profile_id IS NULL
  AND sp.id::text = COALESCE(po.supplier_user_id::text, po.fpo_id::text);

UPDATE public.purchase_orders po
SET manufacturer_profile_id = mp.id
FROM public.manufacturer_profiles mp
WHERE po.manufacturer_profile_id IS NULL AND mp.id = po.manufacturer_id;

UPDATE public.purchase_orders po
SET source_requirement_id = r.id,
    source_type = 'hub_requirement'
FROM public.new_manufacturer_requirements r
WHERE po.source_requirement_id IS NULL
  AND po.request_id IS NOT NULL
  AND po.request_id::text = r.id::text;

UPDATE public.purchase_orders po
SET accepted_quantity_ordered = COALESCE(po.quantity_ordered, po.quantity)
WHERE po.accepted_quantity_ordered IS NULL;

-- Prevent duplicate POs for the same request
CREATE UNIQUE INDEX IF NOT EXISTS uq_purchase_orders_source_requirement
  ON public.purchase_orders (source_requirement_id)
  WHERE source_requirement_id IS NOT NULL AND status NOT IN ('CANCELLED', 'REJECTED');

CREATE UNIQUE INDEX IF NOT EXISTS uq_purchase_orders_request_id_active
  ON public.purchase_orders (request_id)
  WHERE request_id IS NOT NULL AND length(trim(request_id::text)) > 0 AND status NOT IN ('CANCELLED', 'REJECTED');

CREATE INDEX IF NOT EXISTS idx_purchase_orders_manufacturer_status
  ON public.purchase_orders (manufacturer_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier_status
  ON public.purchase_orders (supplier_user_id, status, created_at DESC);

-- Prevent party hijacking on purchase_orders
CREATE OR REPLACE FUNCTION public.new_guard_purchase_order_parties()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_is_client BOOLEAN;
BEGIN
  v_is_client :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF v_is_client AND TG_OP = 'UPDATE' THEN
    IF NEW.manufacturer_id IS DISTINCT FROM OLD.manufacturer_id
       OR NEW.supplier_user_id IS DISTINCT FROM OLD.supplier_user_id
       OR NEW.fpo_id IS DISTINCT FROM OLD.fpo_id THEN
      RAISE EXCEPTION 'Purchase order manufacturer and supplier bindings cannot be reassigned'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_guard_po_parties ON public.purchase_orders;
CREATE TRIGGER trg_new_guard_po_parties
  BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.new_guard_purchase_order_parties();

-- Strict participant-scoped RLS on purchase_orders (Manufacturer A + Selected Supplier A ONLY)
ALTER TABLE IF EXISTS public.purchase_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Parties read and update own purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Manufacturer manage own purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Participants view own purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Manufacturer insert own purchase orders" ON public.purchase_orders;
DROP POLICY IF EXISTS "Participants update own purchase orders" ON public.purchase_orders;

CREATE POLICY "Participants view own purchase orders"
  ON public.purchase_orders FOR SELECT
  TO authenticated
  USING (
    auth.uid() = manufacturer_id
    OR auth.uid() = supplier_user_id
    OR (fpo_id IS NOT NULL AND auth.uid()::text = fpo_id::text)
  );

CREATE POLICY "Manufacturer insert own purchase orders"
  ON public.purchase_orders FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = manufacturer_id
    AND auth.uid()::text <> COALESCE(supplier_user_id::text, fpo_id::text, '')
  );

CREATE POLICY "Participants update own purchase orders"
  ON public.purchase_orders FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = manufacturer_id
    OR auth.uid() = supplier_user_id
    OR (fpo_id IS NOT NULL AND auth.uid()::text = fpo_id::text)
  )
  WITH CHECK (
    auth.uid() = manufacturer_id
    OR auth.uid() = supplier_user_id
    OR (fpo_id IS NOT NULL AND auth.uid()::text = fpo_id::text)
  );

-- ============================================================================
-- 3. MATERIAL RECEIPTS, INVENTORY LOTS & RAW MATERIAL LEDGER (IDEMPOTENT + ISOLATED)
-- ============================================================================
-- Note: Legacy migrations defined new_material_receipts.supplier_id as TEXT.
-- We add supplier_user_id UUID alongside it and use cast-safe RLS comparisons.
ALTER TABLE IF EXISTS public.new_material_receipts
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS inspector_name TEXT DEFAULT 'Quality Inspector',
  ADD COLUMN IF NOT EXISTS inspection_status TEXT DEFAULT 'ACCEPTED',
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS inspection_notes TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS remaining_pending_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS source_request_id TEXT,
  ADD COLUMN IF NOT EXISTS supplier_id TEXT,
  ADD COLUMN IF NOT EXISTS supplier_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ DEFAULT now();

UPDATE public.new_material_receipts r
SET supplier_user_id = u.id
FROM auth.users u
WHERE r.supplier_user_id IS NULL
  AND r.supplier_id IS NOT NULL
  AND u.id::text = r.supplier_id::text;

CREATE UNIQUE INDEX IF NOT EXISTS uq_new_material_receipts_idempotency
  ON public.new_material_receipts (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_new_material_receipts_po
  ON public.new_material_receipts (purchase_order_id, created_at DESC);

ALTER TABLE IF EXISTS public.new_material_receipts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Manufacturer manage own material receipts" ON public.new_material_receipts;
DROP POLICY IF EXISTS "Participants view own material receipts" ON public.new_material_receipts;
DROP POLICY IF EXISTS "Supplier view own PO material receipts" ON public.new_material_receipts;

CREATE POLICY "Manufacturer manage own material receipts"
  ON public.new_material_receipts FOR ALL
  TO authenticated
  USING (auth.uid() = manufacturer_id)
  WITH CHECK (auth.uid() = manufacturer_id);

CREATE POLICY "Supplier view own PO material receipts"
  ON public.new_material_receipts FOR SELECT
  TO authenticated
  USING (
    auth.uid() = supplier_user_id
    OR (supplier_id IS NOT NULL AND auth.uid()::text = supplier_id::text)
  );

-- Extend manufacturer_inventory_lots with full PO, Supplier, and Receipt traceability
ALTER TABLE IF EXISTS public.manufacturer_inventory_lots
  ADD COLUMN IF NOT EXISTS purchase_order_id TEXT REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supplier_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS material_receipt_id TEXT REFERENCES public.new_material_receipts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_request_id TEXT;

CREATE INDEX IF NOT EXISTS idx_mfg_inv_lots_owner_material
  ON public.manufacturer_inventory_lots (owner_id, material_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mfg_inv_lots_po
  ON public.manufacturer_inventory_lots (purchase_order_id)
  WHERE purchase_order_id IS NOT NULL;

-- Extend new_raw_material_ledger with idempotency + PO/Supplier/Receipt traceability
ALTER TABLE IF EXISTS public.new_raw_material_ledger
  ADD COLUMN IF NOT EXISTS purchase_order_id TEXT REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supplier_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS material_receipt_id TEXT REFERENCES public.new_material_receipts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

ALTER TABLE IF EXISTS public.new_raw_material_ledger
  DROP CONSTRAINT IF EXISTS new_raw_material_ledger_transaction_type_check;

ALTER TABLE IF EXISTS public.new_raw_material_ledger
  ADD CONSTRAINT new_raw_material_ledger_transaction_type_check CHECK (
    transaction_type IN (
      'Purchase Receipt',
      'Receipt',
      'Production Reservation',
      'Production Consumption',
      'Production Return',
      'Supplier Return',
      'Stock Adjustment',
      'Damaged Stock',
      'Expired Stock'
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_new_raw_ledger_idempotency
  ON public.new_raw_material_ledger (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_new_raw_ledger_mfg_created
  ON public.new_raw_material_ledger (manufacturer_id, created_at DESC);

-- ============================================================================
-- 4. FIX MULTI-TENANT RLS LEAKS ON DOWNSTREAM STAGES (3-8)
-- Replaces overly permissive USING (true) policies with strict owner isolation.
-- ============================================================================

-- 4a. manufacturer_inventory_lots (Owner-isolated)
ALTER TABLE IF EXISTS public.manufacturer_inventory_lots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "B2B read inventory_lots" ON public.manufacturer_inventory_lots;
DROP POLICY IF EXISTS "Org manage inventory_lots" ON public.manufacturer_inventory_lots;
DROP POLICY IF EXISTS "Manufacturer manage own inventory lots" ON public.manufacturer_inventory_lots;
CREATE POLICY "Manufacturer manage own inventory lots"
  ON public.manufacturer_inventory_lots FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- 4b. new_raw_material_ledger (Owner-isolated)
ALTER TABLE IF EXISTS public.new_raw_material_ledger ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Manufacturer manage own raw ledger" ON public.new_raw_material_ledger;
DROP POLICY IF EXISTS "Manufacturer manage own material ledger" ON public.new_raw_material_ledger;
CREATE POLICY "Manufacturer manage own raw ledger"
  ON public.new_raw_material_ledger FOR ALL
  TO authenticated
  USING (auth.uid() = manufacturer_id)
  WITH CHECK (auth.uid() = manufacturer_id);

-- 4c. production_batches (Owner-isolated via owner_id or manufacturer_id)
ALTER TABLE IF EXISTS public.production_batches
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS manufacturer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE IF EXISTS public.production_batches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "B2B manage production_batches" ON public.production_batches;
DROP POLICY IF EXISTS "Manufacturer manage own production batches" ON public.production_batches;
CREATE POLICY "Manufacturer manage own production batches"
  ON public.production_batches FOR ALL
  TO authenticated
  USING (auth.uid() = COALESCE(owner_id, manufacturer_id))
  WITH CHECK (auth.uid() = COALESCE(owner_id, manufacturer_id));

-- 4d. new_preservation_records (Owner-isolated)
ALTER TABLE IF EXISTS public.new_preservation_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Manufacturer manage own preservation records" ON public.new_preservation_records;
CREATE POLICY "Manufacturer manage own preservation records"
  ON public.new_preservation_records FOR ALL
  TO authenticated
  USING (auth.uid() = manufacturer_id)
  WITH CHECK (auth.uid() = manufacturer_id);

-- 4e. finished_inventory_lots (Manufacturer manages own; Customers can read Published lots)
ALTER TABLE IF EXISTS public.finished_inventory_lots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Org manage finished_inventory_lots" ON public.finished_inventory_lots;
DROP POLICY IF EXISTS "Manufacturer manage own finished lots" ON public.finished_inventory_lots;
DROP POLICY IF EXISTS "Public view published finished lots" ON public.finished_inventory_lots;

CREATE POLICY "Manufacturer manage own finished lots"
  ON public.finished_inventory_lots FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Public view published finished lots"
  ON public.finished_inventory_lots FOR SELECT
  TO authenticated
  USING (published_to_shop = true AND status = 'Published');

-- ============================================================================
-- 5. ATOMIC TRANSACTIONAL POSTGRESQL RPCS
-- ============================================================================

-- 5a. Idempotent Purchase Order creation from an accepted Supplier Hub requirement
CREATE OR REPLACE FUNCTION public.new_create_or_get_po_from_requirement(
  p_requirement_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req RECORD;
  v_existing RECORD;
  v_listing RECORD;
  v_po_id TEXT;
  v_sup_name TEXT;
  v_mfg_name TEXT;
  v_sup_profile_id UUID;
  v_mfg_profile_id UUID;
  v_unit_price NUMERIC(12, 2);
  v_qty NUMERIC(12, 3);
  v_total NUMERIC(12, 2);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req
  FROM public.new_manufacturer_requirements
  WHERE id = p_requirement_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ingredient requirement not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid <> v_req.manufacturer_user_id AND v_uid <> v_req.supplier_user_id THEN
    RAISE EXCEPTION 'Forbidden: you are not a participant of this requirement' USING ERRCODE = '42501';
  END IF;

  IF v_req.status NOT IN ('confirmed', 'fulfilled') THEN
    RAISE EXCEPTION 'Purchase order can only be created after the selected supplier accepts the requirement'
      USING ERRCODE = '22023';
  END IF;

  -- Idempotency: return existing active PO if already created for this requirement
  SELECT * INTO v_existing
  FROM public.purchase_orders
  WHERE (source_requirement_id = p_requirement_id OR request_id::text = p_requirement_id::text)
    AND status NOT IN ('CANCELLED', 'REJECTED')
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', true,
      'already_existed', true,
      'purchase_order', to_jsonb(v_existing)
    );
  END IF;

  SELECT * INTO v_listing
  FROM public.new_supplier_ingredients
  WHERE id = v_req.ingredient_listing_id;

  SELECT id, COALESCE(NULLIF(trim(org_name), ''), NULLIF(trim(contact_person), ''))
  INTO v_sup_profile_id, v_sup_name
  FROM public.supplier_profiles
  WHERE id = v_req.supplier_user_id
  LIMIT 1;

  SELECT id, COALESCE(NULLIF(trim(company_name), ''), NULLIF(trim(full_name), ''))
  INTO v_mfg_profile_id, v_mfg_name
  FROM public.manufacturer_profiles
  WHERE id = v_req.manufacturer_user_id
  LIMIT 1;

  v_sup_name := COALESCE(NULLIF(v_sup_name, ''), NULLIF(v_listing.supplier_business_name, ''), 'Verified Supplier');
  v_mfg_name := COALESCE(NULLIF(v_mfg_name, ''), NULLIF(v_req.manufacturer_business_name, ''), 'Manufacturer Partner');
  v_unit_price := COALESCE(v_listing.price_per_kg, 0);
  v_qty := COALESCE(v_req.accepted_quantity_kg, v_req.required_quantity_kg);
  v_total := ROUND(v_qty * v_unit_price, 2);
  v_po_id := 'PO-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.purchase_orders (
    id,
    manufacturer_id,
    manufacturer_profile_id,
    manufacturer_name,
    fpo_id,
    supplier_user_id,
    supplier_profile_id,
    fpo_name,
    request_id,
    source_type,
    source_requirement_id,
    ingredient_name,
    raw_material,
    quality_grade,
    lot_id,
    quantity_ordered,
    quantity,
    accepted_quantity_ordered,
    quantity_received,
    received_quantity,
    quantity_accepted,
    accepted_quantity,
    quantity_rejected,
    rejected_quantity,
    unit,
    agreed_price_per_unit,
    price_per_unit,
    total_value,
    delivery_by,
    delivery_address,
    payment_terms,
    material_receiving_status,
    storage_location,
    status,
    expected_delivery_date
  ) VALUES (
    v_po_id,
    v_req.manufacturer_user_id,
    v_mfg_profile_id,
    v_mfg_name,
    v_req.supplier_user_id,
    v_req.supplier_user_id,
    v_sup_profile_id,
    v_sup_name,
    p_requirement_id::text,
    'hub_requirement',
    p_requirement_id,
    v_req.ingredient_name,
    v_req.ingredient_name,
    COALESCE(NULLIF(v_req.required_quality_grade, ''), 'Grade A'),
    'LOT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
    v_qty,
    v_qty,
    v_qty,
    0,
    0,
    0,
    0,
    0,
    0,
    'kg',
    v_unit_price,
    v_unit_price,
    v_total,
    COALESCE(v_req.proposed_delivery_date, v_req.desired_delivery_date)::text,
    COALESCE(NULLIF(v_req.manufacturer_delivery_location, ''), 'Plant Warehouse'),
    'Net 30',
    'Awaiting Inspection',
    'Main Raw Material Store',
    'CONFIRMED',
    COALESCE(v_req.proposed_delivery_date, v_req.desired_delivery_date)
  )
  RETURNING * INTO v_existing;

  UPDATE public.new_manufacturer_requirements
  SET purchase_order_id = v_po_id,
      updated_at = now()
  WHERE id = p_requirement_id;

  RETURN jsonb_build_object(
    'ok', true,
    'already_existed', false,
    'purchase_order', to_jsonb(v_existing)
  );
END;
$$;

-- 5b. Atomic Material Receiving, Inspection, PO Progress & Raw Material Inventory Update
CREATE OR REPLACE FUNCTION public.new_record_material_receipt_atomic(
  p_purchase_order_id TEXT,
  p_received_quantity NUMERIC,
  p_accepted_quantity NUMERIC,
  p_rejected_quantity NUMERIC,
  p_rejection_reason TEXT DEFAULT NULL,
  p_inspection_notes TEXT DEFAULT '',
  p_idempotency_key TEXT DEFAULT NULL,
  p_inspector_name TEXT DEFAULT 'Quality Inspector'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_po RECORD;
  v_existing_receipt RECORD;
  v_supplier_uid UUID;
  v_ingredient_name TEXT;
  v_unit_price NUMERIC(12, 2);
  v_ordered_qty NUMERIC(12, 3);
  v_prev_received NUMERIC(12, 3);
  v_prev_accepted NUMERIC(12, 3);
  v_prev_rejected NUMERIC(12, 3);
  v_remaining_before NUMERIC(12, 3);
  v_new_total_received NUMERIC(12, 3);
  v_new_total_accepted NUMERIC(12, 3);
  v_new_total_rejected NUMERIC(12, 3);
  v_remaining_after NUMERIC(12, 3);
  v_next_po_status TEXT;
  v_inspection_status TEXT;
  v_legacy_quality_status TEXT;
  v_receipt_id TEXT;
  v_lot_id TEXT;
  v_lot_code TEXT;
  v_ledger_id TEXT;
  v_prev_balance NUMERIC(12, 3) := 0;
  v_new_balance NUMERIC(12, 3) := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  -- Idempotency check: prevent duplicate receipts & double stock updates on retry
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing_receipt
    FROM public.new_material_receipts
    WHERE idempotency_key = trim(p_idempotency_key)
    LIMIT 1;

    IF FOUND THEN
      IF v_existing_receipt.manufacturer_id <> v_uid THEN
        RAISE EXCEPTION 'Forbidden idempotency key' USING ERRCODE = '42501';
      END IF;
      SELECT * INTO v_po FROM public.purchase_orders WHERE id = v_existing_receipt.purchase_order_id;
      RETURN jsonb_build_object(
        'ok', true,
        'idempotent_replay', true,
        'receipt', to_jsonb(v_existing_receipt),
        'purchase_order', to_jsonb(v_po)
      );
    END IF;
  END IF;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_purchase_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_po.manufacturer_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden: purchase order belongs to another manufacturer' USING ERRCODE = '42501';
  END IF;

  IF v_po.status IN ('REJECTED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Cannot receive material for a rejected or cancelled order' USING ERRCODE = '22023';
  END IF;

  IF v_po.status IN ('RECEIVED', 'COMPLETED') THEN
    RAISE EXCEPTION 'Purchase order has already been fully received' USING ERRCODE = '22023';
  END IF;

  IF v_po.status NOT IN ('DELIVERED', 'PARTIALLY_RECEIVED') THEN
    RAISE EXCEPTION 'Material must be marked DELIVERED before recording physical inspection (current status: %)', v_po.status
      USING ERRCODE = '22023';
  END IF;

  IF p_received_quantity IS NULL OR p_received_quantity <= 0 THEN
    RAISE EXCEPTION 'Physically delivered quantity must be greater than 0' USING ERRCODE = '22023';
  END IF;

  IF p_accepted_quantity IS NULL OR p_accepted_quantity < 0
     OR p_rejected_quantity IS NULL OR p_rejected_quantity < 0 THEN
    RAISE EXCEPTION 'Accepted and rejected quantities cannot be negative' USING ERRCODE = '22023';
  END IF;

  IF (p_accepted_quantity + p_rejected_quantity) > (p_received_quantity + 0.001) THEN
    RAISE EXCEPTION 'Accepted + rejected quantity cannot exceed physically delivered quantity' USING ERRCODE = '22023';
  END IF;

  v_ingredient_name := COALESCE(NULLIF(v_po.ingredient_name, ''), NULLIF(v_po.raw_material, ''), 'Raw Material');
  v_unit_price := GREATEST(COALESCE(v_po.agreed_price_per_unit, 0), COALESCE(v_po.price_per_unit, 0));
  v_ordered_qty := COALESCE(v_po.accepted_quantity_ordered, v_po.quantity_ordered, v_po.quantity, 0);
  v_prev_received := GREATEST(COALESCE(v_po.quantity_received, 0), COALESCE(v_po.received_quantity, 0));
  v_prev_accepted := GREATEST(COALESCE(v_po.quantity_accepted, 0), COALESCE(v_po.accepted_quantity, 0));
  v_prev_rejected := GREATEST(COALESCE(v_po.quantity_rejected, 0), COALESCE(v_po.rejected_quantity, 0));

  v_supplier_uid := v_po.supplier_user_id;
  IF v_supplier_uid IS NULL AND v_po.fpo_id IS NOT NULL
     AND v_po.fpo_id::text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_supplier_uid := v_po.fpo_id::text::uuid;
  END IF;

  v_remaining_before := GREATEST(0, v_ordered_qty - v_prev_received);
  IF p_received_quantity > (v_remaining_before + 0.001) THEN
    RAISE EXCEPTION 'Delivered quantity (%) exceeds remaining pending quantity (%)', p_received_quantity, v_remaining_before
      USING ERRCODE = '22023';
  END IF;

  v_new_total_received := v_prev_received + p_received_quantity;
  v_new_total_accepted := v_prev_accepted + p_accepted_quantity;
  v_new_total_rejected := v_prev_rejected + p_rejected_quantity;
  v_remaining_after := GREATEST(0, v_ordered_qty - v_new_total_received);

  IF v_remaining_after <= 0.001 THEN
    v_next_po_status := 'RECEIVED';
  ELSE
    v_next_po_status := 'PARTIALLY_RECEIVED';
  END IF;

  IF p_accepted_quantity > 0 AND p_rejected_quantity = 0 THEN
    v_inspection_status := 'ACCEPTED';
    v_legacy_quality_status := 'Accepted';
  ELSIF p_accepted_quantity = 0 AND p_rejected_quantity > 0 THEN
    v_inspection_status := 'REJECTED';
    v_legacy_quality_status := 'Rejected';
  ELSE
    v_inspection_status := 'PARTIAL_ACCEPT';
    v_legacy_quality_status := 'Partially Accepted';
  END IF;

  v_receipt_id := 'RCP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.new_material_receipts (
    id,
    purchase_order_id,
    manufacturer_id,
    supplier_id,
    supplier_user_id,
    supplier_name,
    source_request_id,
    ingredient_name,
    received_quantity,
    accepted_quantity,
    rejected_quantity,
    remaining_pending_quantity,
    unit,
    purchase_price,
    receipt_date,
    quality_inspection_status,
    storage_location,
    received_by,
    inspector_name,
    inspection_status,
    rejection_reason,
    inspection_notes,
    idempotency_key,
    received_at
  ) VALUES (
    v_receipt_id,
    v_po.id,
    v_uid,
    COALESCE(v_supplier_uid::text, v_po.fpo_id::text),
    v_supplier_uid,
    COALESCE(NULLIF(v_po.fpo_name, ''), 'Verified Supplier'),
    v_po.request_id::text,
    v_ingredient_name,
    p_received_quantity,
    p_accepted_quantity,
    p_rejected_quantity,
    v_remaining_after,
    COALESCE(v_po.unit, 'kg'),
    v_unit_price,
    CURRENT_DATE,
    v_legacy_quality_status,
    COALESCE(NULLIF(v_po.storage_location, ''), 'Main Raw Material Store'),
    COALESCE(NULLIF(trim(p_inspector_name), ''), 'Quality Inspector'),
    COALESCE(NULLIF(trim(p_inspector_name), ''), 'Quality Inspector'),
    v_inspection_status,
    NULLIF(trim(COALESCE(p_rejection_reason, '')), ''),
    trim(COALESCE(p_inspection_notes, '')),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), ''),
    now()
  )
  RETURNING * INTO v_existing_receipt;

  UPDATE public.purchase_orders
  SET quantity_received = v_new_total_received,
      received_quantity = v_new_total_received,
      quantity_accepted = v_new_total_accepted,
      accepted_quantity = v_new_total_accepted,
      quantity_rejected = v_new_total_rejected,
      rejected_quantity = v_new_total_rejected,
      material_receiving_status = v_legacy_quality_status,
      status = v_next_po_status,
      updated_at = now()
  WHERE id = v_po.id
  RETURNING * INTO v_po;

  -- ONLY accepted usable quantity enters raw material inventory & ledger
  IF p_accepted_quantity > 0 THEN
    SELECT COALESCE(SUM(available_qty), 0)
    INTO v_prev_balance
    FROM public.manufacturer_inventory_lots
    WHERE owner_id = v_uid
      AND lower(material_name) = lower(v_ingredient_name);

    v_new_balance := v_prev_balance + p_accepted_quantity;
    v_lot_id := 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    v_lot_code := 'LOT-' || upper(substr(regexp_replace(v_ingredient_name, '[^A-Za-z0-9]', '', 'g'), 1, 4))
                  || '-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));

    INSERT INTO public.manufacturer_inventory_lots (
      id,
      owner_id,
      material_name,
      supplier_name,
      supplier_id,
      purchase_order_id,
      material_receipt_id,
      source_request_id,
      lot_id,
      available_qty,
      reserved_qty,
      unit,
      received_date,
      inspection_date,
      acceptance_date,
      quality_status,
      storage_location
    ) VALUES (
      v_lot_id,
      v_uid,
      v_ingredient_name,
      COALESCE(NULLIF(v_po.fpo_name, ''), 'Verified Supplier'),
      v_supplier_uid,
      v_po.id,
      v_receipt_id,
      v_po.request_id::text,
      v_lot_code,
      p_accepted_quantity,
      0,
      CASE
        WHEN COALESCE(v_po.unit, 'kg') IN ('kg', 'g', 'L', 'ml') THEN v_po.unit
        WHEN lower(COALESCE(v_po.unit, 'kg')) = 'l' THEN 'L'
        ELSE 'kg'
      END,
      CURRENT_DATE,
      CURRENT_DATE,
      CURRENT_DATE,
      'Accepted',
      COALESCE(NULLIF(v_po.storage_location, ''), 'Main Raw Material Store')
    );

    v_ledger_id := 'LEDG-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

    INSERT INTO public.new_raw_material_ledger (
      id,
      manufacturer_id,
      supplier_id,
      purchase_order_id,
      material_receipt_id,
      ingredient_name,
      transaction_type,
      quantity,
      unit,
      reference_id,
      previous_balance,
      new_balance,
      user_id,
      idempotency_key
    ) VALUES (
      v_ledger_id,
      v_uid,
      v_supplier_uid,
      v_po.id,
      v_receipt_id,
      v_ingredient_name,
      'Purchase Receipt',
      p_accepted_quantity,
      COALESCE(v_po.unit, 'kg'),
      v_receipt_id,
      v_prev_balance,
      v_new_balance,
      v_uid,
      CASE
        WHEN p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0
        THEN 'LEDG:' || trim(p_idempotency_key)
        ELSE NULL
      END
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'receipt', to_jsonb(v_existing_receipt),
    'purchase_order', to_jsonb(v_po),
    'lot_id', v_lot_id,
    'lot_code', v_lot_code,
    'added_inventory_qty', p_accepted_quantity,
    'remaining_pending_qty', v_remaining_after
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.new_is_manufacturer_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.new_is_supplier_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.new_create_or_get_po_from_requirement(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.new_record_material_receipt_atomic(
  TEXT, NUMERIC, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, TEXT
) TO authenticated;
