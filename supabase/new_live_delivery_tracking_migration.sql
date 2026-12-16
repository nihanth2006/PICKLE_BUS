-- ============================================================================
-- MA INTI PACHALLU (PicklePro)
-- SUPPLIER <-> MANUFACTURER LIVE DELIVERY TRACKING SYSTEM
-- Additive, idempotent migration (never drops existing tables or records)
-- ============================================================================

-- 1. Delivery Shipments Table (independently tracks each PO or PO item)
CREATE TABLE IF NOT EXISTS public.new_delivery_shipments (
  id TEXT PRIMARY KEY,
  purchase_order_id TEXT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  purchase_order_item_id TEXT,
  supplier_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  manufacturer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  supplier_business_name TEXT NOT NULL DEFAULT 'Verified Supplier',
  manufacturer_business_name TEXT NOT NULL DEFAULT 'Manufacturer Partner',
  product_id TEXT,
  product_name TEXT NOT NULL,
  quality_grade TEXT DEFAULT 'Grade A',
  ordered_quantity NUMERIC(12, 3) NOT NULL CHECK (ordered_quantity > 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  current_status TEXT NOT NULL DEFAULT 'ORDER_CONFIRMED'
    CHECK (current_status IN (
      'ORDER_CONFIRMED',
      'PREPARING',
      'READY_FOR_DISPATCH',
      'IN_TRANSIT',
      'DELIVERED'
    )),
  vehicle_details TEXT,
  transporter_name TEXT,
  driver_contact TEXT,
  packages_info TEXT,
  origin_address TEXT,
  delivery_address TEXT,
  order_date DATE DEFAULT CURRENT_DATE,
  expected_delivery_date DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at TIMESTAMPTZ DEFAULT now(),
  preparing_at TIMESTAMPTZ,
  ready_for_dispatch_at TIMESTAMPTZ,
  in_transit_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ
);

-- Ensure 1-to-1 per (purchase_order_id, optional purchase_order_item_id) so
-- single-item and multi-item purchase orders never collide or duplicate.
CREATE UNIQUE INDEX IF NOT EXISTS uq_new_delivery_shipments_po_item
  ON public.new_delivery_shipments (purchase_order_id, COALESCE(purchase_order_item_id, '__PO_DEFAULT__'));

CREATE INDEX IF NOT EXISTS idx_new_delivery_shipments_supplier
  ON public.new_delivery_shipments (supplier_user_id, current_status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_delivery_shipments_manufacturer
  ON public.new_delivery_shipments (manufacturer_user_id, current_status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_delivery_shipments_po
  ON public.new_delivery_shipments (purchase_order_id);

-- 2. Immutable Delivery Status History / Audit Trail
CREATE TABLE IF NOT EXISTS public.new_delivery_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id TEXT NOT NULL REFERENCES public.new_delivery_shipments(id) ON DELETE CASCADE,
  previous_status TEXT CHECK (
    previous_status IS NULL OR previous_status IN (
      'ORDER_CONFIRMED',
      'PREPARING',
      'READY_FOR_DISPATCH',
      'IN_TRANSIT',
      'DELIVERED'
    )
  ),
  new_status TEXT NOT NULL CHECK (
    new_status IN (
      'ORDER_CONFIRMED',
      'PREPARING',
      'READY_FOR_DISPATCH',
      'IN_TRANSIT',
      'DELIVERED'
    )
  ),
  updated_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  updated_by_name TEXT,
  notes TEXT,
  vehicle_details TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_delivery_status_history_shipment
  ON public.new_delivery_status_history (shipment_id, updated_at DESC);

-- 3. Deterministic stage ordinal helper
CREATE OR REPLACE FUNCTION public.new_delivery_stage_order(p_status TEXT)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_status
    WHEN 'ORDER_CONFIRMED' THEN 1
    WHEN 'PREPARING' THEN 2
    WHEN 'READY_FOR_DISPATCH' THEN 3
    WHEN 'IN_TRANSIT' THEN 4
    WHEN 'DELIVERED' THEN 5
    ELSE 0
  END;
$$;

-- 4. Guard Trigger: Enforce sequential transitions, participant immutability,
--    and automatic stage timestamps at the database layer.
CREATE OR REPLACE FUNCTION public.new_guard_delivery_shipment_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_old_order INTEGER;
  v_new_order INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.updated_at := COALESCE(NEW.updated_at, now());
    IF NEW.confirmed_at IS NULL THEN
      NEW.confirmed_at := COALESCE(NEW.created_at, now());
    END IF;
    RETURN NEW;
  END IF;

  -- Ownership and purchase order links are strictly immutable
  IF NEW.purchase_order_id <> OLD.purchase_order_id
     OR NEW.supplier_user_id <> OLD.supplier_user_id
     OR NEW.manufacturer_user_id <> OLD.manufacturer_user_id THEN
    RAISE EXCEPTION 'Delivery shipment participant and purchase order links cannot be reassigned.';
  END IF;

  v_old_order := public.new_delivery_stage_order(OLD.current_status);
  v_new_order := public.new_delivery_stage_order(NEW.current_status);

  IF v_new_order = 0 THEN
    RAISE EXCEPTION 'Invalid delivery status: %', NEW.current_status;
  END IF;

  IF OLD.current_status = 'DELIVERED' AND NEW.current_status <> 'DELIVERED' THEN
    RAISE EXCEPTION 'Delivered shipments are locked and cannot change status.';
  END IF;

  IF NEW.current_status <> OLD.current_status THEN
    IF v_new_order <= v_old_order THEN
      RAISE EXCEPTION 'Completed delivery stages are locked and cannot be reverted (% -> %).',
        OLD.current_status, NEW.current_status;
    END IF;

    IF v_new_order <> v_old_order + 1 THEN
      RAISE EXCEPTION 'Delivery stages cannot be skipped (% -> %).',
        OLD.current_status, NEW.current_status;
    END IF;

    IF NEW.current_status = 'PREPARING' AND NEW.preparing_at IS NULL THEN
      NEW.preparing_at := now();
    ELSIF NEW.current_status = 'READY_FOR_DISPATCH' AND NEW.ready_for_dispatch_at IS NULL THEN
      NEW.ready_for_dispatch_at := now();
    ELSIF NEW.current_status = 'IN_TRANSIT' AND NEW.in_transit_at IS NULL THEN
      NEW.in_transit_at := now();
    ELSIF NEW.current_status = 'DELIVERED' AND NEW.delivered_at IS NULL THEN
      NEW.delivered_at := now();
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_guard_delivery_shipment_mutation ON public.new_delivery_shipments;
CREATE TRIGGER trg_new_guard_delivery_shipment_mutation
  BEFORE INSERT OR UPDATE ON public.new_delivery_shipments
  FOR EACH ROW
  EXECUTE FUNCTION public.new_guard_delivery_shipment_mutation();

-- 5. Transactional Supplier Advance RPC (enforces ownership, history log,
--    purchase_orders status sync, and targeted manufacturer notification)
CREATE OR REPLACE FUNCTION public.new_advance_delivery_shipment(
  p_shipment_id TEXT,
  p_expected_next_status TEXT DEFAULT NULL,
  p_vehicle_details TEXT DEFAULT NULL,
  p_transporter_name TEXT DEFAULT NULL,
  p_driver_contact TEXT DEFAULT NULL,
  p_packages_info TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_actor_name TEXT DEFAULT NULL
)
RETURNS public.new_delivery_shipments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_ship public.new_delivery_shipments;
  v_next_status TEXT;
  v_po_status TEXT;
  v_notif_title TEXT;
  v_notif_msg TEXT;
  v_notif_icon TEXT;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_ship
  FROM public.new_delivery_shipments
  WHERE id = p_shipment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Delivery shipment % not found.', p_shipment_id;
  END IF;

  -- Strict Supplier-only ownership guard
  IF v_ship.supplier_user_id <> v_uid THEN
    RAISE EXCEPTION 'Forbidden: only the assigned supplier can advance this delivery.';
  END IF;

  IF v_ship.current_status = 'DELIVERED' THEN
    RAISE EXCEPTION 'Delivery shipment % is already marked as Delivered.', p_shipment_id;
  END IF;

  v_next_status := CASE v_ship.current_status
    WHEN 'ORDER_CONFIRMED' THEN 'PREPARING'
    WHEN 'PREPARING' THEN 'READY_FOR_DISPATCH'
    WHEN 'READY_FOR_DISPATCH' THEN 'IN_TRANSIT'
    WHEN 'IN_TRANSIT' THEN 'DELIVERED'
    ELSE NULL
  END;

  IF v_next_status IS NULL THEN
    RAISE EXCEPTION 'Cannot determine next delivery stage from %.', v_ship.current_status;
  END IF;

  IF p_expected_next_status IS NOT NULL AND p_expected_next_status <> v_next_status THEN
    RAISE EXCEPTION 'Stages cannot be skipped. Next valid stage is %.', v_next_status;
  END IF;

  UPDATE public.new_delivery_shipments
  SET
    current_status = v_next_status,
    vehicle_details = COALESCE(NULLIF(trim(p_vehicle_details), ''), vehicle_details),
    transporter_name = COALESCE(NULLIF(trim(p_transporter_name), ''), transporter_name),
    driver_contact = COALESCE(NULLIF(trim(p_driver_contact), ''), driver_contact),
    packages_info = COALESCE(NULLIF(trim(p_packages_info), ''), packages_info),
    notes = COALESCE(NULLIF(trim(p_notes), ''), notes),
    preparing_at = CASE WHEN v_next_status = 'PREPARING' THEN v_now ELSE preparing_at END,
    ready_for_dispatch_at = CASE WHEN v_next_status = 'READY_FOR_DISPATCH' THEN v_now ELSE ready_for_dispatch_at END,
    in_transit_at = CASE WHEN v_next_status = 'IN_TRANSIT' THEN v_now ELSE in_transit_at END,
    delivered_at = CASE WHEN v_next_status = 'DELIVERED' THEN v_now ELSE delivered_at END,
    updated_at = v_now
  WHERE id = p_shipment_id
  RETURNING * INTO v_ship;

  -- Append immutable audit trail record
  INSERT INTO public.new_delivery_status_history (
    shipment_id,
    previous_status,
    new_status,
    updated_by,
    updated_by_name,
    notes,
    vehicle_details,
    updated_at
  ) VALUES (
    v_ship.id,
    CASE v_next_status
      WHEN 'PREPARING' THEN 'ORDER_CONFIRMED'
      WHEN 'READY_FOR_DISPATCH' THEN 'PREPARING'
      WHEN 'IN_TRANSIT' THEN 'READY_FOR_DISPATCH'
      WHEN 'DELIVERED' THEN 'IN_TRANSIT'
    END,
    v_next_status,
    v_uid,
    COALESCE(NULLIF(trim(p_actor_name), ''), v_ship.supplier_business_name),
    NULLIF(trim(p_notes), ''),
    v_ship.vehicle_details,
    v_now
  );

  -- Synchronize linked Purchase Order status so Material Receiving (Step 2) stays in sync
  v_po_status := CASE v_next_status
    WHEN 'PREPARING' THEN 'PREPARING'
    WHEN 'READY_FOR_DISPATCH' THEN 'PREPARING'
    WHEN 'IN_TRANSIT' THEN 'IN_TRANSIT'
    WHEN 'DELIVERED' THEN 'DELIVERED'
    ELSE 'CONFIRMED'
  END;

  UPDATE public.purchase_orders
  SET
    status = CASE
      WHEN UPPER(COALESCE(status, '')) IN ('PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED') THEN status
      ELSE v_po_status
    END,
    dispatch_vehicle_ref = COALESCE(v_ship.vehicle_details, dispatch_vehicle_ref),
    dispatch_notes = COALESCE(NULLIF(trim(p_notes), ''), dispatch_notes),
    dispatched_at = CASE WHEN v_next_status = 'IN_TRANSIT' THEN COALESCE(dispatched_at, v_now) ELSE dispatched_at END,
    delivered_at = CASE WHEN v_next_status = 'DELIVERED' THEN COALESCE(delivered_at, v_now) ELSE delivered_at END,
    updated_at = v_now
  WHERE id = v_ship.purchase_order_id;

  -- Notify ONLY the corresponding Manufacturer
  v_notif_title := CASE v_next_status
    WHEN 'PREPARING' THEN 'Preparing – ' || v_ship.product_name
    WHEN 'READY_FOR_DISPATCH' THEN 'Ready for Dispatch – ' || v_ship.product_name
    WHEN 'IN_TRANSIT' THEN 'In Transit – ' || v_ship.product_name
    WHEN 'DELIVERED' THEN 'Delivered – ' || v_ship.product_name
    ELSE 'Order Confirmed – ' || v_ship.product_name
  END;

  v_notif_msg := CASE v_next_status
    WHEN 'PREPARING' THEN 'Your raw materials are being prepared.'
    WHEN 'READY_FOR_DISPATCH' THEN 'Your materials are ready for dispatch.'
    WHEN 'IN_TRANSIT' THEN 'Your shipment is on its way.'
    WHEN 'DELIVERED' THEN 'Your materials have been delivered.'
    ELSE 'Supplier confirmed your purchase order.'
  END;

  v_notif_icon := CASE v_next_status
    WHEN 'PREPARING' THEN 'cube-outline'
    WHEN 'READY_FOR_DISPATCH' THEN 'clipboard-outline'
    WHEN 'IN_TRANSIT' THEN 'car-outline'
    WHEN 'DELIVERED' THEN 'ribbon-outline'
    ELSE 'checkmark-circle-outline'
  END;

  BEGIN
    INSERT INTO public.notifications (
      id,
      user_id,
      role,
      icon,
      title,
      body,
      time_label,
      target_route,
      unread
    ) VALUES (
      'delivery-' || v_ship.id || '-' || v_next_status,
      v_ship.manufacturer_user_id,
      'manufacturer',
      v_notif_icon,
      v_notif_title,
      v_notif_msg || ' (' || v_ship.id || ' · ' || v_ship.ordered_quantity || ' ' || v_ship.unit || ' · PO ' || v_ship.purchase_order_id || ').',
      'Just now',
      '/manufacturer/newDeliveryDetails?shipmentId=' || v_ship.id,
      true
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      body = EXCLUDED.body,
      time_label = 'Just now',
      unread = true;
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  BEGIN
    INSERT INTO public.procurement_notifications (
      recipient_user_id,
      recipient_role,
      event_type,
      title,
      body,
      target_route,
      reference_id
    ) VALUES (
      v_ship.manufacturer_user_id,
      'manufacturer',
      'DELIVERY_' || v_next_status,
      v_notif_title,
      v_notif_msg || ' (' || v_ship.id || ' · PO ' || v_ship.purchase_order_id || ').',
      '/manufacturer/newDeliveryDetails?shipmentId=' || v_ship.id,
      v_ship.id
    );
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;

  RETURN v_ship;
END;
$$;

GRANT EXECUTE ON FUNCTION public.new_advance_delivery_shipment(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)
  TO authenticated;

-- 6. Strict Multi-Tenant Row Level Security (RLS)
ALTER TABLE public.new_delivery_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_delivery_status_history ENABLE ROW LEVEL SECURITY;

-- Drop & recreate policies idempotently
DROP POLICY IF EXISTS "new_delivery_shipments_supplier_select" ON public.new_delivery_shipments;
DROP POLICY IF EXISTS "new_delivery_shipments_supplier_insert" ON public.new_delivery_shipments;
DROP POLICY IF EXISTS "new_delivery_shipments_supplier_update" ON public.new_delivery_shipments;
DROP POLICY IF EXISTS "new_delivery_shipments_manufacturer_select" ON public.new_delivery_shipments;

-- Supplier: SELECT ONLY their own deliveries
CREATE POLICY "new_delivery_shipments_supplier_select"
  ON public.new_delivery_shipments
  FOR SELECT
  TO authenticated
  USING (auth.uid() = supplier_user_id);

-- Supplier: INSERT ONLY deliveries linked to a PO they supply
CREATE POLICY "new_delivery_shipments_supplier_insert"
  ON public.new_delivery_shipments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = supplier_user_id
    AND EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      WHERE po.id = purchase_order_id
        AND (po.supplier_user_id = auth.uid() OR po.fpo_id::text = auth.uid()::text)
        AND po.manufacturer_id = manufacturer_user_id
    )
  );

-- Supplier: UPDATE ONLY their own deliveries (cannot change supplier/manufacturer ownership)
CREATE POLICY "new_delivery_shipments_supplier_update"
  ON public.new_delivery_shipments
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = supplier_user_id)
  WITH CHECK (auth.uid() = supplier_user_id);

-- Manufacturer: READ-ONLY SELECT ONLY for their own purchase orders' deliveries
-- (NO INSERT / UPDATE / DELETE policies exist for Manufacturers!)
CREATE POLICY "new_delivery_shipments_manufacturer_select"
  ON public.new_delivery_shipments
  FOR SELECT
  TO authenticated
  USING (auth.uid() = manufacturer_user_id);

-- History table policies (append-only for owning Supplier, read-only for both owning parties)
DROP POLICY IF EXISTS "new_delivery_history_party_select" ON public.new_delivery_status_history;
DROP POLICY IF EXISTS "new_delivery_history_supplier_insert" ON public.new_delivery_status_history;

CREATE POLICY "new_delivery_history_party_select"
  ON public.new_delivery_status_history
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.new_delivery_shipments s
      WHERE s.id = shipment_id
        AND (s.supplier_user_id = auth.uid() OR s.manufacturer_user_id = auth.uid())
    )
  );

