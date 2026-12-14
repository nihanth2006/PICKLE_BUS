-- ============================================================================
-- PICKLEPRO — COMPLETE CUSTOMER–MANUFACTURER ORDER MANAGEMENT, DISPATCH,
-- DELIVERY TRACKING, ATOMIC STOCK RESERVATION & SHARED INVOICE MIGRATION
-- ============================================================================
-- SAFE, ADDITIVE, IDEMPOTENT SQL MIGRATION.
-- - Does NOT drop any tables
-- - Does NOT delete any existing user, order, or 56 pickle product records
-- - Hardens Row Level Security across orders, items, invoices & reservations
-- Run once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Extend customer_products with optional explicit manufacturer ownership
ALTER TABLE IF EXISTS public.customer_products
  ADD COLUMN IF NOT EXISTS manufacturer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_customer_products_manufacturer_id
  ON public.customer_products(manufacturer_id);

-- 2. Extend customer_orders for full 7-stage lifecycle, ownership, dispatch & delivery proof
ALTER TABLE IF EXISTS public.customer_orders
  ADD COLUMN IF NOT EXISTS order_number TEXT,
  ADD COLUMN IF NOT EXISTS checkout_group_id TEXT,
  ADD COLUMN IF NOT EXISTS manufacturer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manufacturer_profile_id UUID REFERENCES public.manufacturer_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_profile_id UUID REFERENCES public.customer_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS customer_phone TEXT,
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invoice_number TEXT,
  ADD COLUMN IF NOT EXISTS courier_partner TEXT,
  ADD COLUMN IF NOT EXISTS tracking_id TEXT,
  ADD COLUMN IF NOT EXISTS dispatch_notes TEXT,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_source TEXT,
  ADD COLUMN IF NOT EXISTS delivery_proof_note TEXT,
  ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS preparing_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ready_for_dispatch_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS out_for_delivery_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Backfill order_number safely for any existing rows
UPDATE public.customer_orders
SET order_number = id
WHERE order_number IS NULL;

-- Expand status constraint to support full 7-stage lifecycle + exceptional states + legacy values
ALTER TABLE IF EXISTS public.customer_orders
  DROP CONSTRAINT IF EXISTS customer_orders_status_check;

