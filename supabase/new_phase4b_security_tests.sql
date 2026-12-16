-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4B Security Verification Suite (READ-ONLY)
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Strictly READ-ONLY security assertion script. Run in Supabase SQL Editor
-- after applying:
--   1. new_phase4b_rls_hardening.sql
--   2. new_phase4b_function_security.sql
--   3. new_phase4b_storage_security.sql
--   4. new_phase4b_realtime_security.sql
-- Every check returns `PASS` or `FAIL` with exact offending object names.
-- ============================================================================

-- 1. Check: ZERO `USING (true)` or `WITH CHECK (true)` WRITE policies remain in `public`
SELECT
  '1_no_permissive_true_write_policies' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(tablename || '::' || policyname, ', '), 'none') AS details
FROM pg_policies
WHERE schemaname = 'public'
  AND cmd IN ('ALL', 'INSERT', 'UPDATE', 'DELETE')
  AND (
    lower(COALESCE(qual, '')) = 'true'
    OR lower(COALESCE(with_check, '')) = 'true'
  );

-- 2. Check: ZERO `anon` write grants (`INSERT`, `UPDATE`, `DELETE`) remain in `public`
SELECT
  '2_no_anon_table_writes' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(DISTINCT table_name, ', '), 'none') AS details
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'anon'
  AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE');

-- 3. Check: ZERO `authenticated` direct write grants on payment / order / catalog tables
SELECT
  '3_no_client_writes_on_orders_payments_catalog' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(DISTINCT table_name || ':' || privilege_type, ', '), 'none') AS details
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee = 'authenticated'
  AND table_name IN (
    'customer_products',
    'customer_orders',
    'order_items',
    'new_order_invoices',
    'new_supplier_payment_requests',
    'new_supplier_payment_history',
    'admin_users'
  )
  AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE');

-- 4. Check: `confirm_razorpay_order_payment` and internal stock/DDL RPCs are NOT executable by PUBLIC/anon/authenticated
SELECT
  '4_server_only_rpcs_locked_to_service_role' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(DISTINCT routine_name || ':' || grantee, ', '), 'none') AS details
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  AND routine_name IN (
    'confirm_razorpay_order_payment',
    'new_reserve_order_stock_fefo',
    'new_finalize_order_stock',
    'new_release_order_stock',
    'new_allocate_fifo_preservation_batches',
    'new_mark_fifo_allocations_dispatched',
    'new_restore_fifo_allocations_on_cancel',
    'consume_shop_inventory_fefo',
    'new_add_fk_not_valid',
    'new_add_check_not_valid',
    'new_create_index_if_cols_exist',
    'new_harden_customer_table',
    'new_harden_table_base'
  );

-- 5. Check: ALL `SECURITY DEFINER` functions in `public` have `search_path` pinned
SELECT
  '5_all_secdef_functions_pin_search_path' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(p.proname, ', '), 'none') AS details
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.prosecdef = true
  AND (
    p.proconfig IS NULL
    OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) cfg WHERE cfg LIKE 'search_path=%')
  );

-- 6. Check: Private Storage buckets have `public = false` and size/MIME restrictions set
SELECT
  '6_private_storage_buckets_hardened' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(id, ', '), 'none') AS details
FROM storage.buckets
WHERE id IN (
  'customer-uploads',
  'manufacturer-documents',
  'supplier-documents',
  'business-chat-attachments',
  'notebook-digitization-pdfs',
  'fpo-marketplace-media'
)
  AND (public = true OR file_size_limit IS NULL OR allowed_mime_types IS NULL);

-- 7. Check: ALL `supabase_realtime` published tables have RLS enabled
SELECT
  '7_all_realtime_tables_have_rls' AS check_name,
  CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS violation_count,
  COALESCE(string_agg(pt.tablename, ', '), 'none') AS details
FROM pg_publication_tables pt
JOIN pg_class cl ON cl.relname = pt.tablename
JOIN pg_namespace ns ON ns.oid = cl.relnamespace AND ns.nspname = pt.schemaname
WHERE pt.pubname = 'supabase_realtime'
  AND pt.schemaname = 'public'
  AND NOT cl.relrowsecurity;

-- 8. Check: Critical Security Triggers are present and active
SELECT
  '8_security_guard_triggers_present' AS check_name,
  CASE WHEN count(*) >= 4 THEN 'PASS' ELSE 'FAIL' END AS status,
  count(*) AS active_guard_count,
  COALESCE(string_agg(cl.relname || '.' || t.tgname, ', '), 'none') AS details
FROM pg_trigger t
JOIN pg_class cl ON cl.oid = t.tgrelid
JOIN pg_namespace ns ON ns.oid = cl.relnamespace
WHERE ns.nspname = 'public'
  AND NOT t.tgisinternal
  AND t.tgenabled <> 'D'
  AND t.tgname IN (
    'trg_new_guard_customer_orders_integrity',
    'trg_new_guard_b2b_payment_integrity',
    'trg_new_guard_supplier_profile_verification',
    'trg_guard_manufacturer_profile_status',
    'trg_new_guard_approved_recipe_immutability',
    'trg_prevent_non_admin_role_change'
  );
