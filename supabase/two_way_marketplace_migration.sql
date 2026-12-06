-- ============================================================================
-- PICKLEPRO – TWO-WAY MANUFACTURER <-> SUPPLIER FPO MARKETPLACE MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 0. Ensure touch_updated_at() & role helpers exist cleanly
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Include platform_user_roles in B2B & manufacturer checks if multi-role auth is active
CREATE OR REPLACE FUNCTION public.is_approved_manufacturer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.manufacturer_profiles
    WHERE id = auth.uid() AND status = 'Approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_b2b_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_admin()
    OR public.is_approved_manufacturer()
    OR EXISTS (
      SELECT 1 FROM public.customer_profiles
      WHERE id = auth.uid() AND role IN ('supplier', 'admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.supplier_profiles
      WHERE id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.platform_user_roles
      WHERE user_id = auth.uid() AND role_id = 'supplier'
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_supplier_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.supplier_profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.customer_profiles WHERE id = auth.uid() AND role = 'supplier')
    OR EXISTS (SELECT 1 FROM public.platform_user_roles WHERE user_id = auth.uid() AND role_id = 'supplier')
  );
$$;

-- 1. Extend supplier_profiles & legacy B2B tables cleanly (idempotent)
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

-- 2. Procurement Requests Table (Manufacturer -> Supplier)
CREATE TABLE IF NOT EXISTS public.procurement_requests (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_name TEXT NOT NULL DEFAULT 'Manufacturer',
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

ALTER TABLE public.procurement_requests
  ADD COLUMN IF NOT EXISTS manufacturer_name TEXT NOT NULL DEFAULT 'Manufacturer';

CREATE INDEX IF NOT EXISTS idx_procurement_requests_mfg
  ON public.procurement_requests(manufacturer_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_touch_procurement_requests ON public.procurement_requests;
CREATE TRIGGER trg_touch_procurement_requests
  BEFORE UPDATE ON public.procurement_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 3. FPO Ranking Results Table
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

-- 4. FPO Product Listings (Direction 2: Supplier Publish Raw Materials -> Manufacturer Marketplace)
CREATE TABLE IF NOT EXISTS public.fpo_product_listings (
  id TEXT PRIMARY KEY,
  fpo_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  fpo_name TEXT NOT NULL,
  raw_material TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Fruit & vegetables',
  quality_grade TEXT NOT NULL DEFAULT 'Grade A',
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'quintal', 'L')),
  available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  min_order_quantity INTEGER NOT NULL DEFAULT 25 CHECK (min_order_quantity >= 1),
  price_per_unit INTEGER NOT NULL CHECK (price_per_unit > 0),
  harvest_available_date TEXT NOT NULL,
  expected_delivery_days INTEGER NOT NULL DEFAULT 3 CHECK (expected_delivery_days >= 1),
  expected_delivery_label TEXT NOT NULL DEFAULT '2–3 working days',
  pickup_delivery_locations TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  origin TEXT NOT NULL DEFAULT '',
  lot_id TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  product_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  quality_certificates JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    status IN ('ACTIVE', 'LOW_STOCK', 'SOLD_OUT', 'EXPIRED', 'ARCHIVED')
  ),
  linked_ingredient_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fpo_listings_active
  ON public.fpo_product_listings(status, expires_at DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fpo_listings_fpo
  ON public.fpo_product_listings(fpo_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_touch_fpo_product_listings ON public.fpo_product_listings;
CREATE TRIGGER trg_touch_fpo_product_listings
  BEFORE UPDATE ON public.fpo_product_listings
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 5. FPO Inventory Ledger (Atomic stock tracking per published listing)
CREATE TABLE IF NOT EXISTS public.fpo_inventory (
  id TEXT PRIMARY KEY,
  fpo_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  listing_id TEXT NOT NULL UNIQUE REFERENCES public.fpo_product_listings(id) ON DELETE CASCADE,
  ingredient_id TEXT,
  lot_id TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'quintal', 'L')),
  total_quantity INTEGER NOT NULL CHECK (total_quantity >= 0),
  available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fpo_inventory_fpo
  ON public.fpo_inventory(fpo_id, available_quantity DESC);

DROP TRIGGER IF EXISTS trg_touch_fpo_inventory ON public.fpo_inventory;
CREATE TRIGGER trg_touch_fpo_inventory
  BEFORE UPDATE ON public.fpo_inventory
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 6. Incoming Manufacturer Requests Delivered to Matched FPOs (Direction 1 Inbox)
CREATE TABLE IF NOT EXISTS public.fpo_request_recipients (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES public.procurement_requests(id) ON DELETE CASCADE,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_name TEXT NOT NULL,
  fpo_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  fpo_name TEXT NOT NULL DEFAULT '',
  matched_listing_id TEXT REFERENCES public.fpo_product_listings(id) ON DELETE SET NULL,
  matched_ingredient_id TEXT,
  raw_material TEXT NOT NULL,
  quality_grade TEXT NOT NULL,
  required_quantity INTEGER NOT NULL CHECK (required_quantity > 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  max_price_per_unit INTEGER NOT NULL CHECK (max_price_per_unit > 0),
  required_delivery_date TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  delivery_city_state TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  match_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
  eligibility_status TEXT NOT NULL DEFAULT 'eligible' CHECK (
    eligibility_status IN ('eligible', 'partially_eligible', 'ineligible')
  ),
  eligibility_summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (
    status IN ('NEW', 'VIEWED', 'QUOTED', 'ACCEPTED', 'DECLINED', 'ORDERED')
  ),
  supplier_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (request_id, fpo_id)
);

CREATE INDEX IF NOT EXISTS idx_fpo_req_recipients_fpo
  ON public.fpo_request_recipients(fpo_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_touch_fpo_request_recipients ON public.fpo_request_recipients;
CREATE TRIGGER trg_touch_fpo_request_recipients
  BEFORE UPDATE ON public.fpo_request_recipients
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 7. Automatic Matches Between New FPO Listings & Open Manufacturer Requests (Direction 2)
CREATE TABLE IF NOT EXISTS public.manufacturer_listing_matches (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES public.fpo_product_listings(id) ON DELETE CASCADE,
  fpo_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  fpo_name TEXT NOT NULL,
  request_id TEXT NOT NULL REFERENCES public.procurement_requests(id) ON DELETE CASCADE,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  raw_material TEXT NOT NULL,
  match_score NUMERIC(5, 2) NOT NULL DEFAULT 0,
  eligibility_status TEXT NOT NULL DEFAULT 'eligible',
  match_summary TEXT NOT NULL DEFAULT '',
  notified BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (listing_id, request_id)
);

CREATE INDEX IF NOT EXISTS idx_mfg_listing_matches_mfg
  ON public.manufacturer_listing_matches(manufacturer_id, created_at DESC);

-- 8. Bidirectional Marketplace Quotations & Negotiations
CREATE TABLE IF NOT EXISTS public.fpo_quotes (
  id TEXT PRIMARY KEY,
  request_id TEXT REFERENCES public.procurement_requests(id) ON DELETE SET NULL,
  recipient_id TEXT REFERENCES public.fpo_request_recipients(id) ON DELETE SET NULL,
  listing_id TEXT REFERENCES public.fpo_product_listings(id) ON DELETE SET NULL,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_name TEXT NOT NULL,
  fpo_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  fpo_name TEXT NOT NULL,
  initiated_by TEXT NOT NULL DEFAULT 'manufacturer' CHECK (initiated_by IN ('manufacturer', 'supplier')),
  raw_material TEXT NOT NULL,
  quality_grade TEXT NOT NULL DEFAULT 'Grade A',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'kg' CHECK (unit IN ('kg', 'quintal', 'L')),
  target_price_per_unit INTEGER,
  quoted_price_per_unit INTEGER,
  delivery_charge INTEGER NOT NULL DEFAULT 0,
  delivery_by TEXT NOT NULL DEFAULT '',
  packaging TEXT NOT NULL DEFAULT 'Food-grade crates / drums',
  payment_terms TEXT NOT NULL DEFAULT '50% advance · Balance within 15 days',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (
    status IN ('REQUESTED', 'DRAFT', 'QUOTED', 'NEGOTIATING', 'ACCEPTED', 'DECLINED', 'CONVERTED_TO_PO')
  ),
  linked_quotation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fpo_quotes_parties
  ON public.fpo_quotes(fpo_id, manufacturer_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_touch_fpo_quotes ON public.fpo_quotes;
CREATE TRIGGER trg_touch_fpo_quotes
  BEFORE UPDATE ON public.fpo_quotes
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 9. Canonical Marketplace Purchase Orders Table (synced atomically with supplier_orders)
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_name TEXT NOT NULL,
  fpo_id UUID NOT NULL REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  fpo_name TEXT NOT NULL,
  request_id TEXT REFERENCES public.procurement_requests(id) ON DELETE SET NULL,
  listing_id TEXT REFERENCES public.fpo_product_listings(id) ON DELETE SET NULL,
  quote_id TEXT REFERENCES public.fpo_quotes(id) ON DELETE SET NULL,
  ingredient_id TEXT,
  raw_material TEXT NOT NULL,
  quality_grade TEXT NOT NULL,
  lot_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  price_per_unit INTEGER NOT NULL CHECK (price_per_unit > 0),
  delivery_charge INTEGER NOT NULL DEFAULT 0,
  total_value INTEGER NOT NULL CHECK (total_value >= 0),
  delivery_by TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  payment_terms TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (
    status IN ('NEW', 'CONFIRMED', 'PREPARING', 'DISPATCHED', 'COMPLETED', 'CANCELLED')
  ),
  split_group_id TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_parties
  ON public.purchase_orders(manufacturer_id, fpo_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_touch_purchase_orders ON public.purchase_orders;
CREATE TRIGGER trg_touch_purchase_orders
  BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- 10. Targeted Real-Time Procurement Notifications
CREATE TABLE IF NOT EXISTS public.procurement_notifications (
  id TEXT PRIMARY KEY,
  recipient_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_role TEXT NOT NULL CHECK (recipient_role IN ('supplier', 'manufacturer')),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'REQUEST_SENT_TO_FPO',
      'LISTING_MATCHED_MANUFACTURER',
      'QUOTE_SUBMITTED',
      'SUPPLY_REQUESTED',
      'PO_CREATED',
      'PO_STATUS_CHANGED'
    )
  ),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_route TEXT NOT NULL,
  reference_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proc_notifs_user
  ON public.procurement_notifications(recipient_user_id, is_read, created_at DESC);

-- 11. Row Level Security Policies (Strictly User & Role Scoped)
ALTER TABLE public.procurement_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fpo_ranking_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fpo_product_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fpo_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fpo_request_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_listing_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fpo_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.procurement_notifications ENABLE ROW LEVEL SECURITY;

-- procurement_requests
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

DROP POLICY IF EXISTS "Suppliers read requests addressed to them" ON public.procurement_requests;
CREATE POLICY "Suppliers read requests addressed to them"
  ON public.procurement_requests FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.fpo_request_recipients r
      WHERE r.request_id = id AND r.fpo_id = auth.uid()
    )
    OR (
      public.is_supplier_user()
      AND status IN ('EVALUATED', 'QUOTED', 'PARTIALLY_ORDERED')
    )
  );

-- fpo_ranking_results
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

-- fpo_product_listings
DROP POLICY IF EXISTS "B2B read active non-expired or own FPO listings" ON public.fpo_product_listings;
CREATE POLICY "B2B read active non-expired or own FPO listings"
  ON public.fpo_product_listings FOR SELECT TO authenticated
  USING (
    fpo_id = auth.uid()
    OR public.is_admin()
    OR (
      public.is_b2b_user()
      AND status IN ('ACTIVE', 'LOW_STOCK')
      AND expires_at >= CURRENT_DATE
    )
  );

DROP POLICY IF EXISTS "Suppliers manage own FPO listings" ON public.fpo_product_listings;
CREATE POLICY "Suppliers manage own FPO listings"
  ON public.fpo_product_listings FOR ALL TO authenticated
  USING (
    (fpo_id = auth.uid() AND public.is_supplier_user())
    OR public.is_admin()
  )
  WITH CHECK (
    (fpo_id = auth.uid() AND public.is_supplier_user())
    OR public.is_admin()
  );

-- fpo_inventory
DROP POLICY IF EXISTS "B2B read FPO inventory" ON public.fpo_inventory;
CREATE POLICY "B2B read FPO inventory"
  ON public.fpo_inventory FOR SELECT TO authenticated
  USING (
    fpo_id = auth.uid()
    OR public.is_b2b_user()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Suppliers manage own FPO inventory" ON public.fpo_inventory;
CREATE POLICY "Suppliers manage own FPO inventory"
  ON public.fpo_inventory FOR ALL TO authenticated
  USING (fpo_id = auth.uid() OR public.is_admin())
  WITH CHECK (fpo_id = auth.uid() OR public.is_admin());

-- fpo_request_recipients
DROP POLICY IF EXISTS "Parties read and manage matched recipient requests" ON public.fpo_request_recipients;
CREATE POLICY "Parties read and manage matched recipient requests"
  ON public.fpo_request_recipients FOR ALL TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  )
  WITH CHECK (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  );

-- manufacturer_listing_matches
DROP POLICY IF EXISTS "Parties read own listing matches" ON public.manufacturer_listing_matches;
CREATE POLICY "Parties read own listing matches"
  ON public.manufacturer_listing_matches FOR SELECT TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  );

-- fpo_quotes
DROP POLICY IF EXISTS "Parties manage own marketplace quotes" ON public.fpo_quotes;
CREATE POLICY "Parties manage own marketplace quotes"
  ON public.fpo_quotes FOR ALL TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  )
  WITH CHECK (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  );

-- purchase_orders
DROP POLICY IF EXISTS "Parties read and update own purchase orders" ON public.purchase_orders;
CREATE POLICY "Parties read and update own purchase orders"
  ON public.purchase_orders FOR ALL TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  )
  WITH CHECK (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  );