ALTER TABLE IF EXISTS public.customer_orders
  ADD CONSTRAINT customer_orders_status_check
  CHECK (
    status IN (
      'NEW_ORDER',
      'PENDING',
      'CONFIRMED',
      'PREPARING',
      'READY_FOR_DISPATCH',
      'DISPATCHED',
      'IN TRANSIT',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
      'REJECTED',
      'DELIVERY_FAILED',
      'RETURN_REQUESTED',
      'RETURNED',
      'SUCCESS'
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_orders_order_number_unique
  ON public.customer_orders(order_number)
  WHERE order_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customer_orders_manufacturer_created
  ON public.customer_orders(manufacturer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_orders_user_created
  ON public.customer_orders(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_customer_orders_status
  ON public.customer_orders(status);

-- 3. Extend order_items with snapshot pricing, weight & manufacturer attribution
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  maker TEXT NOT NULL DEFAULT '',
  size_label TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  image TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id, size_label)
);

ALTER TABLE IF EXISTS public.order_items
  ADD COLUMN IF NOT EXISTS manufacturer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS item_subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS weight_grams INTEGER NOT NULL DEFAULT 500;

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product_id ON public.order_items(product_id);
CREATE INDEX IF NOT EXISTS idx_order_items_manufacturer_id ON public.order_items(manufacturer_id);

-- 4. Shared Authoritative Order Invoices (Single Source of Truth for Customer & Manufacturer)
CREATE TABLE IF NOT EXISTS public.new_order_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL UNIQUE REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  customer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  invoice_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  manufacturer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  customer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  items_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'Cash on Delivery',
  payment_status TEXT NOT NULL DEFAULT 'PENDING',
  transaction_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_order_invoices_customer
  ON public.new_order_invoices(customer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_order_invoices_manufacturer
  ON public.new_order_invoices(manufacturer_user_id, created_at DESC);

-- 5. Atomic Finished Stock Reservations Ledger (Prevents Double Deduction & Overselling)
CREATE TABLE IF NOT EXISTS public.new_order_stock_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  lot_id TEXT NOT NULL REFERENCES public.finished_inventory_lots(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  jar_size TEXT NOT NULL,
  quantity_jars INTEGER NOT NULL CHECK (quantity_jars > 0),
  status TEXT NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED', 'FINALIZED', 'RELEASED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, lot_id)
);

CREATE INDEX IF NOT EXISTS idx_new_order_stock_reservations_order
  ON public.new_order_stock_reservations(order_id, status);

CREATE INDEX IF NOT EXISTS idx_new_order_stock_reservations_lot
  ON public.new_order_stock_reservations(lot_id, status);

-- 6. Deduplicated Notification Event Key on existing public.notifications
ALTER TABLE IF EXISTS public.notifications
  ADD COLUMN IF NOT EXISTS event_key TEXT,
  ADD COLUMN IF NOT EXISTS order_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_event_key_unique
  ON public.notifications(user_id, event_key)
  WHERE event_key IS NOT NULL;

-- 7. Atomic Stock Reservation / Finalization / Release PostgreSQL Functions
--    (Uses SELECT ... FOR UPDATE to prevent concurrent double-purchase of remaining stock)
CREATE OR REPLACE FUNCTION public.new_reserve_order_stock_fefo(
  p_order_id TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_product_id TEXT;
  v_jar_size TEXT;
  v_qty INTEGER;
  v_has_tracked_lots BOOLEAN;
  v_remaining INTEGER;
  v_lot RECORD;
  v_avail INTEGER;
  v_take INTEGER;
  v_reserved JSONB := '[]'::jsonb;
BEGIN
  IF p_order_id IS NULL OR btrim(p_order_id) = '' THEN
    RAISE EXCEPTION 'Order ID is required for stock reservation';
  END IF;

  -- Idempotency: if reservations already exist for this order, return them without reserving twice
  IF EXISTS (
    SELECT 1 FROM public.new_order_stock_reservations
    WHERE order_id = p_order_id AND status IN ('RESERVED', 'FINALIZED')
  ) THEN
    RETURN jsonb_build_object('ok', true, 'alreadyReserved', true);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    v_product_id := COALESCE(v_item->>'productId', v_item->>'product_id', '');
    v_jar_size := COALESCE(v_item->>'sizeLabel', v_item->>'jar_size', '');
    v_qty := COALESCE((v_item->>'quantity')::INTEGER, 0);

    IF v_product_id = '' OR v_qty <= 0 THEN
      CONTINUE;
    END IF;

    -- Verify product exists and is not manually Out of Stock
    IF EXISTS (
      SELECT 1 FROM public.customer_products
      WHERE id = v_product_id
        AND (COALESCE(manual_out_of_stock, false) = true OR is_available = false)
    ) THEN
      RAISE EXCEPTION 'Product % is currently Out of Stock', v_product_id;
    END IF;

    -- Check whether this product has tracked QA-approved finished inventory lots
    SELECT EXISTS (
      SELECT 1 FROM public.finished_inventory_lots
      WHERE product_id = v_product_id
    ) INTO v_has_tracked_lots;

    IF NOT v_has_tracked_lots THEN
      -- Product uses catalog-level availability until its first QA batch is released
      CONTINUE;
    END IF;

    v_remaining := v_qty;

    -- Lock matching Published, non-expired lots in FEFO order
    FOR v_lot IN
      SELECT *
      FROM public.finished_inventory_lots
      WHERE product_id = v_product_id
        AND (v_jar_size = '' OR jar_size = v_jar_size)
        AND status = 'Published'
        AND COALESCE(published_to_shop, true) = true
        AND (expiry_date IS NULL OR expiry_date > CURRENT_DATE)
        AND accepted_jars > (reserved_jars + sold_jars)
      ORDER BY expiry_date ASC NULLS LAST, released_at ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remaining <= 0;
      v_avail := GREATEST(0, v_lot.accepted_jars - v_lot.reserved_jars - v_lot.sold_jars);
      v_take := LEAST(v_avail, v_remaining);
      IF v_take > 0 THEN
        UPDATE public.finished_inventory_lots
        SET reserved_jars = reserved_jars + v_take,
            updated_at = now()
        WHERE id = v_lot.id;

        INSERT INTO public.new_order_stock_reservations (
          order_id, lot_id, product_id, jar_size, quantity_jars, status
        ) VALUES (
          p_order_id, v_lot.id, v_product_id, v_lot.jar_size, v_take, 'RESERVED'
        )
        ON CONFLICT (order_id, lot_id) DO UPDATE
        SET quantity_jars = public.new_order_stock_reservations.quantity_jars + EXCLUDED.quantity_jars,
            status = 'RESERVED',
            updated_at = now();

        v_remaining := v_remaining - v_take;
        v_reserved := v_reserved || jsonb_build_object(
          'lotId', v_lot.id,
          'productId', v_product_id,
          'jarSize', v_lot.jar_size,
          'reservedJars', v_take
        );
      END IF;
    END LOOP;

    -- Fallback across any jar size of the same product if exact size wasn't matched
    IF v_remaining > 0 AND v_jar_size <> '' THEN
      FOR v_lot IN
        SELECT *
        FROM public.finished_inventory_lots
        WHERE product_id = v_product_id
          AND status = 'Published'
          AND COALESCE(published_to_shop, true) = true
          AND (expiry_date IS NULL OR expiry_date > CURRENT_DATE)
          AND accepted_jars > (reserved_jars + sold_jars)
        ORDER BY expiry_date ASC NULLS LAST, released_at ASC
        FOR UPDATE
      LOOP
        EXIT WHEN v_remaining <= 0;
        v_avail := GREATEST(0, v_lot.accepted_jars - v_lot.reserved_jars - v_lot.sold_jars);
        v_take := LEAST(v_avail, v_remaining);
        IF v_take > 0 THEN
          UPDATE public.finished_inventory_lots
          SET reserved_jars = reserved_jars + v_take,
              updated_at = now()
          WHERE id = v_lot.id;

          INSERT INTO public.new_order_stock_reservations (
            order_id, lot_id, product_id, jar_size, quantity_jars, status
          ) VALUES (
            p_order_id, v_lot.id, v_product_id, v_lot.jar_size, v_take, 'RESERVED'
          )
          ON CONFLICT (order_id, lot_id) DO UPDATE
          SET quantity_jars = public.new_order_stock_reservations.quantity_jars + EXCLUDED.quantity_jars,
              status = 'RESERVED',
              updated_at = now();

          v_remaining := v_remaining - v_take;
        END IF;
      END LOOP;
    END IF;

    IF v_remaining > 0 THEN
      RAISE EXCEPTION 'Insufficient QA-approved saleable stock for product % (short by % jars)', v_product_id, v_remaining;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'reservations', v_reserved);
END;
$$;

CREATE OR REPLACE FUNCTION public.new_finalize_order_stock(p_order_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_res IN
    SELECT *
    FROM public.new_order_stock_reservations
    WHERE order_id = p_order_id
      AND status = 'RESERVED'
    FOR UPDATE
  LOOP
    UPDATE public.finished_inventory_lots
    SET reserved_jars = GREATEST(0, reserved_jars - v_res.quantity_jars),
        sold_jars = sold_jars + v_res.quantity_jars,
        updated_at = now()
    WHERE id = v_res.lot_id;

    UPDATE public.new_order_stock_reservations
    SET status = 'FINALIZED',
        updated_at = now()
    WHERE id = v_res.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'finalizedRows', v_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.new_release_order_stock(p_order_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res RECORD;
  v_count INTEGER := 0;
BEGIN
  FOR v_res IN
    SELECT *
    FROM public.new_order_stock_reservations
    WHERE order_id = p_order_id
      AND status = 'RESERVED'
    FOR UPDATE
  LOOP
    UPDATE public.finished_inventory_lots
    SET reserved_jars = GREATEST(0, reserved_jars - v_res.quantity_jars),
        updated_at = now()
    WHERE id = v_res.lot_id;

    UPDATE public.new_order_stock_reservations
    SET status = 'RELEASED',
        updated_at = now()
    WHERE id = v_res.id;

    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'releasedRows', v_count);
END;
$$;

-- Restrict RPC execution strictly to authenticated backend/service flows
REVOKE ALL ON FUNCTION public.new_reserve_order_stock_fefo(TEXT, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.new_finalize_order_stock(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.new_release_order_stock(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.new_reserve_order_stock_fefo(TEXT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.new_finalize_order_stock(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.new_release_order_stock(TEXT) TO service_role;

-- 8. Hardened Row Level Security (Strict Customer & Manufacturer Isolation)
ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_order_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_order_stock_reservations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.new_order_invoices FROM anon;
REVOKE ALL ON public.new_order_stock_reservations FROM anon;
GRANT SELECT ON public.new_order_invoices TO authenticated;
GRANT ALL ON public.new_order_invoices TO service_role;
GRANT SELECT ON public.new_order_stock_reservations TO authenticated;
GRANT ALL ON public.new_order_stock_reservations TO service_role;

-- Replace overly permissive Customer ALL policy with strict read/insert separation so customers
-- CANNOT directly mutate payment_status or Manufacturer fulfillment status from client JS.
DROP POLICY IF EXISTS "Customers manage own orders" ON public.customer_orders;
DROP POLICY IF EXISTS "Customers read own orders" ON public.customer_orders;
DROP POLICY IF EXISTS "Customers insert own orders" ON public.customer_orders;
DROP POLICY IF EXISTS "Manufacturers read assigned customer orders" ON public.customer_orders;
DROP POLICY IF EXISTS "Manufacturers update assigned customer orders" ON public.customer_orders;

CREATE POLICY "Customers read own orders"
  ON public.customer_orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Customers insert own orders"
  ON public.customer_orders FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Manufacturers read assigned customer orders"
  ON public.customer_orders FOR SELECT TO authenticated
  USING (manufacturer_id = auth.uid() OR public.is_admin());

CREATE POLICY "Manufacturers update assigned customer orders"
  ON public.customer_orders FOR UPDATE TO authenticated
  USING (manufacturer_id = auth.uid() OR public.is_admin())
  WITH CHECK (manufacturer_id = auth.uid() OR public.is_admin());

-- Order Items: visible only to owning Customer, assigned Manufacturer, or Admin
DROP POLICY IF EXISTS "Customers manage own order items" ON public.order_items;
DROP POLICY IF EXISTS "Order parties read order items" ON public.order_items;
DROP POLICY IF EXISTS "Customers insert own order items" ON public.order_items;

CREATE POLICY "Order parties read order items"
  ON public.order_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id = order_items.order_id
        AND (co.user_id = auth.uid() OR co.manufacturer_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Customers insert own order items"
  ON public.order_items FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id = order_items.order_id
        AND (co.user_id = auth.uid() OR public.is_admin())
    )
  );

-- Invoices: readable strictly by owning Customer, assigned Manufacturer, or Admin (mutations via backend only)
DROP POLICY IF EXISTS "Order parties read own invoices" ON public.new_order_invoices;
CREATE POLICY "Order parties read own invoices"
  ON public.new_order_invoices FOR SELECT TO authenticated
  USING (
    customer_user_id = auth.uid()
    OR manufacturer_user_id = auth.uid()
    OR public.is_admin()
  );

-- Stock Reservations: readable only by assigned Manufacturer or Admin (mutations via atomic backend RPCs only)
DROP POLICY IF EXISTS "Manufacturers read own order reservations" ON public.new_order_stock_reservations;
CREATE POLICY "Manufacturers read own order reservations"
  ON public.new_order_stock_reservations FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id = new_order_stock_reservations.order_id
        AND (co.manufacturer_id = auth.uid() OR public.is_admin())
    )
  );

-- Notifications: strict user-scoped read/update
DROP POLICY IF EXISTS "Users read own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users read own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- 9. Enable Supabase Realtime on customer_orders and notifications (idempotent)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'customer_orders'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.customer_orders;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END
$$;
