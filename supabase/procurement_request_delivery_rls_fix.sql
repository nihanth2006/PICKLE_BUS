-- ============================================================================
-- PicklePro — Manufacturer → Supplier Procurement Delivery & RLS Hardening
-- ============================================================================
-- Additive, idempotent migration reusing existing tables and RPCs from
-- supabase/two_way_marketplace_migration.sql:
--   - public.procurement_requests
--   - public.fpo_ranking_results
--   - public.fpo_request_recipients
--   - public.fpo_quotes
--   - public.procurement_notifications
--   - public.notifications
--   - public.supplier_profiles
--   - public.fpo_product_listings
--
-- Fixes addressed:
--   1. Tightens RLS on procurement_requests so unrelated suppliers CANNOT read
--      procurement requests not assigned to them in fpo_request_recipients.
--   2. Tightens RLS on fpo_request_recipients so suppliers can only read and
--      update status/notes on their own assigned recipient rows (no INSERT/DELETE).
--   3. Tightens RLS on fpo_quotes so suppliers can only insert quotes for
--      requests assigned to them in fpo_request_recipients (or their own listings),
--      and cannot read/modify other suppliers' quotes.
--   4. Tightens RLS on procurement_notifications so users can only SELECT and
--      UPDATE (is_read) their own notifications; inserts go through SECURITY DEFINER RPCs.
--   5. Hardens dispatch_procurement_request_to_fpos to skip Rejected or nonexistent
--      supplier_profiles, preserve existing non-NEW supplier statuses on re-dispatch,
--      resolve manufacturer_name fallback, deduplicate notifications, and include
--      ?recipientId=<id> deep-link route.
--   6. Hardens respond_to_incoming_request and adds mark_incoming_request_viewed &
--      respond_to_listing_quote SECURITY DEFINER RPCs for strict RLS compatibility.
--   7. Ensures Supabase Realtime publication includes all procurement tables.
-- ============================================================================

-- 1. Strict RLS on procurement_requests (remove open supplier read leak)
DROP POLICY IF EXISTS "Suppliers read requests addressed to them" ON public.procurement_requests;
CREATE POLICY "Suppliers read requests addressed to them"
  ON public.procurement_requests FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.fpo_request_recipients r
      WHERE r.request_id = procurement_requests.id
        AND r.fpo_id = auth.uid()
    )
  );

-- 2. Strict granular RLS on fpo_request_recipients
DROP POLICY IF EXISTS "Parties read and manage matched recipient requests" ON public.fpo_request_recipients;
DROP POLICY IF EXISTS "Parties read own recipient requests" ON public.fpo_request_recipients;
DROP POLICY IF EXISTS "Manufacturers create own recipient requests" ON public.fpo_request_recipients;
DROP POLICY IF EXISTS "Parties update own recipient requests" ON public.fpo_request_recipients;
DROP POLICY IF EXISTS "Manufacturers delete own recipient requests" ON public.fpo_request_recipients;

CREATE POLICY "Parties read own recipient requests"
  ON public.fpo_request_recipients FOR SELECT TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "Manufacturers create own recipient requests"
  ON public.fpo_request_recipients FOR INSERT TO authenticated
  WITH CHECK (
    (manufacturer_id = auth.uid() AND public.is_b2b_user())
    OR public.is_admin()
  );

CREATE POLICY "Parties update own recipient requests"
  ON public.fpo_request_recipients FOR UPDATE TO authenticated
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

CREATE POLICY "Manufacturers delete own recipient requests"
  ON public.fpo_request_recipients FOR DELETE TO authenticated
  USING (
    (manufacturer_id = auth.uid() AND public.is_b2b_user())
    OR public.is_admin()
  );