-- procurement_notifications
DROP POLICY IF EXISTS "Users read and update own procurement notifications" ON public.procurement_notifications;
CREATE POLICY "Users read and update own procurement notifications"
  ON public.procurement_notifications FOR ALL TO authenticated
  USING (recipient_user_id = auth.uid() OR public.is_admin())
  WITH CHECK (recipient_user_id = auth.uid() OR public.is_admin());

-- 12. Utility: Auto-expire stale listings
CREATE OR REPLACE FUNCTION public.expire_stale_listings()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  UPDATE public.fpo_product_listings
  SET status = 'EXPIRED',
      updated_at = now()
  WHERE expires_at < CURRENT_DATE
    AND status IN ('ACTIVE', 'LOW_STOCK');

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 13. Safe RPC: Fetch Registered FPOs & Active Non-Expired Listings for Ranking & Marketplace
CREATE OR REPLACE FUNCTION public.get_registered_fpos_for_procurement()
RETURNS JSONB
LANGUAGE plpgsql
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

  PERFORM public.expire_stale_listings();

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
        'listings', COALESCE(
          (
            SELECT jsonb_agg(to_jsonb(fl.*) ORDER BY fl.created_at DESC)
            FROM public.fpo_product_listings fl
            WHERE fl.fpo_id = sp.id AND fl.status IN ('ACTIVE', 'LOW_STOCK') AND fl.expires_at >= CURRENT_DATE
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

-- 14. Safe RPC: Fetch Active Non-Expired Marketplace Listings with FPO Verification Status
CREATE OR REPLACE FUNCTION public.get_active_marketplace_listings()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_b2b_user() THEN
    RAISE EXCEPTION 'Authorized B2B access required'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.expire_stale_listings();

  SELECT COALESCE(
    jsonb_agg(
      to_jsonb(fl.*) || jsonb_build_object(
        'verification_status', COALESCE(sp.verification_status, 'Pending'),
        'docs_verified', COALESCE(sp.docs_verified OR sp.verification_status = 'Verified', false),
        'fpo_city', COALESCE(sp.city, ''),
        'fpo_district', COALESCE(sp.district, ''),
        'fpo_state', COALESCE(sp.state, ''),
        'fssai_or_reg_no', COALESCE(sp.fssai_or_reg_no, ''),
        'contact_person', COALESCE(sp.contact_person, ''),
        'mobile', COALESCE(sp.mobile, '')
      )
      ORDER BY (sp.verification_status = 'Verified') DESC, fl.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.fpo_product_listings fl
  JOIN public.supplier_profiles sp ON sp.id = fl.fpo_id
  WHERE fl.status IN ('ACTIVE', 'LOW_STOCK')
    AND fl.available_quantity > 0
    AND fl.expires_at >= CURRENT_DATE;

  RETURN v_result;
END;
$$;

-- 15. Direction 1 Atomic RPC: Dispatch Evaluated Procurement Request to Matching FPOs
CREATE OR REPLACE FUNCTION public.dispatch_procurement_request_to_fpos(
  p_request_id TEXT,
  p_recipients JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.procurement_requests;
  v_item JSONB;
  v_fpo_id UUID;
  v_rec_id TEXT;
  v_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_approved_manufacturer() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Approved manufacturer or admin session required'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_req
  FROM public.procurement_requests
  WHERE id = p_request_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Procurement request (%) not found', p_request_id
      USING ERRCODE = 'P0002';
  END IF;

  IF v_req.manufacturer_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the request owner may dispatch to FPOs'
      USING ERRCODE = '42501';
  END IF;

  IF p_recipients IS NULL OR jsonb_typeof(p_recipients) <> 'array' THEN
    RETURN 0;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_recipients)
  LOOP
    v_fpo_id := NULLIF(trim(COALESCE(v_item->>'fpo_id', '')), '')::uuid;
    IF v_fpo_id IS NULL THEN
      CONTINUE;
    END IF;

    v_rec_id := 'rec-' || p_request_id || '-' || v_fpo_id::text;

    INSERT INTO public.fpo_request_recipients (
      id,
      request_id,
      manufacturer_id,
      manufacturer_name,
      fpo_id,
      fpo_name,
      matched_listing_id,
      matched_ingredient_id,
      raw_material,
      quality_grade,
      required_quantity,
      unit,
      max_price_per_unit,
      required_delivery_date,
      delivery_address,
      delivery_city_state,
      notes,
      match_score,
      eligibility_status,
      eligibility_summary
    )
    VALUES (
      v_rec_id,
      p_request_id,
      v_req.manufacturer_id,
      COALESCE(NULLIF(trim(v_req.manufacturer_name), ''), 'Manufacturer'),
      v_fpo_id,
      COALESCE(v_item->>'fpo_name', 'Registered FPO'),
      NULLIF(trim(COALESCE(v_item->>'matched_listing_id', '')), ''),
      NULLIF(trim(COALESCE(v_item->>'matched_ingredient_id', '')), ''),
      v_req.raw_material,
      v_req.quality_grade,
      v_req.required_quantity,
      v_req.unit,
      v_req.max_price_per_unit,
      v_req.required_delivery_date,
      v_req.delivery_address,
      v_req.delivery_city_state,
      v_req.notes,
      COALESCE((v_item->>'match_score')::numeric, 0),
      COALESCE(NULLIF(v_item->>'eligibility_status', ''), 'eligible'),
      COALESCE(v_item->>'eligibility_summary', '')
    )
    ON CONFLICT (request_id, fpo_id) DO UPDATE SET
      match_score = EXCLUDED.match_score,
      eligibility_status = EXCLUDED.eligibility_status,
      eligibility_summary = EXCLUDED.eligibility_summary,
      matched_listing_id = EXCLUDED.matched_listing_id,
      matched_ingredient_id = EXCLUDED.matched_ingredient_id,
      required_quantity = EXCLUDED.required_quantity,
      max_price_per_unit = EXCLUDED.max_price_per_unit,
      required_delivery_date = EXCLUDED.required_delivery_date,
      delivery_address = EXCLUDED.delivery_address,
      updated_at = now();

    INSERT INTO public.procurement_notifications (
      id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
    )
    VALUES (
      'pn-req-' || p_request_id || '-' || v_fpo_id::text,
      v_fpo_id,
      'supplier',
      'REQUEST_SENT_TO_FPO',
      'New Incoming Procurement Request',
      COALESCE(NULLIF(trim(v_req.manufacturer_name), ''), 'Manufacturer') || ' needs ' ||
        v_req.required_quantity || ' ' || v_req.unit || ' ' || v_req.raw_material ||
        ' (≤ ₹' || v_req.max_price_per_unit || '/' || v_req.unit || '). Match score: ' ||
        ROUND(COALESCE((v_item->>'match_score')::numeric, 0)) || '/100.',
      '/supplier/incoming-requests',
      v_rec_id
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.notifications (
      id, user_id, role, icon, title, body, time_label, target_route, unread
    )
    VALUES (
      'pn-req-' || p_request_id || '-' || v_fpo_id::text,
      v_fpo_id,
      'supplier',
      'megaphone-outline',
      'New Incoming Procurement Request',
      COALESCE(NULLIF(trim(v_req.manufacturer_name), ''), 'Manufacturer') || ' needs ' ||
        v_req.required_quantity || ' ' || v_req.unit || ' ' || v_req.raw_material || '.',
      'Just now',
      '/supplier/incoming-requests',
      true
    )
    ON CONFLICT (id) DO NOTHING;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- 16. Direction 2 Atomic RPC: Publish FPO Raw Material Listing & Notify Matching Manufacturers
CREATE OR REPLACE FUNCTION public.publish_fpo_listing_and_match(
  p_listing JSONB,
  p_matches JSONB DEFAULT '[]'::jsonb
)
RETURNS public.fpo_product_listings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_sp public.supplier_profiles;
  v_listing_id TEXT;
  v_ing_id TEXT;
  v_qty INTEGER;
  v_min_order INTEGER;
  v_price INTEGER;
  v_expires DATE;
  v_status TEXT;
  v_listing public.fpo_product_listings;
  v_match JSONB;
  v_mfg_id UUID;
  v_req_id TEXT;
  v_loc_arr TEXT[];
  v_primary_img TEXT;
BEGIN
  IF v_uid IS NULL OR NOT public.is_supplier_user() THEN
    RAISE EXCEPTION 'Authenticated supplier FPO session required'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sp
  FROM public.supplier_profiles
  WHERE id = v_uid
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier FPO profile must exist before publishing raw materials'
      USING ERRCODE = '42501';
  END IF;

  v_qty := COALESCE((p_listing->>'available_quantity')::integer, 0);
  v_min_order := GREATEST(1, COALESCE((p_listing->>'min_order_quantity')::integer, 25));
  v_price := COALESCE((p_listing->>'price_per_unit')::integer, 0);
  v_expires := COALESCE((p_listing->>'expires_at')::date, (CURRENT_DATE + 30));

  IF length(trim(COALESCE(p_listing->>'raw_material', ''))) < 2 THEN
    RAISE EXCEPTION 'Raw material name is required' USING ERRCODE = '22023';
  END IF;
  IF v_qty < 0 THEN
    RAISE EXCEPTION 'Available quantity cannot be negative' USING ERRCODE = '22023';
  END IF;
  IF v_price <= 0 THEN
    RAISE EXCEPTION 'Price per unit must be greater than zero' USING ERRCODE = '22023';
  END IF;
  IF v_expires < CURRENT_DATE THEN
    RAISE EXCEPTION 'Listing expiry date must be today or in the future' USING ERRCODE = '22023';
  END IF;

  v_listing_id := COALESCE(
    NULLIF(trim(COALESCE(p_listing->>'id', '')), ''),
    'lst-' || to_char(now(), 'YYYYMMDD') || '-' || substr(md5(random()::text), 1, 6)
  );
  v_ing_id := COALESCE(
    NULLIF(trim(COALESCE(p_listing->>'linked_ingredient_id', '')), ''),
    'ing-' || v_listing_id
  );

  SELECT COALESCE(array_agg(elem::text), ARRAY[]::TEXT[])
  INTO v_loc_arr
  FROM jsonb_array_elements_text(COALESCE(p_listing->'pickup_delivery_locations', '[]'::jsonb)) elem;

  v_status := CASE
    WHEN v_qty = 0 THEN 'SOLD_OUT'
    WHEN v_qty < GREATEST(v_min_order * 2, 250) THEN 'LOW_STOCK'
    ELSE 'ACTIVE'
  END;

  v_primary_img := COALESCE(
    NULLIF(trim(COALESCE((p_listing->'product_images'->0->>'url'), '')), ''),
    NULLIF(trim(COALESCE(p_listing->>'fallback_image', '')), ''),
    'https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=900&q=85'
  );

  INSERT INTO public.fpo_product_listings (
    id,
    fpo_id,
    fpo_name,
    raw_material,
    category,
    quality_grade,
    unit,
    available_quantity,
    reserved_quantity,
    min_order_quantity,
    price_per_unit,
    harvest_available_date,
    expected_delivery_days,
    expected_delivery_label,
    pickup_delivery_locations,
    origin,
    lot_id,
    description,
    product_images,
    quality_certificates,
    expires_at,
    status,
    linked_ingredient_id
  )
  VALUES (
    v_listing_id,
    v_uid,
    COALESCE(NULLIF(trim(v_sp.org_name), ''), 'Registered FPO'),
    trim(p_listing->>'raw_material'),
    COALESCE(NULLIF(trim(p_listing->>'category'), ''), 'Fruit & vegetables'),
    COALESCE(NULLIF(trim(p_listing->>'quality_grade'), ''), 'Grade A'),
    COALESCE(NULLIF(trim(p_listing->>'unit'), ''), 'kg'),
    v_qty,
    0,
    v_min_order,
    v_price,
    COALESCE(NULLIF(trim(p_listing->>'harvest_available_date'), ''), to_char(CURRENT_DATE, 'YYYY-MM-DD')),
    GREATEST(1, COALESCE((p_listing->>'expected_delivery_days')::integer, v_sp.estimated_lead_days, 3)),
    COALESCE(NULLIF(trim(p_listing->>'expected_delivery_label'), ''), '2–3 working days'),
    CASE WHEN array_length(v_loc_arr, 1) > 0 THEN v_loc_arr ELSE v_sp.serviceable_locations END,
    COALESCE(NULLIF(trim(p_listing->>'origin'), ''), trim(concat_ws(', ', NULLIF(v_sp.city, ''), NULLIF(v_sp.state, '')))),
    COALESCE(NULLIF(trim(p_listing->>'lot_id'), ''), 'LOT-' || upper(substr(md5(v_listing_id), 1, 6))),
    COALESCE(p_listing->>'description', ''),
    COALESCE(p_listing->'product_images', '[]'::jsonb),
    COALESCE(p_listing->'quality_certificates', '[]'::jsonb),
    v_expires,
    v_status,
    v_ing_id
  )
  ON CONFLICT (id) DO UPDATE SET
    raw_material = EXCLUDED.raw_material,
    category = EXCLUDED.category,
    quality_grade = EXCLUDED.quality_grade,
    unit = EXCLUDED.unit,
    available_quantity = EXCLUDED.available_quantity,
    min_order_quantity = EXCLUDED.min_order_quantity,
    price_per_unit = EXCLUDED.price_per_unit,
    harvest_available_date = EXCLUDED.harvest_available_date,
    expected_delivery_days = EXCLUDED.expected_delivery_days,
    expected_delivery_label = EXCLUDED.expected_delivery_label,
    pickup_delivery_locations = EXCLUDED.pickup_delivery_locations,
    origin = EXCLUDED.origin,
    lot_id = EXCLUDED.lot_id,
    description = EXCLUDED.description,
    product_images = EXCLUDED.product_images,
    quality_certificates = EXCLUDED.quality_certificates,
    expires_at = EXCLUDED.expires_at,
    status = EXCLUDED.status,
    updated_at = now()
  RETURNING * INTO v_listing;

  -- Upsert canonical fpo_inventory row
  INSERT INTO public.fpo_inventory (
    id, fpo_id, listing_id, ingredient_id, lot_id, unit, total_quantity, available_quantity, reserved_quantity
  )
  VALUES (
    'inv-' || v_listing_id,
    v_uid,
    v_listing_id,
    v_ing_id,
    v_listing.lot_id,
    v_listing.unit,
    v_listing.available_quantity + v_listing.reserved_quantity,
    v_listing.available_quantity,
    v_listing.reserved_quantity
  )
  ON CONFLICT (listing_id) DO UPDATE SET
    total_quantity = EXCLUDED.total_quantity,
    available_quantity = EXCLUDED.available_quantity,
    lot_id = EXCLUDED.lot_id,
    unit = EXCLUDED.unit,
    updated_at = now();

  -- Mirror to supplier_ingredients so FPO ranking engine & existing inventory stay synced
  INSERT INTO public.supplier_ingredients (
    id, owner_id, fpo_id, name, category, grade, lot_id,
    available_kg, reserved_kg, min_order_kg, price_per_kg, unit,
    status, origin, lead_time, estimated_delivery_days, serviceable_locations,
    valid_until, image, description, last_updated
  )
  VALUES (
    v_ing_id,
    v_uid,
    v_uid,
    v_listing.raw_material,
    v_listing.category,
    v_listing.quality_grade,
    v_listing.lot_id,
    v_listing.available_quantity,
    v_listing.reserved_quantity,
    v_listing.min_order_quantity,
    v_listing.price_per_unit,
    v_listing.unit,
    CASE WHEN v_qty = 0 THEN 'Unavailable' WHEN v_qty < 500 THEN 'Low stock' ELSE 'Available' END,
    v_listing.origin,
    v_listing.expected_delivery_label,
    v_listing.expected_delivery_days,
    v_listing.pickup_delivery_locations,
    v_listing.expires_at::text,
    v_primary_img,
    v_listing.description,
    to_char(now(), 'DD Mon YYYY')
  )
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    grade = EXCLUDED.grade,
    lot_id = EXCLUDED.lot_id,
    available_kg = EXCLUDED.available_kg,
    min_order_kg = EXCLUDED.min_order_kg,
    price_per_kg = EXCLUDED.price_per_kg,
    unit = EXCLUDED.unit,
    status = EXCLUDED.status,
    origin = EXCLUDED.origin,
    lead_time = EXCLUDED.lead_time,
    estimated_delivery_days = EXCLUDED.estimated_delivery_days,
    serviceable_locations = EXCLUDED.serviceable_locations,
    valid_until = EXCLUDED.valid_until,
    image = EXCLUDED.image,
    description = EXCLUDED.description,
    last_updated = EXCLUDED.last_updated;

  -- Record targeted manufacturer matches & notify ONLY matching manufacturers
  IF p_matches IS NOT NULL AND jsonb_typeof(p_matches) = 'array' THEN
    FOR v_match IN SELECT * FROM jsonb_array_elements(p_matches)
    LOOP
      v_mfg_id := NULLIF(trim(COALESCE(v_match->>'manufacturer_id', '')), '')::uuid;
      v_req_id := NULLIF(trim(COALESCE(v_match->>'request_id', '')), '');
      IF v_mfg_id IS NULL OR v_req_id IS NULL THEN
        CONTINUE;
      END IF;

      INSERT INTO public.manufacturer_listing_matches (
        id, listing_id, fpo_id, fpo_name, request_id, manufacturer_id,
        raw_material, match_score, eligibility_status, match_summary, notified
      )
      VALUES (
        'mlm-' || v_listing_id || '-' || v_req_id,
        v_listing_id,
        v_uid,
        v_listing.fpo_name,
        v_req_id,
        v_mfg_id,
        v_listing.raw_material,
        COALESCE((v_match->>'match_score')::numeric, 0),
        COALESCE(NULLIF(v_match->>'eligibility_status', ''), 'eligible'),
        COALESCE(v_match->>'match_summary', ''),
        true
      )
      ON CONFLICT (listing_id, request_id) DO UPDATE SET
        match_score = EXCLUDED.match_score,
        eligibility_status = EXCLUDED.eligibility_status,
        match_summary = EXCLUDED.match_summary;

      INSERT INTO public.procurement_notifications (
        id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
      )
      VALUES (
        'pn-lst-' || v_listing_id || '-' || v_req_id,
        v_mfg_id,
        'manufacturer',
        'LISTING_MATCHED_MANUFACTURER',
        'Matching FPO Supply Published',
        v_listing.fpo_name || ' published ' || v_listing.available_quantity || ' ' || v_listing.unit || ' ' ||
          v_listing.raw_material || ' at ₹' || v_listing.price_per_unit || '/' || v_listing.unit ||
          ' matching your active procurement request (Score ' || ROUND(COALESCE((v_match->>'match_score')::numeric, 0)) || '/100).',
        '/manufacturer/supplier-marketplace',
        v_listing_id
      )
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO public.notifications (
        id, user_id, role, icon, title, body, time_label, target_route, unread
      )
      VALUES (
        'pn-lst-' || v_listing_id || '-' || v_req_id,
        v_mfg_id,
        'manufacturer',
        'leaf-outline',
        'Matching FPO Supply Published',
        v_listing.fpo_name || ' listed ' || v_listing.available_quantity || ' ' || v_listing.unit || ' ' ||
          v_listing.raw_material || ' at ₹' || v_listing.price_per_unit || '/' || v_listing.unit || '.',
        'Just now',
        '/manufacturer/supplier-marketplace',
        true
      )
      ON CONFLICT (id) DO NOTHING;
    END LOOP;
  END IF;

  RETURN v_listing;
END;
$$;

-- 17. Fetch Open Procurement Requests for Supplier Matching (Safe Non-PII Subset)
CREATE OR REPLACE FUNCTION public.get_open_requests_for_matching()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_supplier_user() THEN
    RAISE EXCEPTION 'Authenticated supplier session required' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', pr.id,
        'manufacturer_id', pr.manufacturer_id::text,
        'manufacturer_name', pr.manufacturer_name,
        'raw_material', pr.raw_material,
        'unit', pr.unit,
        'required_quantity', pr.required_quantity,
        'quality_grade', pr.quality_grade,
        'max_price_per_unit', pr.max_price_per_unit,
        'required_delivery_date', pr.required_delivery_date,
        'delivery_address', pr.delivery_address,
        'delivery_city_state', pr.delivery_city_state,
        'status', pr.status
      )
      ORDER BY pr.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.procurement_requests pr
  WHERE pr.status IN ('EVALUATED', 'QUOTED', 'PARTIALLY_ORDERED');

  RETURN v_result;
END;
$$;

-- 18. Supplier Response RPC (Submit Quotation, Accept, or Decline on Incoming Request / Quote)
CREATE OR REPLACE FUNCTION public.respond_to_incoming_request(
  p_recipient_id TEXT,
  p_action TEXT, -- 'QUOTE' | 'ACCEPT' | 'DECLINE' | 'DRAFT'
  p_quoted_price INTEGER DEFAULT NULL,
  p_delivery_charge INTEGER DEFAULT 0,
  p_payment_terms TEXT DEFAULT '50% advance · Balance within 15 days',
  p_note TEXT DEFAULT ''
)
RETURNS public.fpo_quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_rec public.fpo_request_recipients;
  v_quote_id TEXT;
  v_next_rec_status TEXT;
  v_next_quote_status TEXT;
  v_quote public.fpo_quotes;
BEGIN
  IF v_uid IS NULL OR NOT public.is_supplier_user() THEN
    RAISE EXCEPTION 'Authenticated supplier session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_rec
  FROM public.fpo_request_recipients
  WHERE id = p_recipient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Incoming manufacturer request (%) not found', p_recipient_id USING ERRCODE = 'P0002';
  END IF;

  IF v_rec.fpo_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to respond to this incoming request' USING ERRCODE = '42501';
  END IF;

  IF p_action IN ('QUOTE', 'ACCEPT', 'DRAFT') AND COALESCE(p_quoted_price, 0) <= 0 THEN
    RAISE EXCEPTION 'Quoted price per unit must be greater than zero' USING ERRCODE = '22023';
  END IF;

  v_next_rec_status := CASE p_action
    WHEN 'DECLINE' THEN 'DECLINED'
    WHEN 'ACCEPT' THEN 'ACCEPTED'
    WHEN 'DRAFT' THEN 'VIEWED'
    ELSE 'QUOTED'
  END;

  v_next_quote_status := CASE p_action
    WHEN 'DECLINE' THEN 'DECLINED'
    WHEN 'ACCEPT' THEN 'ACCEPTED'
    WHEN 'DRAFT' THEN 'DRAFT'
    ELSE 'QUOTED'
  END;

  UPDATE public.fpo_request_recipients
  SET status = v_next_rec_status,
      supplier_note = COALESCE(NULLIF(trim(p_note), ''), supplier_note),
      updated_at = now()
  WHERE id = v_rec.id;

  v_quote_id := 'FQ-' || substr(md5(v_rec.request_id || '-' || v_rec.fpo_id::text), 1, 10);

  INSERT INTO public.fpo_quotes (
    id,
    request_id,
    recipient_id,
    listing_id,
    manufacturer_id,
    manufacturer_name,
    fpo_id,
    fpo_name,
    initiated_by,
    raw_material,
    quality_grade,
    quantity,
    unit,
    target_price_per_unit,
    quoted_price_per_unit,
    delivery_charge,
    delivery_by,
    payment_terms,
    notes,
    status
  )
  VALUES (
    v_quote_id,
    v_rec.request_id,
    v_rec.id,
    v_rec.matched_listing_id,
    v_rec.manufacturer_id,
    v_rec.manufacturer_name,
    v_rec.fpo_id,
    v_rec.fpo_name,
    'supplier',
    v_rec.raw_material,
    v_rec.quality_grade,
    v_rec.required_quantity,
    v_rec.unit,
    v_rec.max_price_per_unit,
    p_quoted_price,
    GREATEST(0, COALESCE(p_delivery_charge, 0)),
    v_rec.required_delivery_date,
    COALESCE(NULLIF(trim(p_payment_terms), ''), '50% advance · Balance within 15 days'),
    COALESCE(p_note, ''),
    v_next_quote_status
  )
  ON CONFLICT (id) DO UPDATE SET
    quoted_price_per_unit = COALESCE(EXCLUDED.quoted_price_per_unit, public.fpo_quotes.quoted_price_per_unit),
    delivery_charge = EXCLUDED.delivery_charge,
    payment_terms = EXCLUDED.payment_terms,
    notes = EXCLUDED.notes,
    status = EXCLUDED.status,
    updated_at = now()
  RETURNING * INTO v_quote;

  IF p_action IN ('QUOTE', 'ACCEPT') THEN
    UPDATE public.procurement_requests
    SET status = 'QUOTED',
        updated_at = now()
    WHERE id = v_rec.request_id AND status = 'EVALUATED';

    INSERT INTO public.procurement_notifications (
      id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
    )
    VALUES (
      'pn-qtsub-' || v_quote_id || '-' || to_char(now(), 'YYYYMMDDHH24MISS'),
      v_rec.manufacturer_id,
      'manufacturer',
      'QUOTE_SUBMITTED',
      CASE WHEN p_action = 'ACCEPT' THEN 'FPO Accepted Request & Quoted' ELSE 'New FPO Quotation Submitted' END,
      v_rec.fpo_name || ' quoted ₹' || COALESCE(p_quoted_price, 0) || '/' || v_rec.unit || ' for ' ||
        v_rec.required_quantity || ' ' || v_rec.unit || ' ' || v_rec.raw_material || '.',
      '/manufacturer/quotation-comparison',
      v_quote_id
    );

    INSERT INTO public.notifications (
      id, user_id, role, icon, title, body, time_label, target_route, unread
    )
    VALUES (
      'pn-qtsub-' || v_quote_id || '-' || to_char(now(), 'YYYYMMDDHH24MISS'),
      v_rec.manufacturer_id,
      'manufacturer',
      'pricetag-outline',
      CASE WHEN p_action = 'ACCEPT' THEN 'FPO Accepted Request & Quoted' ELSE 'New FPO Quotation Submitted' END,
      v_rec.fpo_name || ' quoted ₹' || COALESCE(p_quoted_price, 0) || '/' || v_rec.unit || ' for ' || v_rec.raw_material || '.',
      'Just now',
      '/manufacturer/quotation-comparison',
      true
    );
  END IF;

  RETURN v_quote;
END;
$$;

-- 19. Direction 2 Manufacturer Action: Request Supply / Negotiate Quote from a Supplier Listing
CREATE OR REPLACE FUNCTION public.request_supply_from_listing(
  p_listing_id TEXT,
  p_quantity INTEGER,
  p_target_price INTEGER,
  p_delivery_by TEXT,
  p_payment_terms TEXT DEFAULT '50% advance · Balance within 15 days',
  p_notes TEXT DEFAULT '',
  p_request_id TEXT DEFAULT NULL
)
RETURNS public.fpo_quotes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lst public.fpo_product_listings;
  v_mfg_name TEXT;
  v_quote_id TEXT;
  v_quote public.fpo_quotes;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_approved_manufacturer() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Approved manufacturer or admin session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_lst
  FROM public.fpo_product_listings
  WHERE id = p_listing_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Raw material listing (%) not found', p_listing_id USING ERRCODE = 'P0002';
  END IF;

  IF v_lst.expires_at < CURRENT_DATE OR v_lst.status IN ('EXPIRED', 'ARCHIVED', 'SOLD_OUT') THEN
    RAISE EXCEPTION 'This raw material listing is expired or no longer active' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_quantity, 0) <= 0 THEN
    RAISE EXCEPTION 'Requested quantity must be greater than zero' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(NULLIF(trim(mp.company_name), ''), NULLIF(trim(cp.full_name), ''), 'Manufacturer')
  INTO v_mfg_name
  FROM public.customer_profiles cp
  LEFT JOIN public.manufacturer_profiles mp ON mp.id = cp.id
  WHERE cp.id = v_uid
  LIMIT 1;

  v_quote_id := 'FQ-SUP-' || to_char(now(), 'YYYY') || '-' || substr(md5(random()::text || v_lst.id), 1, 6);

  INSERT INTO public.fpo_quotes (
    id,
    request_id,
    listing_id,
    manufacturer_id,
    manufacturer_name,
    fpo_id,
    fpo_name,
    initiated_by,
    raw_material,
    quality_grade,
    quantity,
    unit,
    target_price_per_unit,
    quoted_price_per_unit,
    delivery_by,
    payment_terms,
    notes,
    status
  )
  VALUES (
    v_quote_id,
    NULLIF(trim(COALESCE(p_request_id, '')), ''),
    v_lst.id,
    v_uid,
    COALESCE(v_mfg_name, 'Manufacturer'),
    v_lst.fpo_id,
    v_lst.fpo_name,
    'manufacturer',
    v_lst.raw_material,
    v_lst.quality_grade,
    p_quantity,
    v_lst.unit,
    COALESCE(NULLIF(p_target_price, 0), v_lst.price_per_unit),
    v_lst.price_per_unit,
    COALESCE(NULLIF(trim(p_delivery_by), ''), to_char(CURRENT_DATE + 5, 'YYYY-MM-DD')),
    COALESCE(NULLIF(trim(p_payment_terms), ''), '50% advance · Balance within 15 days'),
    COALESCE(p_notes, ''),
    'NEGOTIATING'
  )
  RETURNING * INTO v_quote;

  -- Also notify matching supplier FPO via procurement_notifications & notifications
  INSERT INTO public.procurement_notifications (
    id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
  )
  VALUES (
    'pn-supreq-' || v_quote_id,
    v_lst.fpo_id,
    'supplier',
    'SUPPLY_REQUESTED',
    'Supply & Quote Inquiry Received',
    COALESCE(v_mfg_name, 'Manufacturer') || ' requested ' || p_quantity || ' ' || v_lst.unit || ' from your ' ||
      v_lst.raw_material || ' listing (Target ₹' || COALESCE(NULLIF(p_target_price, 0), v_lst.price_per_unit) || '/' || v_lst.unit || ').',
    '/supplier/incoming-requests',
    v_quote_id
  );

  INSERT INTO public.notifications (
    id, user_id, role, icon, title, body, time_label, target_route, unread
  )
  VALUES (
    'pn-supreq-' || v_quote_id,
    v_lst.fpo_id,
    'supplier',
    'chatbubbles-outline',
    'Supply & Quote Inquiry Received',
    COALESCE(v_mfg_name, 'Manufacturer') || ' inquired for ' || p_quantity || ' ' || v_lst.unit || ' ' || v_lst.raw_material || '.',
    'Just now',
    '/supplier/incoming-requests',
    true
  );

  RETURN v_quote;
END;
$$;

-- 20. Unified Verified Atomic PO Creation (Blocks Unverified FPOs + Locks Inventory + Prevents Duplicates)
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
  v_sp public.supplier_profiles;
  v_ing public.supplier_ingredients;
  v_lst public.fpo_product_listings;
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
    RAISE EXCEPTION 'Purchase order quantity must be greater than zero' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_price_per_unit, 0) <= 0 THEN
    RAISE EXCEPTION 'Price per unit must be greater than zero' USING ERRCODE = '22023';
  END IF;

  IF length(trim(COALESCE(p_delivery_address, ''))) < 4 THEN
    RAISE EXCEPTION 'Valid manufacturing unit delivery address is required' USING ERRCODE = '22023';
  END IF;

  -- Enforce FPO verification gate: direct POs are blocked until verified
  IF p_fpo_id IS NOT NULL THEN
    SELECT * INTO v_sp FROM public.supplier_profiles WHERE id = p_fpo_id LIMIT 1;
    IF FOUND AND v_sp.verification_status <> 'Verified' THEN
      RAISE EXCEPTION 'Direct purchase orders are blocked until FPO verification is approved. Use quote negotiation while verification is pending.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Idempotency guard
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT * INTO v_existing FROM public.supplier_orders WHERE idempotency_key = p_idempotency_key LIMIT 1;
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  -- Duplicate guard per request + FPO + ingredient (non-split)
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

  -- Lock supplier_ingredients row
  SELECT * INTO v_ing
  FROM public.supplier_ingredients
  WHERE id = p_ingredient_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected FPO lot (%) no longer exists', p_ingredient_id USING ERRCODE = 'P0002';
  END IF;

  -- Also check verification via ingredient owner if p_fpo_id was omitted
  IF p_fpo_id IS NULL AND COALESCE(v_ing.fpo_id, v_ing.owner_id) IS NOT NULL THEN
    SELECT * INTO v_sp FROM public.supplier_profiles WHERE id = COALESCE(v_ing.fpo_id, v_ing.owner_id) LIMIT 1;
    IF FOUND AND v_sp.verification_status <> 'Verified' THEN
      RAISE EXCEPTION 'Direct purchase orders are blocked until FPO verification is approved.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_ing.available_kg < p_quantity THEN
    RAISE EXCEPTION 'Insufficient available stock (% % available, % % requested)',
      v_ing.available_kg, v_ing.unit, p_quantity, COALESCE(NULLIF(p_unit, ''), v_ing.unit)
      USING ERRCODE = '22023';
  END IF;

  -- Lock linked marketplace listing if present and verify not expired
  SELECT * INTO v_lst
  FROM public.fpo_product_listings
  WHERE linked_ingredient_id = v_ing.id OR id = p_ingredient_id
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    IF v_lst.expires_at < CURRENT_DATE OR v_lst.status IN ('EXPIRED', 'ARCHIVED') THEN
      RAISE EXCEPTION 'Cannot issue PO against an expired or archived listing' USING ERRCODE = '22023';
    END IF;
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

  IF v_lst.id IS NOT NULL THEN
    UPDATE public.fpo_product_listings
    SET available_quantity = GREATEST(0, available_quantity - p_quantity),
        reserved_quantity = reserved_quantity + p_quantity,
        status = CASE
          WHEN GREATEST(0, available_quantity - p_quantity) <= 0 THEN 'SOLD_OUT'
          WHEN GREATEST(0, available_quantity - p_quantity) < GREATEST(min_order_quantity * 2, 250) THEN 'LOW_STOCK'
          ELSE 'ACTIVE'
        END,
        updated_at = now()
    WHERE id = v_lst.id;

    UPDATE public.fpo_inventory
    SET available_quantity = GREATEST(0, available_quantity - p_quantity),
        reserved_quantity = reserved_quantity + p_quantity,
        updated_at = now()
    WHERE listing_id = v_lst.id;
  END IF;

  SELECT COALESCE(NULLIF(trim(mp.company_name), ''), NULLIF(trim(cp.full_name), ''), 'Manufacturer')
  INTO v_mfg_name
  FROM public.customer_profiles cp
  LEFT JOIN public.manufacturer_profiles mp ON mp.id = cp.id
  WHERE cp.id = v_uid
  LIMIT 1;

  v_po_id := 'PO-' || to_char(now(), 'YYYY') || '-' || lpad(((floor(random() * 90000) + 10000)::integer)::text, 5, '0');
  v_total_value := (p_quantity * p_price_per_unit) + GREATEST(0, COALESCE(p_delivery_charge, 0));

  INSERT INTO public.supplier_orders (
    id, owner_id, fpo_id, fpo_name, request_id, ingredient_id,
    manufacturer_name, address, created_date, delivery_by,
    ingredient_name, grade, lot_id, quantity_kg, unit,
    price_per_kg, delivery_charge, total_value, payment_terms,
    status, image, split_group_id, idempotency_key
  )
  VALUES (
    v_po_id,
    COALESCE(p_fpo_id, v_ing.owner_id, v_uid),
    COALESCE(p_fpo_id, v_ing.fpo_id),
    COALESCE(NULLIF(trim(p_fpo_name), ''), v_sp.org_name, 'Registered FPO'),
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

  IF COALESCE(p_fpo_id, v_ing.fpo_id, v_ing.owner_id) IS NOT NULL THEN
    INSERT INTO public.purchase_orders (
      id, manufacturer_id, manufacturer_name, fpo_id, fpo_name,
      request_id, listing_id, ingredient_id, raw_material, quality_grade,
      lot_id, quantity, unit, price_per_unit, delivery_charge, total_value,
      delivery_by, delivery_address, payment_terms, status, split_group_id, idempotency_key
    )
    VALUES (
      v_po_id,
      v_uid,
      COALESCE(v_mfg_name, 'Manufacturer'),
      COALESCE(p_fpo_id, v_ing.fpo_id, v_ing.owner_id),
      COALESCE(NULLIF(trim(p_fpo_name), ''), v_sp.org_name, 'Registered FPO'),
      NULLIF(trim(COALESCE(p_request_id, '')), ''),
      v_lst.id,
      v_ing.id,
      v_ing.name,
      v_ing.grade,
      v_ing.lot_id,
      p_quantity,
      COALESCE(NULLIF(trim(p_unit), ''), v_ing.unit),
      p_price_per_unit,
      GREATEST(0, COALESCE(p_delivery_charge, 0)),
      v_total_value,
      COALESCE(NULLIF(trim(p_delivery_by), ''), 'Within 5 days'),
      trim(p_delivery_address),
      COALESCE(NULLIF(trim(p_payment_terms), ''), '50% advance · Balance within 15 days'),
      'NEW',
      NULLIF(trim(COALESCE(p_split_group_id, '')), ''),
      NULLIF(trim(COALESCE(p_idempotency_key, '')), '')
    )
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.fpo_request_recipients
    SET status = 'ORDERED',
        updated_at = now()
    WHERE request_id = p_request_id
      AND fpo_id = COALESCE(p_fpo_id, v_ing.fpo_id, v_ing.owner_id);
  END IF;

  IF p_request_id IS NOT NULL AND length(trim(p_request_id)) > 0 AND p_split_group_id IS NULL THEN
    UPDATE public.procurement_requests
    SET status = 'ORDERED',
        updated_at = now()
    WHERE id = p_request_id AND manufacturer_id = v_uid;
  END IF;

  -- Notify both Supplier FPO and Manufacturer
  IF COALESCE(p_fpo_id, v_ing.owner_id) IS NOT NULL THEN
    INSERT INTO public.procurement_notifications (
      id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
    )
    VALUES (
      'pn-po-sup-' || v_po_id,
      COALESCE(p_fpo_id, v_ing.owner_id),
      'supplier',
      'PO_CREATED',
      'New Verified Purchase Order',
      COALESCE(v_mfg_name, 'Manufacturer') || ' issued ' || v_po_id || ' for ' || p_quantity || ' ' ||
        COALESCE(NULLIF(trim(p_unit), ''), v_ing.unit) || ' ' || v_ing.name || ' (Stock reserved).',
      '/supplier/order/' || v_po_id,
      v_po_id
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.notifications (id, user_id, role, icon, title, body, time_label, target_route, unread)
    VALUES (
      'notif-po-' || v_po_id,
      COALESCE(p_fpo_id, v_ing.owner_id),
      'supplier',
      'clipboard-outline',
      'New Purchase Order Received',
      COALESCE(v_mfg_name, 'Manufacturer') || ' issued ' || v_po_id || ' for ' || p_quantity || ' ' ||
        COALESCE(NULLIF(trim(p_unit), ''), v_ing.unit) || ' ' || v_ing.name || '.',
      'Just now',
      '/supplier/order/' || v_po_id,
      true
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  INSERT INTO public.procurement_notifications (
    id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
  )
  VALUES (
    'pn-po-mfg-' || v_po_id,
    v_uid,
    'manufacturer',
    'PO_CREATED',
    'Purchase Order Issued',
    'PO ' || v_po_id || ' confirmed for ' || p_quantity || ' ' || COALESCE(NULLIF(trim(p_unit), ''), v_ing.unit) ||
      ' ' || v_ing.name || ' from ' || COALESCE(NULLIF(trim(p_fpo_name), ''), v_sp.org_name, 'Registered FPO') || '.',
    '/manufacturer/purchase-orders',
    v_po_id
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN v_order;
END;
$$;

-- 21. Issue Split Purchase Orders (Enforces Verified Gate Per FPO via issue_fpo_purchase_order)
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
    RAISE EXCEPTION 'Approved manufacturer or admin session required' USING ERRCODE = '42501';
  END IF;

  IF p_allocations IS NULL OR jsonb_typeof(p_allocations) <> 'array' OR jsonb_array_length(p_allocations) = 0 THEN
    RAISE EXCEPTION 'At least one FPO allocation is required' USING ERRCODE = '22023';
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

-- 22. Direct PO From Supplier Marketplace Listing (Atomic + Verified Gate + Duplicate Prevention)
CREATE OR REPLACE FUNCTION public.create_po_from_marketplace_listing(
  p_listing_id TEXT,
  p_quantity INTEGER,
  p_delivery_by TEXT,
  p_delivery_address TEXT,
  p_delivery_charge INTEGER DEFAULT 2500,
  p_payment_terms TEXT DEFAULT '50% advance · Balance within 15 days',
  p_request_id TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS public.supplier_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lst public.fpo_product_listings;
  v_ing_id TEXT;
  v_order public.supplier_orders;
BEGIN
  SELECT * INTO v_lst FROM public.fpo_product_listings WHERE id = p_listing_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing (%) not found', p_listing_id USING ERRCODE = 'P0002';
  END IF;

  IF v_lst.expires_at < CURRENT_DATE OR v_lst.status IN ('EXPIRED', 'ARCHIVED') THEN
    RAISE EXCEPTION 'Listing has expired and cannot accept new purchase orders' USING ERRCODE = '22023';
  END IF;

  v_ing_id := COALESCE(NULLIF(trim(COALESCE(v_lst.linked_ingredient_id, '')), ''), 'ing-' || v_lst.id);

  SELECT * INTO v_order
  FROM public.issue_fpo_purchase_order(
    p_request_id,
    v_lst.fpo_id,
    v_lst.fpo_name,
    v_ing_id,
    p_quantity,
    v_lst.unit,
    v_lst.price_per_unit,
    p_delivery_charge,
    p_delivery_by,
    p_delivery_address,
    p_payment_terms,
    p_idempotency_key,
    NULL
  );

  RETURN v_order;
END;
$$;

-- 23. PO Status Update RPC (Emits Notifications to Both Manufacturer & Supplier)
CREATE OR REPLACE FUNCTION public.update_marketplace_po_status(
  p_order_id TEXT,
  p_next_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_po public.purchase_orders;
BEGIN
  IF v_uid IS NULL OR NOT public.is_b2b_user() THEN
    RAISE EXCEPTION 'Authorized B2B session required' USING ERRCODE = '42501';
  END IF;

  IF p_next_status NOT IN ('CONFIRMED', 'PREPARING', 'DISPATCHED', 'COMPLETED') THEN
    RAISE EXCEPTION 'Invalid PO status transition' USING ERRCODE = '22023';
  END IF;

  UPDATE public.supplier_orders
  SET status = p_next_status
  WHERE id = p_order_id;

  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_order_id LIMIT 1;
  IF FOUND THEN
    IF v_po.fpo_id <> v_uid AND v_po.manufacturer_id <> v_uid AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Not authorized to update this PO' USING ERRCODE = '42501';
    END IF;

    UPDATE public.purchase_orders
    SET status = p_next_status,
        updated_at = now()
    WHERE id = p_order_id;

    INSERT INTO public.procurement_notifications (
      id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
    )
    VALUES (
      'pn-postat-' || p_order_id || '-' || p_next_status || '-' || to_char(now(), 'YYYYMMDDHH24MISS'),
      v_po.manufacturer_id,
      'manufacturer',
      'PO_STATUS_CHANGED',
      'Purchase Order ' || p_next_status,
      v_po.fpo_name || ' updated order ' || p_order_id || ' (' || v_po.raw_material || ') to ' || p_next_status || '.',
      '/manufacturer/purchase-orders',
      p_order_id
    );

    INSERT INTO public.notifications (
      id, user_id, role, icon, title, body, time_label, target_route, unread
    )
    VALUES (
      'pn-postat-' || p_order_id || '-' || p_next_status || '-' || to_char(now(), 'YYYYMMDDHH24MISS'),
      v_po.manufacturer_id,
      'manufacturer',
      'car-outline',
      'Purchase Order ' || p_next_status,
      v_po.fpo_name || ' updated ' || p_order_id || ' to ' || p_next_status || '.',
      'Just now',
      '/manufacturer/purchase-orders',
      true
    );
  END IF;
END;
$$;

-- 24. Scoped Storage Bucket for FPO Raw Material Photos & Quality Certificates
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fpo-marketplace-media',
  'fpo-marketplace-media',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

DROP POLICY IF EXISTS "B2B read FPO marketplace media" ON storage.objects;
CREATE POLICY "B2B read FPO marketplace media"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'fpo-marketplace-media');

DROP POLICY IF EXISTS "Suppliers upload own FPO marketplace media" ON storage.objects;
CREATE POLICY "Suppliers upload own FPO marketplace media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fpo-marketplace-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Suppliers update own FPO marketplace media" ON storage.objects;
CREATE POLICY "Suppliers update own FPO marketplace media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'fpo-marketplace-media'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS "Suppliers delete own FPO marketplace media" ON storage.objects;
CREATE POLICY "Suppliers delete own FPO marketplace media"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'fpo-marketplace-media'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

-- 25. Enable Realtime Publication Safely
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.procurement_notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fpo_request_recipients;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fpo_product_listings;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fpo_quotes;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.purchase_orders;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.manufacturer_listing_matches;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 26. Role Grants (Both authenticated AND service_role)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.procurement_requests,
  public.fpo_ranking_results,
  public.fpo_product_listings,
  public.fpo_inventory,
  public.fpo_request_recipients,
  public.manufacturer_listing_matches,
  public.fpo_quotes,
  public.purchase_orders,
  public.procurement_notifications
TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.supplier_profiles,
  public.supplier_ingredients,
  public.quality_records,
  public.shipments,
  public.quotations,
  public.supplier_orders,
  public.notifications
TO authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.expire_stale_listings() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_registered_fpos_for_procurement() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_active_marketplace_listings() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_open_requests_for_matching() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.dispatch_procurement_request_to_fpos(TEXT, JSONB) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_fpo_listing_and_match(JSONB, JSONB) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_incoming_request(TEXT, TEXT, INTEGER, INTEGER, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.request_supply_from_listing(TEXT, INTEGER, INTEGER, TEXT, TEXT, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_fpo_purchase_order(
  TEXT, UUID, TEXT, TEXT, INTEGER, TEXT, INTEGER, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT
) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.issue_split_fpo_purchase_orders(
  TEXT, TEXT, TEXT, TEXT, TEXT, JSONB
) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_po_from_marketplace_listing(
  TEXT, INTEGER, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT
) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_marketplace_po_status(TEXT, TEXT) TO authenticated, service_role;
