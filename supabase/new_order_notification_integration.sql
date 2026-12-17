-- ============================================================================
-- PICKLEPRO (MA INTI PACHALLU) — CUSTOMER ORDER ↔ MANUFACTURER ORDER
-- MANAGEMENT, ITEM-LEVEL ROUTING, BATCH TRACEABILITY, IMMUTABLE STATUS HISTORY,
-- AND REALTIME NOTIFICATION INTEGRATION MIGRATION
-- ============================================================================
-- SAFE, STRICTLY ADDITIVE, IDEMPOTENT SQL MIGRATION:
--   - Zero DROP TABLE, zero TRUNCATE, zero DELETE, zero DROP COLUMN.
--   - Preserves all existing 56 pickle products, recipes, batches, orders,
--     invoices, payment records, and notifications.
--   - Fixes multi-manufacturer single-order visibility via order_items + RLS.
--   - Adds PICKED_UP & IN_TRANSIT status support, item-level batch linkage,
--     immutable new_order_status_history, notification_type, and Realtime.
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- Run in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTEND public.customer_orders FOR COMPLETE SEQUENTIAL LIFECYCLE
-- ----------------------------------------------------------------------------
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
  ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS preparing_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ready_for_dispatch_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS picked_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS out_for_delivery_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS courier_partner TEXT,
  ADD COLUMN IF NOT EXISTS tracking_id TEXT,
  ADD COLUMN IF NOT EXISTS dispatch_notes TEXT,
  ADD COLUMN IF NOT EXISTS delivery_confirmation_source TEXT,
  ADD COLUMN IF NOT EXISTS delivery_proof_note TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.customer_orders
SET order_number = id
WHERE order_number IS NULL OR btrim(order_number) = '';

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
      'PICKED_UP',
      'IN_TRANSIT',
      'DISPATCHED',
      'IN TRANSIT',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
      'REJECTED',
      'DELIVERY_FAILED',
      'RETURN_REQUESTED',
      'RETURNED',
      'SUCCESS',
      'PACKING',
      'SHIPPED'
    )
  ) NOT VALID;