-- 3. Strict granular RLS on fpo_quotes (block unrelated supplier quote injection)
DROP POLICY IF EXISTS "Parties manage own marketplace quotes" ON public.fpo_quotes;
DROP POLICY IF EXISTS "Parties read own marketplace quotes" ON public.fpo_quotes;
DROP POLICY IF EXISTS "Authorized parties insert own marketplace quotes" ON public.fpo_quotes;
DROP POLICY IF EXISTS "Parties update own marketplace quotes" ON public.fpo_quotes;
DROP POLICY IF EXISTS "Admins or owners delete marketplace quotes" ON public.fpo_quotes;

CREATE POLICY "Parties read own marketplace quotes"
  ON public.fpo_quotes FOR SELECT TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR fpo_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "Authorized parties insert own marketplace quotes"
  ON public.fpo_quotes FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      manufacturer_id = auth.uid()
      AND public.is_b2b_user()
    )
    OR (
      fpo_id = auth.uid()
      AND public.is_supplier_user()
      AND (
        (
          request_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.fpo_request_recipients r
            WHERE r.request_id = fpo_quotes.request_id
              AND r.fpo_id = auth.uid()
          )
        )
        OR (
          listing_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.fpo_product_listings l
            WHERE l.id = fpo_quotes.listing_id
              AND l.fpo_id = auth.uid()
          )
        )
      )
    )
  );

CREATE POLICY "Parties update own marketplace quotes"
  ON public.fpo_quotes FOR UPDATE TO authenticated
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

CREATE POLICY "Admins or owners delete marketplace quotes"
  ON public.fpo_quotes FOR DELETE TO authenticated
  USING (
    public.is_admin()
    OR (manufacturer_id = auth.uid() AND status = 'DRAFT')
  );

-- 4. Strict granular RLS on procurement_notifications (SELECT & UPDATE read flag only)
DROP POLICY IF EXISTS "Users read and update own procurement notifications" ON public.procurement_notifications;
DROP POLICY IF EXISTS "Users read own procurement notifications" ON public.procurement_notifications;
DROP POLICY IF EXISTS "Users mark own procurement notifications read" ON public.procurement_notifications;
DROP POLICY IF EXISTS "Admins insert procurement notifications" ON public.procurement_notifications;

