-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 8 Read-Only Operational Monitoring SQL
-- Target Project: wdkfukbblmdvkljkbiad (Supabase PostgreSQL)
--
-- STRICTLY READ-ONLY DIAGNOSTIC QUERIES.
-- Contains ZERO INSERT, UPDATE, DELETE, DROP, TRUNCATE, or ALTER statements.
-- Safe to run periodically in Supabase SQL Editor for health, security,
-- payment integrity, performance, and business workflow monitoring.
-- ============================================================================

-- 1. POSTGRESQL CONNECTION & STORAGE HEALTH
SELECT
  current_database() AS database_name,
  pg_size_pretty(pg_database_size(current_database())) AS database_size,
  (SELECT count(*) FROM pg_stat_activity) AS active_connections,
  (SELECT setting::int FROM pg_settings WHERE name = 'max_connections') AS max_connections;

-- 2. TOP 20 LARGEST PUBLIC TABLES & DEAD TUPLE HEALTH (BLOAT CHECK)
SELECT
  relname AS table_name,
  pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
  n_live_tup AS live_rows,
  n_dead_tup AS dead_rows,
  last_autovacuum,
  last_autoanalyze
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(relid) DESC
LIMIT 20;

-- 3. INDEX USAGE EFFICIENCY (DETECT UNUSED OR SEQUENTIAL-HEAVY TABLES)
SELECT
  relname AS table_name,
  seq_scan,
  idx_scan,
  CASE
    WHEN (seq_scan + idx_scan) = 0 THEN 100.0
    ELSE round((idx_scan::numeric / (seq_scan + idx_scan)) * 100, 2)
  END AS index_usage_pct
FROM pg_stat_user_tables
WHERE schemaname = 'public'
  AND n_live_tup > 100
ORDER BY seq_scan DESC
LIMIT 20;

-- 4. SECURITY MONITORING: VERIFY RLS ENABLED ACROSS ALL PUBLIC TABLES
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relrowsecurity ASC, c.relname ASC;

-- 5. SECURITY MONITORING: DETECT ANY OVERPERMISSIVE USING (true) WRITE POLICIES
SELECT
  tablename,
  policyname,
  cmd,
  roles,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND cmd IN ('ALL', 'INSERT', 'UPDATE', 'DELETE')
  AND (
    coalesce(qual, '') ILIKE '%true%'
    OR coalesce(with_check, '') ILIKE '%true%'
  )
ORDER BY tablename, policyname;

-- 6. SECURITY MONITORING: VERIFY PRIVILEGED RPC EXECUTE GRANTS
SELECT
  p.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS args,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'confirm_razorpay_order_payment',
    'allocate_finished_stock_fifo',
    'deduct_batch_stock_atomic'
  )
ORDER BY p.proname;

-- 7. RAZORPAY PAYMENT INTEGRITY RECONCILIATION (CUSTOMER ORDERS)
SELECT
  count(*) FILTER (WHERE upper(coalesce(payment_status, '')) IN ('PAID', 'SUCCESS') AND coalesce(razorpay_payment_id, '') = '') AS paid_missing_rzp_id,
  count(*) FILTER (WHERE upper(coalesce(payment_status, '')) = 'PENDING' AND created_at < now() - interval '2 hours') AS stale_pending_orders_2h,
  count(*) FILTER (WHERE upper(coalesce(payment_status, '')) = 'FAILED') AS failed_payment_orders,
  count(*) FILTER (WHERE upper(coalesce(payment_status, '')) IN ('PAID', 'SUCCESS')) AS verified_paid_orders
FROM public.customer_orders;

-- 8. RAZORPAY DUPLICATE PAYMENT ID ANOMALY CHECK
SELECT
  razorpay_payment_id,
  count(*) AS order_count
FROM public.customer_orders
WHERE coalesce(razorpay_payment_id, '') <> ''
GROUP BY razorpay_payment_id
HAVING count(*) > 1;

-- 9. DATA PRESERVATION CHECK (56 PRODUCTS & ROLE QUEUES)
SELECT
  (SELECT count(*) FROM public.customer_products) AS catalog_product_count,
  (SELECT count(*) FROM public.manufacturer_profiles WHERE lower(coalesce(status, '')) = 'pending') AS pending_manufacturers,
  (SELECT count(*) FROM public.supplier_profiles WHERE lower(coalesce(verification_status, status, '')) = 'pending') AS pending_suppliers;

-- 10. STORAGE BUCKET PRIVACY & LIMITS AUDIT
SELECT
  id AS bucket_id,
  name,
  public AS is_public,
  file_size_limit,
  allowed_mime_types
FROM storage.buckets
ORDER BY id;