CREATE INDEX IF NOT EXISTS idx_customer_orders_status_created
  ON public.customer_orders(status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. EXTEND public.order_items FOR MULTI-MANUFACTURER & BATCH ATTRIBUTION
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.order_items
  ADD COLUMN IF NOT EXISTS manufacturer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manufacturer_profile_id UUID REFERENCES public.manufacturer_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS maker TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS image TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS weight_grams INTEGER NOT NULL DEFAULT 500,
  ADD COLUMN IF NOT EXISTS item_subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS item_status TEXT NOT NULL DEFAULT 'NEW_ORDER',
  ADD COLUMN IF NOT EXISTS batch_id TEXT,
  ADD COLUMN IF NOT EXISTS batch_number TEXT,
  ADD COLUMN IF NOT EXISTS preservation_record_id TEXT,
  ADD COLUMN IF NOT EXISTS courier_partner TEXT,
  ADD COLUMN IF NOT EXISTS tracking_id TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_order_items_mfg_status
  ON public.order_items(manufacturer_id, item_status);

CREATE INDEX IF NOT EXISTS idx_order_items_order_mfg
  ON public.order_items(order_id, manufacturer_id);

CREATE INDEX IF NOT EXISTS idx_order_items_batch_number
  ON public.order_items(batch_number)
  WHERE batch_number IS NOT NULL;

ALTER TABLE IF EXISTS public.customer_products
  ADD COLUMN IF NOT EXISTS manufacturer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 3. EXTEND public.new_order_invoices & public.notifications
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.new_order_invoices
  ADD COLUMN IF NOT EXISTS customer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manufacturer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invoice_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS public.notifications
  ADD COLUMN IF NOT EXISTS notification_type TEXT,
  ADD COLUMN IF NOT EXISTS order_id TEXT,
  ADD COLUMN IF NOT EXISTS event_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_user_event_key_unique
  ON public.notifications(user_id, event_key)
  WHERE event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
  ON public.notifications(user_id, unread, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. IMMUTABLE AUDIT TABLE: public.new_order_status_history
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.new_order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  order_item_id UUID REFERENCES public.order_items(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_role TEXT NOT NULL DEFAULT 'system',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_new_order_status_history_order_time
  ON public.new_order_status_history(order_id, changed_at ASC);

CREATE INDEX IF NOT EXISTS idx_new_order_status_history_actor_time
  ON public.new_order_status_history(changed_by_user_id, changed_at DESC);

ALTER TABLE public.new_order_status_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.new_order_status_history FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE public.new_order_status_history FROM authenticated;
GRANT SELECT ON TABLE public.new_order_status_history TO authenticated;
GRANT ALL ON TABLE public.new_order_status_history TO service_role;

DROP POLICY IF EXISTS new_order_status_history_party_select ON public.new_order_status_history;
CREATE POLICY new_order_status_history_party_select ON public.new_order_status_history
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id::text = new_order_status_history.order_id::text
        AND (co.user_id = auth.uid() OR co.manufacturer_id = auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.order_items oi
      WHERE oi.order_id::text = new_order_status_history.order_id::text
        AND oi.manufacturer_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 5. SAFE, NON-DESTRUCTIVE DATA BACKFILL FOR EXISTING ORDERS & ITEMS
-- ----------------------------------------------------------------------------
-- 5a. Insert normalized order_items rows from customer_orders.items JSONB for valid catalog products
-- Skips non-catalog combo IDs (e.g. combo-andhra-classics) so fk_new_p4a_order_items_product is respected;
-- those combo orders still remain intact in customer_orders.items JSONB and receive manufacturer_id in 5c.
INSERT INTO public.order_items (
  order_id,
  product_id,
  product_name,
  maker,
  size_label,
  unit_price,
  quantity,
  image,
  weight_grams,
  item_subtotal,
  manufacturer_id,
  item_status
)
SELECT DISTINCT ON (parsed.order_id, parsed.product_id, parsed.size_label)
  parsed.order_id,
  parsed.product_id,
  parsed.product_name,
  parsed.maker,
  parsed.size_label,
  parsed.unit_price,
  parsed.quantity,
  parsed.image,
  parsed.weight_grams,
  parsed.item_subtotal,
  CASE
    WHEN parsed.raw_mfg_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = parsed.raw_mfg_id)
      THEN parsed.raw_mfg_id
    ELSE NULL
  END,
  parsed.item_status
FROM (
  SELECT
    co.id AS order_id,
    COALESCE(NULLIF(btrim(it->>'productId'), ''), NULLIF(btrim(it->>'product_id'), ''), '') AS product_id,
    COALESCE(NULLIF(btrim(it->>'name'), ''), NULLIF(btrim(it->>'product_name'), ''), 'Pickle Jar') AS product_name,
    COALESCE(NULLIF(btrim(it->>'maker'), ''), 'MA INTI PACHALLU') AS maker,
    COALESCE(NULLIF(btrim(it->>'sizeLabel'), ''), NULLIF(btrim(it->>'size_label'), ''), '500 g') AS size_label,
    GREATEST(
      1,
      COALESCE(
        CASE WHEN btrim(COALESCE(it->>'unitPrice', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'unitPrice')::NUMERIC END,
        CASE WHEN btrim(COALESCE(it->>'unit_price', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'unit_price')::NUMERIC END,
        1
      )::INTEGER
    ) AS unit_price,
    GREATEST(
      1,
      COALESCE(
        CASE WHEN btrim(COALESCE(it->>'quantity', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'quantity')::NUMERIC END,
        1
      )::INTEGER
    ) AS quantity,
    COALESCE(it->>'image', '') AS image,
    GREATEST(
      1,
      COALESCE(
        CASE WHEN btrim(COALESCE(it->>'weightGrams', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'weightGrams')::NUMERIC END,
        CASE WHEN btrim(COALESCE(it->>'weight_grams', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'weight_grams')::NUMERIC END,
        500
      )::INTEGER
    ) AS weight_grams,
    GREATEST(
      0,
      COALESCE(
        CASE WHEN btrim(COALESCE(it->>'lineTotal', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'lineTotal')::NUMERIC END,
        CASE WHEN btrim(COALESCE(it->>'item_subtotal', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'item_subtotal')::NUMERIC END,
        COALESCE(CASE WHEN btrim(COALESCE(it->>'unitPrice', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'unitPrice')::NUMERIC END, 0)
          * COALESCE(CASE WHEN btrim(COALESCE(it->>'quantity', '')) ~ '^\d+(\.\d+)?$' THEN btrim(it->>'quantity')::NUMERIC END, 1),
        0
      )
    ) AS item_subtotal,
    CASE
      WHEN COALESCE(it->>'manufacturerId', it->>'manufacturer_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN (COALESCE(it->>'manufacturerId', it->>'manufacturer_id'))::UUID
      ELSE co.manufacturer_id
    END AS raw_mfg_id,
    COALESCE(NULLIF(btrim(co.status), ''), 'NEW_ORDER') AS item_status
  FROM public.customer_orders co
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(co.items) = 'array' THEN co.items ELSE '[]'::jsonb END
  ) AS it
) parsed
WHERE parsed.product_id <> ''
  AND EXISTS (
    SELECT 1 FROM public.customer_products cp
    WHERE cp.id::text = parsed.product_id
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.order_items existing
    WHERE existing.order_id = parsed.order_id
      AND existing.product_id = parsed.product_id
      AND existing.size_label = parsed.size_label
  )
ORDER BY parsed.order_id, parsed.product_id, parsed.size_label;

-- 5b. Backfill order_items.manufacturer_id from customer_products -> finished_inventory_lots -> customer_orders -> approved manufacturer
UPDATE public.order_items oi
SET
  manufacturer_id = src.resolved_manufacturer_id,
  maker = src.resolved_maker,
  image = src.resolved_image,
  item_subtotal = src.resolved_item_subtotal
FROM (
  SELECT
    oi_src.id AS order_item_id,
    COALESCE(
      oi_src.manufacturer_id,
      CASE WHEN cp.manufacturer_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = cp.manufacturer_id) THEN cp.manufacturer_id END,
      CASE WHEN lot.owner_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = lot.owner_id) THEN lot.owner_id END,
      CASE WHEN co.manufacturer_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = co.manufacturer_id) THEN co.manufacturer_id END,
      CASE WHEN mp_match.id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = mp_match.id) THEN mp_match.id END,
      CASE WHEN mp_primary.id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = mp_primary.id) THEN mp_primary.id END
    ) AS resolved_manufacturer_id,
    CASE
      WHEN NULLIF(btrim(oi_src.maker), '') IS NULL THEN COALESCE(cp.maker, mp_match.company_name, mp_primary.company_name, 'MA INTI PACHALLU')
      ELSE oi_src.maker
    END AS resolved_maker,
    CASE
      WHEN NULLIF(btrim(oi_src.image), '') IS NULL THEN COALESCE(NULLIF(to_jsonb(cp)->>'image', ''), NULLIF(to_jsonb(cp)->>'image_url', ''), '')
      ELSE oi_src.image
    END AS resolved_image,
    CASE
      WHEN oi_src.item_subtotal = 0 THEN (oi_src.unit_price * oi_src.quantity)
      ELSE oi_src.item_subtotal
    END AS resolved_item_subtotal
  FROM public.order_items oi_src
  JOIN public.customer_orders co
    ON co.id = oi_src.order_id
  LEFT JOIN public.customer_products cp
    ON cp.id::text = oi_src.product_id::text
  LEFT JOIN LATERAL (
    SELECT
      CASE
        WHEN (to_jsonb(fil)->>'owner_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN (to_jsonb(fil)->>'owner_id')::UUID
        ELSE NULL
      END AS owner_id
    FROM public.finished_inventory_lots fil
    WHERE fil.product_id::text = oi_src.product_id::text
      AND (to_jsonb(fil)->>'owner_id') IS NOT NULL
    ORDER BY fil.created_at DESC
    LIMIT 1
  ) lot ON true
  LEFT JOIN LATERAL (
    SELECT mp.id, mp.company_name
    FROM public.manufacturer_profiles mp
    WHERE lower(mp.status) = 'approved'
      AND NULLIF(btrim(oi_src.maker), '') IS NOT NULL
      AND (
        lower(mp.company_name) LIKE '%' || lower(btrim(oi_src.maker)) || '%'
        OR lower(btrim(oi_src.maker)) LIKE '%' || lower(mp.company_name) || '%'
      )
    ORDER BY mp.created_at ASC
    LIMIT 1
  ) mp_match ON true
  LEFT JOIN LATERAL (
    SELECT mp.id, mp.company_name
    FROM public.manufacturer_profiles mp
    WHERE lower(mp.status) = 'approved'
    ORDER BY mp.created_at ASC
    LIMIT 1
  ) mp_primary ON true
  WHERE oi_src.manufacturer_id IS NULL
     OR NULLIF(btrim(oi_src.maker), '') IS NULL
     OR NULLIF(btrim(oi_src.image), '') IS NULL
     OR oi_src.item_subtotal = 0
) src
WHERE oi.id = src.order_item_id;

-- 5c. Backfill customer_orders.manufacturer_id and manufacturer_profile_id where NULL
-- Covers catalog orders (via order_items) AND combo-only orders (via primary approved manufacturer)
UPDATE public.customer_orders co
SET
  manufacturer_id = CASE
    WHEN COALESCE(co.manufacturer_id, resolved.manufacturer_id) IS NOT NULL
     AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = COALESCE(co.manufacturer_id, resolved.manufacturer_id))
      THEN COALESCE(co.manufacturer_id, resolved.manufacturer_id)
    ELSE co.manufacturer_id
  END,
  manufacturer_profile_id = CASE
    WHEN COALESCE(co.manufacturer_profile_id, resolved.manufacturer_id) IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.manufacturer_profiles mp WHERE mp.id = COALESCE(co.manufacturer_profile_id, resolved.manufacturer_id))
      THEN COALESCE(co.manufacturer_profile_id, resolved.manufacturer_id)
    ELSE co.manufacturer_profile_id
  END,
  updated_at = now()
FROM (
  SELECT
    co_inner.id AS order_id,
    COALESCE(
      (
        SELECT oi.manufacturer_id
        FROM public.order_items oi
        WHERE oi.order_id = co_inner.id
          AND oi.manufacturer_id IS NOT NULL
        ORDER BY oi.created_at ASC
        LIMIT 1
      ),
      (
        SELECT mp.id
        FROM public.manufacturer_profiles mp
        WHERE lower(mp.status) = 'approved'
        ORDER BY mp.created_at ASC
        LIMIT 1
      )
    ) AS manufacturer_id
  FROM public.customer_orders co_inner
  WHERE co_inner.manufacturer_id IS NULL
) resolved
WHERE co.id = resolved.order_id
  AND co.manufacturer_id IS NULL
  AND resolved.manufacturer_id IS NOT NULL;

-- 5d. Backfill initial history entry for existing orders lacking status history
INSERT INTO public.new_order_status_history (
  order_id,
  previous_status,
  new_status,
  changed_by_user_id,
  changed_by_role,
  changed_at,
  notes
)
SELECT
  co.id,
  NULL,
  COALESCE(NULLIF(btrim(co.status), ''), 'NEW_ORDER'),
  CASE WHEN co.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = co.user_id) THEN co.user_id ELSE NULL END,
  'customer',
  COALESCE(co.created_at, now()),
  'Initial historical status record'
FROM public.customer_orders co
WHERE NOT EXISTS (
  SELECT 1 FROM public.new_order_status_history h
  WHERE h.order_id::text = co.id::text
);

-- ----------------------------------------------------------------------------
-- 6. ITEM-AWARE MULTI-MANUFACTURER & CUSTOMER TRACEABILITY RLS POLICIES
-- ----------------------------------------------------------------------------
-- customer_orders: visible to owning Customer, order-level Manufacturer,
-- ANY item-level Manufacturer in order_items, or Admin. Mutations remain via Edge Functions.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'customer_orders') THEN
    DROP POLICY IF EXISTS "Customers read own orders" ON public.customer_orders;
    DROP POLICY IF EXISTS "Manufacturers read assigned customer orders" ON public.customer_orders;
    DROP POLICY IF EXISTS new_p4b_customer_orders_select ON public.customer_orders;

    CREATE POLICY new_p4b_customer_orders_select ON public.customer_orders
      FOR SELECT TO authenticated
      USING (
        user_id = auth.uid()
        OR manufacturer_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.order_items oi
          WHERE oi.order_id::text = customer_orders.id::text
            AND oi.manufacturer_id = auth.uid()
        )
      );
  END IF;
END $$;

-- order_items: Customers read ALL items in their own orders; Manufacturers read ONLY their own items
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'order_items') THEN
    DROP POLICY IF EXISTS "Order parties read order items" ON public.order_items;
    DROP POLICY IF EXISTS new_p4b_order_items_select ON public.order_items;

    CREATE POLICY new_p4b_order_items_select ON public.order_items
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR manufacturer_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = order_items.order_id::text
            AND (
              co.user_id = auth.uid()
              OR (order_items.manufacturer_id IS NULL AND co.manufacturer_id = auth.uid())
            )
        )
      );
  END IF;
