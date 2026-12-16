-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4A Database Constraints & Foreign Keys SQL
-- Strictly Additive, Non-Destructive, Idempotent Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Rules strictly observed:
--   - Every new Foreign Key uses `ON DELETE RESTRICT` or `ON DELETE SET NULL`
--     (ZERO destructive `ON DELETE CASCADE`) and `NOT VALID` so existing legacy
--     records never block deployment while ALL new/updated rows are strictly
--     enforced immediately.
--   - Every new CHECK constraint uses `NOT VALID` to protect historical rows
--     while strictly guarding all future writes.
--   - Every statement is guarded by table, column, and constraint existence.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.new_add_fk_not_valid(
  p_table TEXT,
  p_column TEXT,
  p_ref_schema TEXT,
  p_ref_table TEXT,
  p_ref_column TEXT,
  p_constraint_name TEXT,
  p_on_delete TEXT DEFAULT 'RESTRICT'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_src_type TEXT;
  v_ref_type TEXT;
BEGIN
  IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
     OR COALESCE(auth.role(), '') IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'DDL helper functions are restricted to database administrators'
      USING ERRCODE = '42501';
  END IF;

  -- Verify source column and target column both exist
  SELECT udt_name INTO v_src_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = p_table AND column_name = p_column;

  SELECT udt_name INTO v_ref_type
  FROM information_schema.columns
  WHERE table_schema = p_ref_schema AND table_name = p_ref_table AND column_name = p_ref_column;

  IF v_src_type IS NULL OR v_ref_type IS NULL THEN
    RETURN;
  END IF;

  -- Only attach FK when data types match cleanly (avoids text/uuid mismatch crashes)
  IF v_src_type <> v_ref_type THEN
    RETURN;
  END IF;

  -- Skip if constraint already exists
  IF EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    WHERE ns.nspname = 'public' AND cl.relname = p_table AND con.conname = p_constraint_name
  ) THEN
    RETURN;
  END IF;

  -- Require target column to be covered by a primary key or unique constraint
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class cl ON cl.oid = i.indrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    JOIN pg_attribute a ON a.attrelid = cl.oid AND a.attnum = ANY(i.indkey)
    WHERE ns.nspname = p_ref_schema
      AND cl.relname = p_ref_table
      AND (i.indisunique OR i.indisprimary)
      AND array_length(i.indkey, 1) = 1
      AND a.attname = p_ref_column
  ) THEN
    RETURN;
  END IF;

  EXECUTE format(
    'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.%I (%I) ON DELETE %s NOT VALID;',
    p_table,
    p_constraint_name,
    p_column,
    p_ref_schema,
    p_ref_table,
    p_ref_column,
    p_on_delete
  );
END;
$$;

REVOKE ALL ON FUNCTION public.new_add_fk_not_valid(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.new_add_fk_not_valid(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.new_add_check_not_valid(
  p_table TEXT,
  p_required_columns TEXT[],
  p_constraint_name TEXT,
  p_expression TEXT
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_col TEXT;
BEGIN
  IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
     OR COALESCE(auth.role(), '') IN ('authenticated', 'anon') THEN
    RAISE EXCEPTION 'DDL helper functions are restricted to database administrators'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = p_table
  ) THEN
    RETURN;
  END IF;

  FOREACH v_col IN ARRAY p_required_columns LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = p_table AND column_name = v_col
    ) THEN
      RETURN;
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    WHERE ns.nspname = 'public' AND cl.relname = p_table AND con.conname = p_constraint_name
  ) THEN
    RETURN;
  END IF;

  EXECUTE format(
    'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s) NOT VALID;',
    p_table,
    p_constraint_name,
    p_expression
  );
END;
$$;