CREATE POLICY "new_delivery_history_supplier_insert"
  ON public.new_delivery_status_history
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = updated_by
    AND EXISTS (
      SELECT 1
      FROM public.new_delivery_shipments s
      WHERE s.id = shipment_id
        AND s.supplier_user_id = auth.uid()
    )
  );

-- 7. Idempotent backfill of existing active purchase orders into new_delivery_shipments
INSERT INTO public.new_delivery_shipments (
  id,
  purchase_order_id,
  supplier_user_id,
  manufacturer_user_id,
  supplier_business_name,
  manufacturer_business_name,
  product_name,
  quality_grade,
  ordered_quantity,
  unit,
  current_status,
  vehicle_details,
  delivery_address,
  order_date,
  expected_delivery_date,
  notes,
  created_at,
  updated_at,
  confirmed_at,
  preparing_at,
  ready_for_dispatch_at,
  in_transit_at,
  delivered_at
)
SELECT
  'SHIP-' || EXTRACT(YEAR FROM COALESCE(po.created_at, now()))::INT::TEXT || '-' ||
    UPPER(RIGHT(REGEXP_REPLACE(po.id, '[^A-Za-z0-9]', '', 'g'), 6)),
  po.id,
  COALESCE(po.supplier_user_id, NULLIF(po.fpo_id::text, '')::uuid),
  po.manufacturer_id,
  COALESCE(NULLIF(po.fpo_name, ''), 'Verified Supplier'),
  COALESCE(NULLIF(po.manufacturer_name, ''), 'Manufacturer Partner'),
  COALESCE(NULLIF(po.ingredient_name, ''), NULLIF(po.raw_material, ''), 'Raw Material'),
  COALESCE(NULLIF(po.quality_grade, ''), 'Grade A'),
  GREATEST(COALESCE(po.quantity_ordered, po.quantity, 1), 0.001),
  COALESCE(NULLIF(po.unit, ''), 'kg'),
  CASE UPPER(COALESCE(po.status, 'CONFIRMED'))
    WHEN 'PREPARING' THEN 'PREPARING'
    WHEN 'DISPATCHED' THEN 'IN_TRANSIT'
    WHEN 'IN_TRANSIT' THEN 'IN_TRANSIT'
    WHEN 'DELIVERED' THEN 'DELIVERED'
    WHEN 'PARTIALLY_RECEIVED' THEN 'DELIVERED'
    WHEN 'RECEIVED' THEN 'DELIVERED'
    WHEN 'COMPLETED' THEN 'DELIVERED'
    ELSE 'ORDER_CONFIRMED'
  END,
  po.dispatch_vehicle_ref,
  po.delivery_address,
  COALESCE(po.created_at::date, CURRENT_DATE),
  po.expected_delivery_date,
  po.dispatch_notes,
  COALESCE(po.created_at, now()),
  COALESCE(po.updated_at, po.created_at, now()),
  COALESCE(po.created_at, now()),
  CASE WHEN UPPER(COALESCE(po.status, '')) IN ('PREPARING', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED')
       THEN COALESCE(po.updated_at, po.created_at, now()) ELSE NULL END,
  CASE WHEN UPPER(COALESCE(po.status, '')) IN ('DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED')
       THEN COALESCE(po.dispatched_at, po.updated_at, now()) ELSE NULL END,
  CASE WHEN UPPER(COALESCE(po.status, '')) IN ('DISPATCHED', 'IN_TRANSIT', 'DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED')
       THEN COALESCE(po.dispatched_at, po.updated_at, now()) ELSE NULL END,
  CASE WHEN UPPER(COALESCE(po.status, '')) IN ('DELIVERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED')
       THEN COALESCE(po.delivered_at, po.updated_at, now()) ELSE NULL END
FROM public.purchase_orders po
WHERE po.manufacturer_id IS NOT NULL
  AND COALESCE(po.supplier_user_id::text, po.fpo_id::text, '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND UPPER(COALESCE(po.status, '')) NOT IN ('CANCELLED', 'REJECTED')
  AND NOT EXISTS (
    SELECT 1 FROM public.new_delivery_shipments s
    WHERE s.purchase_order_id = po.id
      AND s.purchase_order_item_id IS NULL
  )
ON CONFLICT DO NOTHING;

-- Backfill initial audit history record for any shipment lacking history
INSERT INTO public.new_delivery_status_history (
  shipment_id,
  previous_status,
  new_status,
  updated_by,
  updated_by_name,
  notes,
  vehicle_details,
  updated_at
)
SELECT
  s.id,
  NULL,
  s.current_status,
  s.supplier_user_id,
  s.supplier_business_name,
  'Initial delivery record linked from Purchase Order ' || s.purchase_order_id,
  s.vehicle_details,
  COALESCE(s.updated_at, s.created_at, now())
FROM public.new_delivery_shipments s
WHERE NOT EXISTS (
  SELECT 1 FROM public.new_delivery_status_history h
  WHERE h.shipment_id = s.id
);

-- 8. Enable Supabase Realtime publications for instant Supplier -> Manufacturer sync
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.new_delivery_shipments;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.new_delivery_status_history;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.purchase_orders;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