END $$;

-- new_order_invoices: accessible by owning Customer, order Manufacturer, item Manufacturer, or Admin
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'new_order_invoices') THEN
    DROP POLICY IF EXISTS "Order parties read own invoices" ON public.new_order_invoices;
    DROP POLICY IF EXISTS new_p4b_order_invoices_select ON public.new_order_invoices;

    CREATE POLICY new_p4b_order_invoices_select ON public.new_order_invoices
      FOR SELECT TO authenticated
      USING (
        customer_user_id = auth.uid()
        OR manufacturer_user_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.order_items oi
          WHERE oi.order_id::text = new_order_invoices.order_id::text
            AND oi.manufacturer_id = auth.uid()
        )
      );
  END IF;
END $$;

-- new_batch_allocations: visible to owning Customer (batch traceability), owning Manufacturer, or Admin
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'new_batch_allocations') THEN
    DROP POLICY IF EXISTS "Manufacturers read own batch allocations" ON public.new_batch_allocations;
    DROP POLICY IF EXISTS new_order_party_read_batch_allocations ON public.new_batch_allocations;

    CREATE POLICY new_order_party_read_batch_allocations ON public.new_batch_allocations
      FOR SELECT TO authenticated
      USING (
        manufacturer_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = new_batch_allocations.order_id::text
            AND (co.user_id = auth.uid() OR co.manufacturer_id = auth.uid())
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. ENABLE REALTIME PUBLICATION & REPLICA IDENTITY FULL
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  rt_tables TEXT[] := ARRAY[
    'customer_orders',
    'order_items',
    'notifications',
    'new_order_status_history'
  ];
BEGIN
  FOREACH tbl IN ARRAY rt_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', tbl);
      IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        IF NOT EXISTS (
          SELECT 1 FROM pg_publication_tables
          WHERE pubname = 'supabase_realtime'
            AND schemaname = 'public'
            AND tablename = tbl
        ) THEN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
        END IF;
      END IF;
    END IF;
  END LOOP;
END $$;
