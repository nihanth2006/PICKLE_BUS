-- ============================================================================
-- PICKLEPRO – RULE-BASED FPO RANKING & PROCUREMENT MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Preserves all existing tables, RLS policies, and seeded catalog/B2B data.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Extend supplier_profiles with location, delivery coverage, and verification metadata
ALTER TABLE public.supplier_profiles
  ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS district TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS pin_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS serviceable_locations TEXT[] NOT NULL DEFAULT ARRAY['Andhra Pradesh', 'Telangana']::TEXT[],
  ADD COLUMN IF NOT EXISTS estimated_lead_days INTEGER NOT NULL DEFAULT 3 CHECK (estimated_lead_days >= 1),
  ADD COLUMN IF NOT EXISTS fssai_or_reg_no TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS docs_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';

-- 2. Extend B2B operational tables with explicit FPO & procurement request links
ALTER TABLE public.supplier_ingredients
  ADD COLUMN IF NOT EXISTS fpo_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS serviceable_locations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS estimated_delivery_days INTEGER CHECK (estimated_delivery_days IS NULL OR estimated_delivery_days >= 1);

ALTER TABLE public.quality_records
  ADD COLUMN IF NOT EXISTS fpo_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL;

ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS fpo_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL;

ALTER TABLE public.quotations
  ADD COLUMN IF NOT EXISTS request_id TEXT,
  ADD COLUMN IF NOT EXISTS fpo_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS ingredient_id TEXT,
  ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'quintal', 'L')),
  ADD COLUMN IF NOT EXISTS max_budget_per_unit INTEGER;

