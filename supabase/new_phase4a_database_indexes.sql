-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4A Performance & Foreign-Key Indexes SQL
-- Strictly Additive, Non-Destructive, Idempotent Migration
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Every index below is justified by verified frontend/Edge Function query
-- patterns (ownership lookups, status filters, FIFO ordering, and FK joins).
-- Every CREATE INDEX is guarded by table & column existence checks.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.new_create_index_if_cols_exist(
  p_index_name TEXT,
  p_table TEXT,
  p_required_columns TEXT[],
  p_index_expr TEXT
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

  EXECUTE format(
    'CREATE INDEX IF NOT EXISTS %I ON public.%I (%s);',
    p_index_name,
    p_table,
    p_index_expr
  );
END;
$$;

REVOKE ALL ON FUNCTION public.new_create_index_if_cols_exist(TEXT, TEXT, TEXT[], TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.new_create_index_if_cols_exist(TEXT, TEXT, TEXT[], TEXT) TO service_role;

-- ----------------------------------------------------------------------------
-- 1. CUSTOMER ROLE INDEXES
-- ----------------------------------------------------------------------------
-- Customer order history & manufacturer dispatch lookup
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_orders_user_created', 'customer_orders', ARRAY['user_id', 'created_at'], 'user_id, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_orders_mfg_status_created', 'customer_orders', ARRAY['manufacturer_id', 'status', 'created_at'], 'manufacturer_id, status, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_orders_order_number', 'customer_orders', ARRAY['order_number'], 'order_number');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_orders_razorpay_order', 'customer_orders', ARRAY['razorpay_order_id'], 'razorpay_order_id');

-- Customer invoices lookup by order_number & compatibility columns
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_invoices_order_number', 'new_order_invoices', ARRAY['order_number'], 'order_number');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_invoices_customer_id', 'new_order_invoices', ARRAY['customer_id', 'created_at'], 'customer_id, created_at DESC');

-- Customer returns, complaints, cart, wishlist, addresses, notifications
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_returns_user_created', 'customer_returns', ARRAY['user_id', 'created_at'], 'user_id, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_returns_order_id', 'customer_returns', ARRAY['order_id'], 'order_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_complaints_user_created', 'customer_complaints', ARRAY['user_id', 'created_at'], 'user_id, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_complaints_order_id', 'customer_complaints', ARRAY['order_id'], 'order_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_cart_user_product', 'customer_cart_items', ARRAY['user_id', 'product_id'], 'user_id, product_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_wishlist_user_product', 'customer_wishlist', ARRAY['user_id', 'product_id'], 'user_id, product_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_addresses_user', 'customer_addresses', ARRAY['user_id'], 'user_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_notifications_inbox', 'notifications', ARRAY['user_id', 'unread', 'created_at'], 'user_id, unread, created_at DESC');

-- ----------------------------------------------------------------------------
-- 2. SUPPLIER ROLE INDEXES
-- ----------------------------------------------------------------------------
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_supplier_profiles_ver_status', 'supplier_profiles', ARRAY['verification_status', 'created_at'], 'verification_status, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_po_supplier_status', 'purchase_orders', ARRAY['fpo_id', 'status', 'created_at'], 'fpo_id, status, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_po_mfg_status', 'purchase_orders', ARRAY['manufacturer_id', 'status', 'created_at'], 'manufacturer_id, status, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_b2b_pay_po_status', 'new_supplier_payment_requests', ARRAY['purchase_order_id', 'status'], 'purchase_order_id, status');

-- ----------------------------------------------------------------------------
-- 3. MANUFACTURER ROLE INDEXES (RETAINED APPROVED FEATURES ONLY)
-- ----------------------------------------------------------------------------
-- Recipe Management (56 pickles), Versioning, and Batch Verification
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_mfg_recipes_product', 'manufacturer_recipes', ARRAY['product_id'], 'product_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_mfg_recipe_ver_lookup', 'manufacturer_recipe_versions', ARRAY['recipe_uuid', 'status'], 'recipe_uuid, status');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_batch_snap_batch', 'manufacturer_batch_recipe_snapshots', ARRAY['batch_id'], 'batch_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_batch_snap_product', 'manufacturer_batch_recipe_snapshots', ARRAY['product_id'], 'product_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_prod_batches_product_created', 'new_production_batches', ARRAY['product_id', 'created_at'], 'product_id, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_prod_batches_owner', 'new_production_batches', ARRAY['owner_id', 'created_at'], 'owner_id, created_at DESC');

-- Preservation & FIFO Maturation Allocation
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_preservation_fifo', 'new_preservation_records', ARRAY['manufacturer_id', 'maturation_status', 'preservation_start_date'], 'manufacturer_id, maturation_status, preservation_start_date ASC');

-- Approved Open Requests & Supplier Responses
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_open_req_status_created', 'manufacturer_open_requests', ARRAY['status', 'created_at'], 'status, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_open_req_mfg_status', 'manufacturer_open_requests', ARRAY['manufacturer_user_id', 'status'], 'manufacturer_user_id, status');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_open_resp_req_status', 'manufacturer_open_request_responses', ARRAY['request_id', 'status'], 'request_id, status');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_open_resp_supplier_created', 'manufacturer_open_request_responses', ARRAY['supplier_user_id', 'created_at'], 'supplier_user_id, created_at DESC');

-- ----------------------------------------------------------------------------
-- 4. SUPER ADMIN & VERIFICATION ADMINISTRATOR INDEXES
-- ----------------------------------------------------------------------------
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_platform_user_roles_user', 'platform_user_roles', ARRAY['user_id', 'role_id'], 'user_id, role_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_platform_user_roles_role', 'platform_user_roles', ARRAY['role_id'], 'role_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_mfg_profiles_status_created', 'manufacturer_profiles', ARRAY['status', 'created_at'], 'status, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_mfg_docs_mfg_status', 'manufacturer_documents', ARRAY['manufacturer_id', 'verification_status'], 'manufacturer_id, verification_status');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_mfg_audit_mfg_created', 'manufacturer_audit_logs', ARRAY['manufacturer_id', 'created_at'], 'manufacturer_id, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_audit_logs_actor_created', 'audit_logs', ARRAY['actor_user_id', 'created_at'], 'actor_user_id, created_at DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_audit_logs_target', 'audit_logs', ARRAY['target_id'], 'target_id');

-- ----------------------------------------------------------------------------
-- 5. SHARED SERVICES INDEXES (BUSINESS CHAT & DELIVERIES)
-- ----------------------------------------------------------------------------
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_chat_msg_conv_ts', 'new_business_messages', ARRAY['conversation_id', 'timestamp'], 'conversation_id, timestamp DESC');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_chat_quot_po', 'new_business_chat_quotations', ARRAY['linked_purchase_order_id'], 'linked_purchase_order_id');
SELECT public.new_create_index_if_cols_exist('idx_new_p4a_delivery_ship_po', 'new_delivery_shipments', ARRAY['purchase_order_id'], 'purchase_order_id');