REVOKE ALL ON FUNCTION public.new_add_check_not_valid(TEXT, TEXT[], TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.new_add_check_not_valid(TEXT, TEXT[], TEXT, TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 1. MISSING FOREIGN KEYS (NOT VALID, NON-DESTRUCTIVE ON DELETE)
-- ----------------------------------------------------------------------------

-- Customer Role FKs
SELECT public.new_add_fk_not_valid('order_items', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_order_items_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('customer_cart_items', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_cart_items_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('customer_wishlist', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_wishlist_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('customer_returns', 'order_id', 'public', 'customer_orders', 'id', 'fk_new_p4a_returns_order', 'RESTRICT');
SELECT public.new_add_fk_not_valid('customer_complaints', 'order_id', 'public', 'customer_orders', 'id', 'fk_new_p4a_complaints_order', 'SET NULL');
SELECT public.new_add_fk_not_valid('new_order_stock_reservations', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_stock_res_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('new_batch_allocations', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_batch_alloc_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('new_order_invoices', 'customer_id', 'auth', 'users', 'id', 'fk_new_p4a_invoices_customer_id', 'SET NULL');
SELECT public.new_add_fk_not_valid('new_order_invoices', 'manufacturer_id', 'auth', 'users', 'id', 'fk_new_p4a_invoices_manufacturer_id', 'SET NULL');

-- Manufacturer Retained Feature FKs (Recipes, Batches, Open Requests)
SELECT public.new_add_fk_not_valid('manufacturer_recipes', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_mfg_recipes_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('manufacturer_batch_recipe_snapshots', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_batch_snap_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('manufacturer_batch_recipe_snapshots', 'recipe_id', 'public', 'manufacturer_recipes', 'recipe_id', 'fk_new_p4a_batch_snap_recipe', 'RESTRICT');
SELECT public.new_add_fk_not_valid('new_production_batches', 'product_id', 'public', 'customer_products', 'id', 'fk_new_p4a_prod_batches_product', 'RESTRICT');
SELECT public.new_add_fk_not_valid('manufacturer_open_requests', 'manufacturer_user_id', 'auth', 'users', 'id', 'fk_new_p4a_open_req_mfg_user', 'RESTRICT');
SELECT public.new_add_fk_not_valid('manufacturer_open_request_responses', 'supplier_user_id', 'auth', 'users', 'id', 'fk_new_p4a_open_resp_sup_user', 'RESTRICT');

-- Shared Services (Business Chat & Quotations) FKs
SELECT public.new_add_fk_not_valid('new_business_messages', 'conversation_id', 'public', 'new_business_conversations', 'id', 'fk_new_p4a_chat_msg_conv', 'RESTRICT');
SELECT public.new_add_fk_not_valid('new_business_chat_quotations', 'linked_purchase_order_id', 'public', 'purchase_orders', 'id', 'fk_new_p4a_chat_quot_po', 'SET NULL');

-- Admin & Role Governance FKs
SELECT public.new_add_fk_not_valid('platform_user_roles', 'user_id', 'auth', 'users', 'id', 'fk_new_p4a_platform_user_roles_user', 'RESTRICT');
SELECT public.new_add_fk_not_valid('platform_user_roles', 'role_id', 'public', 'platform_roles', 'id', 'fk_new_p4a_platform_user_roles_role', 'RESTRICT');

-- ----------------------------------------------------------------------------
-- 2. DATA INTEGRITY CHECK CONSTRAINTS (NOT VALID — ENFORCED ON ALL NEW WRITES)
-- ----------------------------------------------------------------------------

-- Customer Orders & Line Items
SELECT public.new_add_check_not_valid('customer_orders', ARRAY['subtotal'], 'chk_new_p4a_orders_subtotal_nonneg', 'subtotal >= 0');
SELECT public.new_add_check_not_valid('customer_orders', ARRAY['delivery_charge'], 'chk_new_p4a_orders_delivery_nonneg', 'delivery_charge >= 0');
SELECT public.new_add_check_not_valid('order_items', ARRAY['quantity'], 'chk_new_p4a_order_items_qty_pos', 'quantity > 0');
SELECT public.new_add_check_not_valid('order_items', ARRAY['unit_price'], 'chk_new_p4a_order_items_price_nonneg', 'unit_price >= 0');
SELECT public.new_add_check_not_valid('customer_cart_items', ARRAY['quantity'], 'chk_new_p4a_cart_qty_pos', 'quantity > 0');

-- Order Invoices
SELECT public.new_add_check_not_valid(
  'new_order_invoices',
  ARRAY['subtotal', 'tax_amount', 'delivery_charge', 'discount_amount', 'grand_total', 'amount_paid', 'amount_due'],
  'chk_new_p4a_invoices_amounts_nonneg',
  'subtotal >= 0 AND tax_amount >= 0 AND delivery_charge >= 0 AND discount_amount >= 0 AND grand_total >= 0 AND amount_paid >= 0 AND amount_due >= 0'
);

-- Manufacturer Recipes, Versions & Preservation
SELECT public.new_add_check_not_valid(
  'manufacturer_recipe_versions',
  ARRAY['expected_yield_kg', 'batch_size_kg', 'preparation_duration_hours'],
  'chk_new_p4a_recipe_ver_metrics_nonneg',
  'expected_yield_kg >= 0 AND batch_size_kg >= 0 AND preparation_duration_hours >= 0'
);
SELECT public.new_add_check_not_valid(
  'new_preservation_records',
  ARRAY['actual_quantity_kg'],
  'chk_new_p4a_preservation_qty_pos',
  'actual_quantity_kg > 0'
);
SELECT public.new_add_check_not_valid(
  'new_preservation_records',
  ARRAY['preservation_start_date', 'expected_completion_date'],
  'chk_new_p4a_preservation_dates_order',
  'expected_completion_date IS NULL OR expected_completion_date >= preservation_start_date'
);

-- Approved Open Requests & Supplier Responses
SELECT public.new_add_check_not_valid(
  'manufacturer_open_requests',
  ARRAY['required_quantity'],
  'chk_new_p4a_open_req_qty_pos',
  'required_quantity > 0'
);
SELECT public.new_add_check_not_valid(
  'manufacturer_open_requests',
  ARRAY['maximum_expected_price'],
  'chk_new_p4a_open_req_max_price_nonneg',
  'maximum_expected_price IS NULL OR maximum_expected_price >= 0'
);
SELECT public.new_add_check_not_valid(
  'manufacturer_open_requests',
  ARRAY['status'],
  'chk_new_p4a_open_req_status_valid',
  $$lower(status) IN ('open', 'in_progress', 'fulfilled', 'closed', 'cancelled')$$
);
SELECT public.new_add_check_not_valid(
  'manufacturer_open_request_responses',
  ARRAY['offered_quantity', 'offered_price'],
  'chk_new_p4a_open_resp_metrics_valid',
  '(offered_quantity IS NULL OR offered_quantity > 0) AND (offered_price IS NULL OR offered_price >= 0)'
);

-- Business Chat Participant Distinctness
SELECT public.new_add_check_not_valid(
  'new_business_conversations',
  ARRAY['manufacturer_user_id', 'supplier_user_id'],
  'chk_new_p4a_chat_distinct_parties',
  'manufacturer_user_id <> supplier_user_id'
);

-- ----------------------------------------------------------------------------
-- 3. SAFE UNIQUE INDEXES (GUARDED AGAINST PRE-EXISTING DUPLICATES)
-- ----------------------------------------------------------------------------
-- Prevents duplicate notification event deliveries when `event_key` is populated.
DO $$
DECLARE
  v_dup_count BIGINT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'notifications' AND column_name = 'event_key'
  ) THEN
    SELECT count(*) INTO v_dup_count FROM (
      SELECT event_key
      FROM public.notifications
      WHERE event_key IS NOT NULL
      GROUP BY event_key
      HAVING count(*) > 1
    ) d;

    IF v_dup_count = 0 THEN
      CREATE UNIQUE INDEX IF NOT EXISTS uq_new_p4a_notifications_event_key
        ON public.notifications (event_key)
        WHERE event_key IS NOT NULL;
    END IF;
  END IF;
END $$;

-- Prevents duplicate supplier responses to the same Open Request when clean.
DO $$
DECLARE
  v_dup_count BIGINT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'manufacturer_open_request_responses' AND column_name = 'request_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'manufacturer_open_request_responses' AND column_name = 'supplier_user_id'
  ) THEN
    SELECT count(*) INTO v_dup_count FROM (
      SELECT request_id, supplier_user_id
      FROM public.manufacturer_open_request_responses
      GROUP BY request_id, supplier_user_id
      HAVING count(*) > 1
    ) d;

    IF v_dup_count = 0 THEN
      CREATE UNIQUE INDEX IF NOT EXISTS uq_new_p4a_open_req_supplier_response
        ON public.manufacturer_open_request_responses (request_id, supplier_user_id);
    END IF;
  END IF;
END $$;

-- Prevents duplicate platform role assignments per (user_id, role_id) when clean.
DO $$
DECLARE
  v_dup_count BIGINT;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'platform_user_roles' AND column_name = 'user_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'platform_user_roles' AND column_name = 'role_id'
  ) THEN
    SELECT count(*) INTO v_dup_count FROM (
      SELECT user_id, role_id
      FROM public.platform_user_roles
      GROUP BY user_id, role_id
      HAVING count(*) > 1
    ) d;

    IF v_dup_count = 0 THEN
      CREATE UNIQUE INDEX IF NOT EXISTS uq_new_p4a_platform_user_roles_pair
        ON public.platform_user_roles (user_id, role_id);
    END IF;
  END IF;
END $$;