ALTER TABLE public.supplier_orders
  ADD COLUMN IF NOT EXISTS request_id TEXT,
  ADD COLUMN IF NOT EXISTS fpo_id UUID REFERENCES public.supplier_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fpo_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ingredient_id TEXT,
  ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'quintal', 'L')),
  ADD COLUMN IF NOT EXISTS split_group_id TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_orders_idempotency_key
  ON public.supplier_orders(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_orders_single_req_fpo_ing
  ON public.supplier_orders(request_id, fpo_id, ingredient_id)
  WHERE request_id IS NOT NULL AND fpo_id IS NOT NULL AND ingredient_id IS NOT NULL AND split_group_id IS NULL;

-- 3. Manufacturer Procurement Requests Table
CREATE TABLE IF NOT EXISTS public.procurement_requests (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  raw_material TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'L')),
  required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
  quality_grade TEXT NOT NULL DEFAULT 'Grade A',
  max_price_per_unit INTEGER NOT NULL CHECK (max_price_per_unit > 0),
  required_delivery_date TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_city_state TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'EVALUATED' CHECK (
    status IN ('DRAFT', 'EVALUATED', 'QUOTED', 'ORDERED', 'PARTIALLY_ORDERED')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_procurement_requests_mfg
  ON public.procurement_requests(manufacturer_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_touch_procurement_requests ON public.procurement_requests;
CREATE TRIGGER trg_touch_procurement_requests
  BEFORE UPDATE ON public.procurement_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 4. Persisted FPO Ranking Results Table
CREATE TABLE IF NOT EXISTS public.fpo_ranking_results (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES public.procurement_requests(id) ON DELETE CASCADE,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fpo_id TEXT NOT NULL,
  fpo_name TEXT NOT NULL,
  ingredient_id TEXT,
  eligibility_status TEXT NOT NULL CHECK (
    eligibility_status IN ('eligible', 'partially_eligible', 'ineligible')
  ),
  eligibility_checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligibility_summary TEXT NOT NULL DEFAULT '',
  rank_position INTEGER NOT NULL CHECK (rank_position >= 1),
  total_score NUMERIC(5, 2) NOT NULL CHECK (total_score >= 0 AND total_score <= 100),
  quality_score NUMERIC(5, 2) NOT NULL CHECK (quality_score >= 0 AND quality_score <= 100),
  delivery_score NUMERIC(5, 2) NOT NULL CHECK (delivery_score >= 0 AND delivery_score <= 100),
  price_score NUMERIC(5, 2) NOT NULL CHECK (price_score >= 0 AND price_score <= 100),
  availability_score NUMERIC(5, 2) NOT NULL CHECK (availability_score >= 0 AND availability_score <= 100),
  price_per_unit INTEGER NOT NULL DEFAULT 0 CHECK (price_per_unit >= 0),
  available_quantity INTEGER NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
  estimated_delivery_days INTEGER NOT NULL DEFAULT 3,
  docs_verified BOOLEAN NOT NULL DEFAULT false,
  explanation_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (request_id, fpo_id)
);

CREATE INDEX IF NOT EXISTS idx_fpo_ranking_results_req
  ON public.fpo_ranking_results(request_id, rank_position ASC);

-- 5. Enable RLS & Policies for Procurement Tables
ALTER TABLE public.procurement_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fpo_ranking_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Manufacturers manage own procurement requests" ON public.procurement_requests;
CREATE POLICY "Manufacturers manage own procurement requests"
  ON public.procurement_requests FOR ALL TO authenticated
  USING (
    (manufacturer_id = auth.uid() AND public.is_b2b_user())
    OR public.is_admin()
  )
  WITH CHECK (
    (manufacturer_id = auth.uid() AND public.is_b2b_user())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Manufacturers manage own FPO ranking results" ON public.fpo_ranking_results;
CREATE POLICY "Manufacturers manage own FPO ranking results"
  ON public.fpo_ranking_results FOR ALL TO authenticated
  USING (
    (manufacturer_id = auth.uid() AND public.is_b2b_user())
    OR public.is_admin()
  )
  WITH CHECK (
    (manufacturer_id = auth.uid() AND public.is_b2b_user())
    OR public.is_admin()
  );

-- 6. Safe RPC: Fetch Registered FPOs & Operational Metrics for Procurement (Never exposes bank/Aadhaar PII)
CREATE OR REPLACE FUNCTION public.get_registered_fpos_for_procurement()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_b2b_user() THEN
    RAISE EXCEPTION 'Authorized B2B manufacturer or admin access required'
      USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', sp.id::text,
        'org_name', sp.org_name,
        'supplier_type', sp.supplier_type,
        'contact_person', sp.contact_person,
        'email', sp.email,
        'mobile', sp.mobile,
        'city', sp.city,
        'district', sp.district,
        'state', sp.state,
        'pin_code', sp.pin_code,
        'serviceable_locations', COALESCE(to_jsonb(sp.serviceable_locations), '[]'::jsonb),
        'estimated_lead_days', sp.estimated_lead_days,
        'fssai_or_reg_no', sp.fssai_or_reg_no,
        'verification_status', sp.verification_status,
        'aadhaar_verified', sp.aadhaar_verified,
        'docs_verified', (sp.docs_verified OR sp.verification_status = 'Verified'),
        'description', sp.description,
        'inventory', COALESCE(
          (
            SELECT jsonb_agg(to_jsonb(si.*) ORDER BY si.created_at DESC)
            FROM public.supplier_ingredients si
            WHERE si.fpo_id = sp.id OR si.owner_id = sp.id
          ),
          '[]'::jsonb
        ),
        'quality_records', COALESCE(
          (
            SELECT jsonb_agg(to_jsonb(qr.*) ORDER BY qr.created_at DESC)
            FROM public.quality_records qr
            WHERE qr.fpo_id = sp.id OR qr.owner_id = sp.id
          ),
          '[]'::jsonb
        ),
        'shipments', COALESCE(
          (
            SELECT jsonb_agg(to_jsonb(sh.*) ORDER BY sh.created_at DESC)
            FROM public.shipments sh
            WHERE sh.fpo_id = sp.id OR sh.owner_id = sp.id
          ),
          '[]'::jsonb
        ),
        'quotations', COALESCE(
          (
            SELECT jsonb_agg(to_jsonb(qt.*) ORDER BY qt.created_at DESC)
            FROM public.quotations qt
            WHERE qt.fpo_id = sp.id OR qt.owner_id = sp.id
          ),
          '[]'::jsonb
        )
      )
      ORDER BY (sp.verification_status = 'Verified') DESC, sp.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.supplier_profiles sp
  WHERE length(trim(COALESCE(sp.org_name, ''))) > 0;

  RETURN v_result;
END;
$$;

-- 7. Safe Atomic RPC: Issue Single Purchase Order with Row-Level Stock Lock & Duplicate Prevention
CREATE OR REPLACE FUNCTION public.issue_fpo_purchase_order(
  p_request_id TEXT,
  p_fpo_id UUID,
  p_fpo_name TEXT,
  p_ingredient_id TEXT,
  p_quantity INTEGER,
  p_unit TEXT,
  p_price_per_unit INTEGER,
  p_delivery_charge INTEGER,
  p_delivery_by TEXT,
  p_delivery_address TEXT,
  p_payment_terms TEXT,
  p_idempotency_key TEXT DEFAULT NULL,
  p_split_group_id TEXT DEFAULT NULL
)
RETURNS public.supplier_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.supplier_orders;
  v_ing public.supplier_ingredients;
  v_mfg_name TEXT;
  v_po_id TEXT;
  v_new_avail INTEGER;
  v_new_status TEXT;
  v_total_value INTEGER;
  v_order public.supplier_orders;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_approved_manufacturer() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Approved manufacturer or admin session required to issue purchase orders'
      USING ERRCODE = '42501';
  END IF;

  IF COALESCE(p_quantity, 0) <= 0 THEN
    RAISE EXCEPTION 'Purchase order quantity must be greater than zero'
      USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_price_per_unit, 0) <= 0 THEN
    RAISE EXCEPTION 'Price per unit must be greater than zero'
      USING ERRCODE = '22023';
  END IF;

  IF length(trim(COALESCE(p_delivery_address, ''))) < 4 THEN
    RAISE EXCEPTION 'Valid manufacturing unit delivery address is required'
      USING ERRCODE = '22023';
  END IF;

  -- Idempotency check
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing
    FROM public.supplier_orders
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  -- Duplicate single PO guard for same request + FPO + ingredient
  IF p_request_id IS NOT NULL AND p_fpo_id IS NOT NULL AND p_ingredient_id IS NOT NULL AND p_split_group_id IS NULL THEN
    SELECT * INTO v_existing
    FROM public.supplier_orders
    WHERE request_id = p_request_id
      AND fpo_id = p_fpo_id
      AND ingredient_id = p_ingredient_id
      AND split_group_id IS NULL
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'A purchase order already exists for this procurement request and FPO lot'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- Lock ingredient row to prevent race-condition overselling
  SELECT * INTO v_ing
  FROM public.supplier_ingredients
  WHERE id = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected FPO ingredient lot (%) no longer exists', p_ingredient_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ing.available_kg < p_quantity THEN
    RAISE EXCEPTION 'Insufficient available stock (% % available, % % requested)',
      v_ing.available_kg, v_ing.unit, p_quantity, COALESCE(NULLIF(p_unit, ''), v_ing.unit)
      USING ERRCODE = '22023';
  END IF;

  v_new_avail := v_ing.available_kg - p_quantity;
  v_new_status := CASE
    WHEN v_new_avail <= 0 THEN 'Unavailable'
    WHEN v_new_avail < GREATEST(v_ing.min_order_kg * 2, 250) THEN 'Low stock'
    ELSE 'Available'
  END;

  UPDATE public.supplier_ingredients
  SET available_kg = v_new_avail,
      reserved_kg = reserved_kg + p_quantity,
      status = v_new_status,
      last_updated = to_char(now(), 'DD Mon YYYY')
  WHERE id = v_ing.id;

  SELECT COALESCE(NULLIF(trim(mp.company_name), ''), NULLIF(trim(cp.full_name), ''), 'Manufacturer')
  INTO v_mfg_name
  FROM public.customer_profiles cp
  LEFT JOIN public.manufacturer_profiles mp ON mp.id = cp.id
  WHERE cp.id = v_uid
  LIMIT 1;

  v_po_id := 'PO-' || to_char(now(), 'YYYY') || '-' || lpad(((floor(random() * 90000) + 10000)::integer)::text, 5, '0');
  v_total_value := (p_quantity * p_price_per_unit) + GREATEST(0, COALESCE(p_delivery_charge, 0));

  INSERT INTO public.supplier_orders (
    id,
    owner_id,
    fpo_id,
    fpo_name,
    request_id,
    ingredient_id,
    manufacturer_name,
    address,
    created_date,
    delivery_by,
    ingredient_name,
    grade,
    lot_id,
    quantity_kg,
    unit,
    price_per_kg,
    delivery_charge,
    total_value,
    payment_terms,
    status,
    image,
    split_group_id,
    idempotency_key
  )
  VALUES (
    v_po_id,
    COALESCE(p_fpo_id, v_ing.owner_id, v_uid),
    COALESCE(p_fpo_id, v_ing.fpo_id),
    COALESCE(NULLIF(trim(p_fpo_name), ''), 'Registered FPO'),
    NULLIF(trim(COALESCE(p_request_id, '')), ''),
    v_ing.id,
    COALESCE(v_mfg_name, 'Manufacturer'),
    trim(p_delivery_address),
    to_char(now(), 'DD Mon YYYY'),
    COALESCE(NULLIF(trim(p_delivery_by), ''), 'Within 5 days'),
    v_ing.name,
    v_ing.grade,
    v_ing.lot_id,
    p_quantity,
    COALESCE(NULLIF(trim(p_unit), ''), v_ing.unit),
    p_price_per_unit,
    GREATEST(0, COALESCE(p_delivery_charge, 0)),
    v_total_value,
    COALESCE(NULLIF(trim(p_payment_terms), ''), '50% advance · Balance within 15 days'),
    'NEW',
    v_ing.image,
    NULLIF(trim(COALESCE(p_split_group_id, '')), ''),
    NULLIF(trim(COALESCE(p_idempotency_key, '')), '')
  )
  RETURNING * INTO v_order;

  IF p_request_id IS NOT NULL AND length(trim(p_request_id)) > 0 AND p_split_group_id IS NULL THEN
    UPDATE public.procurement_requests
    SET status = 'ORDERED',
        updated_at = now()
    WHERE id = p_request_id AND manufacturer_id = v_uid;
  END IF;

  IF COALESCE(p_fpo_id, v_ing.owner_id) IS NOT NULL THEN
    INSERT INTO public.notifications (id, user_id, role, icon, title, body, time_label, target_route, unread)
    VALUES (
      'notif-po-' || v_po_id,
      COALESCE(p_fpo_id, v_ing.owner_id),
      'supplier',
      'clipboard-outline',
      'New purchase order received',
      COALESCE(v_mfg_name, 'Manufacturer') || ' issued ' || v_po_id || ' for ' || p_quantity || ' ' || COALESCE(NULLIF(trim(p_unit), ''), v_ing.unit) || ' ' || v_ing.name || '.',
      'Just now',
      '/supplier/order/' || v_po_id,
      true
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN v_order;
END;
$$;

-- 8. Safe Atomic RPC: Issue Split Purchase Orders Across Multiple FPOs in One Transaction
CREATE OR REPLACE FUNCTION public.issue_split_fpo_purchase_orders(
  p_request_id TEXT,
  p_delivery_by TEXT,
  p_delivery_address TEXT,
  p_payment_terms TEXT,
  p_split_group_id TEXT,
  p_allocations JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item JSONB;
  v_order public.supplier_orders;
  v_orders JSONB := '[]'::jsonb;
  v_idx INTEGER := 0;
  v_total_allocated INTEGER := 0;
  v_req_qty INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_approved_manufacturer() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Approved manufacturer or admin session required'
      USING ERRCODE = '42501';
  END IF;

  IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'At least one FPO allocation is required for split procurement'
      USING ERRCODE = '22023';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_allocations)
  LOOP
    v_idx := v_idx + 1;
    v_total_allocated := v_total_allocated + GREATEST(0, COALESCE((v_item->>'quantity')::integer, 0));

    SELECT * INTO v_order
    FROM public.issue_fpo_purchase_order(
      p_request_id,
      NULLIF(trim(COALESCE(v_item->>'fpo_id', '')), '')::uuid,
      COALESCE(v_item->>'fpo_name', 'Registered FPO'),
      v_item->>'ingredient_id',
      (v_item->>'quantity')::integer,
      COALESCE(v_item->>'unit', 'kg'),
      (v_item->>'price_per_unit')::integer,
      COALESCE((v_item->>'delivery_charge')::integer, 2500),
      p_delivery_by,
      p_delivery_address,
      p_payment_terms,
      p_split_group_id || '-' || v_idx::text,
      p_split_group_id
    );

    v_orders := v_orders || jsonb_build_array(to_jsonb(v_order));
  END LOOP;

  IF p_request_id IS NOT NULL AND length(trim(p_request_id)) > 0 THEN
    SELECT required_quantity INTO v_req_qty
    FROM public.procurement_requests
    WHERE id = p_request_id AND manufacturer_id = v_uid
    LIMIT 1;

    UPDATE public.procurement_requests
    SET status = CASE
      WHEN v_req_qty > 0 AND v_total_allocated >= v_req_qty THEN 'ORDERED'
      ELSE 'PARTIALLY_ORDERED'
    END,
    updated_at = now()
    WHERE id = p_request_id AND manufacturer_id = v_uid;
  END IF;

  RETURN v_orders;
END;
$$;

-- 9. Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.procurement_requests,
  public.fpo_ranking_results
TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.supplier_profiles,
  public.supplier_ingredients,
  public.quality_records,
  public.shipments,
  public.quotations,
  public.supplier_orders,
  public.procurement_requests,
  public.fpo_ranking_results
TO service_role;

GRANT EXECUTE ON FUNCTION public.get_registered_fpos_for_procurement() TO authenticated;
GRANT EXECUTE ON FUNCTION public.issue_fpo_purchase_order(
  TEXT, UUID, TEXT, TEXT, INTEGER, TEXT, INTEGER, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.issue_split_fpo_purchase_orders(
  TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO authenticated;