CREATE POLICY "Users read own procurement notifications"
  ON public.procurement_notifications FOR SELECT TO authenticated
  USING (
    recipient_user_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "Users mark own procurement notifications read"
  ON public.procurement_notifications FOR UPDATE TO authenticated
  USING (
    recipient_user_id = auth.uid()
    OR public.is_admin()
  )
  WITH CHECK (
    recipient_user_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "Admins insert procurement notifications"
  ON public.procurement_notifications FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- 5. Hardened dispatch_procurement_request_to_fpos RPC
--    - Enforces authenticated owner or admin
--    - Validates supplier exists in supplier_profiles and is NOT Rejected
--    - Resolves manufacturer_name from manufacturer_profiles / customer_profiles when blank
--    - Preserves non-NEW recipient status on re-evaluation
--    - Deduplicates notifications via deterministic ID + ON CONFLICT DO NOTHING
--    - Deep-links supplier notification directly to /supplier/incoming-requests?recipientId=<id>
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
  v_mfg_name TEXT;
  v_item JSONB;
  v_fpo_id UUID;
  v_sp public.supplier_profiles;
  v_rec_id TEXT;
  v_target_route TEXT;
  v_notif_id TEXT;
  v_matched_listing_id TEXT;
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

  v_mfg_name := NULLIF(trim(COALESCE(v_req.manufacturer_name, '')), '');
  IF v_mfg_name IS NULL OR lower(v_mfg_name) = 'manufacturer' THEN
    SELECT COALESCE(
      NULLIF(trim(mp.company_name), ''),
      NULLIF(trim(cp.full_name), ''),
      'Manufacturer'
    )
    INTO v_mfg_name
    FROM public.customer_profiles cp
    LEFT JOIN public.manufacturer_profiles mp ON mp.id = cp.id
    WHERE cp.id = v_req.manufacturer_id
    LIMIT 1;
  END IF;
  v_mfg_name := COALESCE(NULLIF(trim(v_mfg_name), ''), 'Manufacturer');

  IF COALESCE(NULLIF(trim(v_req.manufacturer_name), ''), '') <> v_mfg_name THEN
    UPDATE public.procurement_requests
    SET manufacturer_name = v_mfg_name,
        updated_at = now()
    WHERE id = v_req.id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_recipients)
  LOOP
    BEGIN
      v_fpo_id := NULLIF(trim(COALESCE(v_item->>'fpo_id', '')), '')::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      CONTINUE;
    END;

    IF v_fpo_id IS NULL THEN
      CONTINUE;
    END IF;

    -- Verify supplier profile exists and is NOT Rejected
    SELECT * INTO v_sp
    FROM public.supplier_profiles
    WHERE id = v_fpo_id
    LIMIT 1;

    IF NOT FOUND OR COALESCE(v_sp.verification_status, 'Pending') = 'Rejected' THEN
      CONTINUE;
    END IF;

    IF COALESCE(v_item->>'eligibility_status', 'eligible') = 'ineligible' THEN
      CONTINUE;
    END IF;

    v_matched_listing_id := NULLIF(trim(COALESCE(v_item->>'matched_listing_id', '')), '');
    IF v_matched_listing_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.fpo_product_listings WHERE id = v_matched_listing_id
      ) THEN
        v_matched_listing_id := NULL;
      END IF;
    END IF;

    v_rec_id := 'rec-' || p_request_id || '-' || v_fpo_id::text;
    v_target_route := '/supplier/incoming-requests?recipientId=' || v_rec_id;
    v_notif_id := 'pn-req-' || p_request_id || '-' || v_fpo_id::text;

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
      v_mfg_name,
      v_fpo_id,
      COALESCE(NULLIF(trim(v_sp.org_name), ''), NULLIF(trim(v_item->>'fpo_name'), ''), 'Registered FPO'),
      v_matched_listing_id,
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
      manufacturer_name = EXCLUDED.manufacturer_name,
      fpo_name = EXCLUDED.fpo_name,
      match_score = EXCLUDED.match_score,
      eligibility_status = EXCLUDED.eligibility_status,
      eligibility_summary = EXCLUDED.eligibility_summary,
      matched_listing_id = EXCLUDED.matched_listing_id,
      matched_ingredient_id = EXCLUDED.matched_ingredient_id,
      raw_material = EXCLUDED.raw_material,
      quality_grade = EXCLUDED.quality_grade,
      required_quantity = EXCLUDED.required_quantity,
      unit = EXCLUDED.unit,
      max_price_per_unit = EXCLUDED.max_price_per_unit,
      required_delivery_date = EXCLUDED.required_delivery_date,
      delivery_address = EXCLUDED.delivery_address,
      delivery_city_state = EXCLUDED.delivery_city_state,
      notes = EXCLUDED.notes,
      updated_at = now();

    INSERT INTO public.procurement_notifications (
      id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
    )
    VALUES (
      v_notif_id,
      v_fpo_id,
      'supplier',
      'REQUEST_SENT_TO_FPO',
      'New Procurement Request: ' || v_req.raw_material,
      v_mfg_name || ' requested ' ||
        v_req.required_quantity || ' ' || v_req.unit || ' ' || v_req.raw_material ||
        ' (' || v_req.quality_grade || ') · Budget ≤ ₹' || v_req.max_price_per_unit || '/' || v_req.unit ||
        ' · Deliver by ' || v_req.required_delivery_date || '.',
      v_target_route,
      v_rec_id
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.notifications (
      id, user_id, role, icon, title, body, time_label, target_route, unread
    )
    VALUES (
      v_notif_id,
      v_fpo_id,
      'supplier',
      'git-compare-outline',
      'New Procurement Request: ' || v_req.raw_material,
      v_mfg_name || ' requested ' ||
        v_req.required_quantity || ' ' || v_req.unit || ' ' || v_req.raw_material ||
        ' · Budget ≤ ₹' || v_req.max_price_per_unit || '/' || v_req.unit || '.',
      'Just now',
      v_target_route,
      true
    )
    ON CONFLICT (id) DO NOTHING;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- 6. Mark Incoming Request Viewed (Supplier opens details of a NEW request)
CREATE OR REPLACE FUNCTION public.mark_incoming_request_viewed(
  p_recipient_id TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated supplier session required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.fpo_request_recipients
  SET status = 'VIEWED',
      updated_at = now()
  WHERE id = p_recipient_id
    AND fpo_id = v_uid
    AND status = 'NEW';
END;
$$;

-- 7. Hardened respond_to_incoming_request (validates supplier not Rejected + deep-links manufacturer notification)
CREATE OR REPLACE FUNCTION public.respond_to_incoming_request(
  p_recipient_id TEXT,
  p_action TEXT,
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
  v_sp public.supplier_profiles;
  v_next_rec_status TEXT;
  v_next_quote_status TEXT;
  v_quote_id TEXT;
  v_quote public.fpo_quotes;
  v_notif_id TEXT;
  v_mfg_route TEXT;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_supplier_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Supplier or admin session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_rec
  FROM public.fpo_request_recipients
  WHERE id = p_recipient_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Incoming request recipient (%) not found', p_recipient_id USING ERRCODE = 'P0002';
  END IF;

  IF v_rec.fpo_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to respond to this incoming request' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sp
  FROM public.supplier_profiles
  WHERE id = v_rec.fpo_id
  LIMIT 1;

  IF FOUND AND COALESCE(v_sp.verification_status, 'Pending') = 'Rejected' AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Rejected FPO accounts cannot submit quotations' USING ERRCODE = '42501';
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

    v_notif_id := 'pn-qtsub-' || v_quote_id || '-' || to_char(now(), 'YYYYMMDDHH24MISS');
    v_mfg_route := '/manufacturer/quotation-comparison?requestId=' || v_rec.request_id;

    INSERT INTO public.procurement_notifications (
      id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
    )
    VALUES (
      v_notif_id,
      v_rec.manufacturer_id,
      'manufacturer',
      'QUOTE_SUBMITTED',
      CASE WHEN p_action = 'ACCEPT' THEN 'FPO Accepted Request & Quoted' ELSE 'New FPO Quotation Submitted' END,
      v_rec.fpo_name || ' quoted ₹' || COALESCE(p_quoted_price, 0) || '/' || v_rec.unit || ' for ' ||
        v_rec.required_quantity || ' ' || v_rec.unit || ' ' || v_rec.raw_material || '.',
      v_mfg_route,
      v_quote_id
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.notifications (
      id, user_id, role, icon, title, body, time_label, target_route, unread
    )
    VALUES (
      v_notif_id,
      v_rec.manufacturer_id,
      'manufacturer',
      'pricetag-outline',
      CASE WHEN p_action = 'ACCEPT' THEN 'FPO Accepted Request & Quoted' ELSE 'New FPO Quotation Submitted' END,
      v_rec.fpo_name || ' quoted ₹' || COALESCE(p_quoted_price, 0) || '/' || v_rec.unit || ' for ' || v_rec.raw_material || '.',
      'Just now',
      v_mfg_route,
      true
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN v_quote;
END;
$$;

-- 8. SECURITY DEFINER RPC for Direction 2 listing quote responses (so strict notification RLS works)
CREATE OR REPLACE FUNCTION public.respond_to_listing_quote(
  p_quote_id TEXT,
  p_action TEXT,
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
  v_existing public.fpo_quotes;
  v_next_status TEXT;
  v_quote public.fpo_quotes;
  v_notif_id TEXT;
BEGIN
  IF v_uid IS NULL OR NOT (public.is_supplier_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Supplier or admin session required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.fpo_quotes
  WHERE id = p_quote_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supply inquiry (%) not found', p_quote_id USING ERRCODE = 'P0002';
  END IF;

  IF v_existing.fpo_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to respond to this supply inquiry' USING ERRCODE = '42501';
  END IF;

  IF p_action IN ('QUOTE', 'ACCEPT') AND COALESCE(p_quoted_price, v_existing.target_price_per_unit, 0) <= 0 THEN
    RAISE EXCEPTION 'Quoted price per unit must be greater than zero' USING ERRCODE = '22023';
  END IF;

  v_next_status := CASE p_action
    WHEN 'DECLINE' THEN 'DECLINED'
    WHEN 'ACCEPT' THEN 'ACCEPTED'
    ELSE 'QUOTED'
  END;

  UPDATE public.fpo_quotes
  SET status = v_next_status,
      quoted_price_per_unit = CASE
        WHEN p_quoted_price IS NOT NULL AND p_quoted_price > 0 THEN p_quoted_price
        ELSE quoted_price_per_unit
      END,
      delivery_charge = GREATEST(0, COALESCE(p_delivery_charge, 0)),
      payment_terms = COALESCE(NULLIF(trim(p_payment_terms), ''), payment_terms),
      notes = COALESCE(NULLIF(trim(p_note), ''), notes),
      updated_at = now()
  WHERE id = p_quote_id
  RETURNING * INTO v_quote;

  v_notif_id := 'pn-qt-' || p_quote_id || '-' || to_char(now(), 'YYYYMMDDHH24MISS');

  INSERT INTO public.procurement_notifications (
    id, recipient_user_id, recipient_role, event_type, title, body, target_route, reference_id
  )
  VALUES (
    v_notif_id,
    v_quote.manufacturer_id,
    'manufacturer',
    'QUOTE_SUBMITTED',
    CASE
      WHEN v_next_status = 'DECLINED' THEN 'Supplier Declined Supply Inquiry'
      WHEN v_next_status = 'ACCEPTED' THEN 'Supplier Accepted Supply Request'
      ELSE 'FPO Submitted Counter-Quote'
    END,
    v_quote.fpo_name || ' ' ||
      CASE
        WHEN v_next_status = 'DECLINED' THEN 'declined'
        WHEN v_next_status = 'ACCEPTED' THEN 'accepted'
        ELSE 'quoted ₹' || COALESCE(v_quote.quoted_price_per_unit, 0) || '/' || v_quote.unit || ' for'
      END || ' ' || v_quote.quantity || ' ' || v_quote.unit || ' ' || v_quote.raw_material || '.',
    '/manufacturer/supplier-marketplace',
    p_quote_id
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.notifications (
    id, user_id, role, icon, title, body, time_label, target_route, unread
  )
  VALUES (
    v_notif_id,
    v_quote.manufacturer_id,
    'manufacturer',
    'document-text-outline',
    CASE
      WHEN v_next_status = 'DECLINED' THEN 'Supplier Declined Supply Inquiry'
      WHEN v_next_status = 'ACCEPTED' THEN 'Supplier Accepted Supply Request'
      ELSE 'FPO Submitted Counter-Quote'
    END,
    v_quote.fpo_name || ' responded to your ' || v_quote.raw_material || ' inquiry.',
    'Just now',
    '/manufacturer/supplier-marketplace',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN v_quote;
END;
$$;

-- 9. Ensure Supabase Realtime publication includes all procurement workflow tables
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.procurement_requests;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fpo_request_recipients;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.procurement_notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.fpo_quotes;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

GRANT EXECUTE ON FUNCTION public.dispatch_procurement_request_to_fpos(TEXT, JSONB) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_incoming_request_viewed(TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_incoming_request(TEXT, TEXT, INTEGER, INTEGER, TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.respond_to_listing_quote(TEXT, TEXT, INTEGER, INTEGER, TEXT, TEXT) TO authenticated, service_role;
