-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4A Post-Migration Validation (READ-ONLY)
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Strictly READ-ONLY verification suite. Run after applying:
--   1. new_phase4a_schema_integrity.sql
--   2. new_phase4a_database_constraints.sql
--   3. new_phase4a_database_indexes.sql
-- Confirms zero data loss, checks orphan counts, verifies invoice reconciliation,
-- validates constraint presence, and confirms RLS enablement across tables.
-- ============================================================================

-- 1. Core Data Preservation Verification (Must preserve all existing records)
SELECT 'customer_products' AS dataset, count(*) AS row_count FROM public.customer_products
UNION ALL
SELECT 'product_images', count(*) FROM public.product_images
UNION ALL
SELECT 'categories', count(*) FROM public.categories
UNION ALL
SELECT 'customer_orders', count(*) FROM public.customer_orders
UNION ALL
SELECT 'order_items', count(*) FROM public.order_items
UNION ALL
SELECT 'new_order_invoices', count(*) FROM public.new_order_invoices
UNION ALL
SELECT 'customer_profiles', count(*) FROM public.customer_profiles
UNION ALL
SELECT 'supplier_profiles', count(*) FROM public.supplier_profiles
UNION ALL
SELECT 'manufacturer_profiles', count(*) FROM public.manufacturer_profiles
UNION ALL
SELECT 'manufacturer_documents', count(*) FROM public.manufacturer_documents
UNION ALL
SELECT 'manufacturer_recipes', count(*) FROM public.manufacturer_recipes
UNION ALL
SELECT 'manufacturer_recipe_versions', count(*) FROM public.manufacturer_recipe_versions
UNION ALL
SELECT 'new_production_batches', count(*) FROM public.new_production_batches
UNION ALL
SELECT 'new_preservation_records', count(*) FROM public.new_preservation_records
UNION ALL
SELECT 'new_supplier_payment_requests', count(*) FROM public.new_supplier_payment_requests
UNION ALL
SELECT 'new_supplier_payment_history', count(*) FROM public.new_supplier_payment_history
UNION ALL
SELECT 'platform_user_roles', count(*) FROM public.platform_user_roles
ORDER BY dataset;

-- 2. Invoice Reconciliation Health Check (`new_order_invoices`)
SELECT
  count(*) AS total_invoices,
  count(*) FILTER (WHERE order_number IS NULL OR btrim(order_number) = '') AS missing_order_number,
  count(*) FILTER (WHERE customer_user_id IS NULL) AS missing_customer_user_id,
  count(*) FILTER (WHERE customer_id IS DISTINCT FROM customer_user_id) AS customer_id_drift,
  count(*) FILTER (WHERE manufacturer_id IS DISTINCT FROM manufacturer_user_id) AS manufacturer_id_drift,
  count(*) FILTER (WHERE invoice_snapshot IS NULL AND items_snapshot = '[]'::jsonb) AS missing_snapshot_data
FROM public.new_order_invoices;

-- 3. Orphan Record Audit Across Key Foreign-Key Relationships
SELECT 'order_items -> customer_orders' AS relationship, count(*) AS orphan_count
FROM public.order_items oi
LEFT JOIN public.customer_orders co ON co.id = oi.order_id
WHERE oi.order_id IS NOT NULL AND co.id IS NULL
UNION ALL
SELECT 'order_items -> customer_products', count(*)
FROM public.order_items oi
LEFT JOIN public.customer_products cp ON cp.id = oi.product_id
WHERE oi.product_id IS NOT NULL AND cp.id IS NULL
UNION ALL
SELECT 'new_order_invoices -> customer_orders', count(*)
FROM public.new_order_invoices inv
LEFT JOIN public.customer_orders co ON co.id = inv.order_id
WHERE inv.order_id IS NOT NULL AND co.id IS NULL
UNION ALL
SELECT 'customer_returns -> customer_orders', count(*)
FROM public.customer_returns cr
LEFT JOIN public.customer_orders co ON co.id = cr.order_id
WHERE cr.order_id IS NOT NULL AND co.id IS NULL
UNION ALL
SELECT 'new_business_messages -> new_business_conversations', count(*)
FROM public.new_business_messages m
LEFT JOIN public.new_business_conversations c ON c.id = m.conversation_id
WHERE m.conversation_id IS NOT NULL AND c.id IS NULL
UNION ALL
SELECT 'manufacturer_recipe_versions -> manufacturer_recipes', count(*)
FROM public.manufacturer_recipe_versions v
LEFT JOIN public.manufacturer_recipes r ON r.id = v.recipe_uuid
WHERE v.recipe_uuid IS NOT NULL AND r.id IS NULL
UNION ALL
SELECT 'new_supplier_payment_requests -> purchase_orders', count(*)
FROM public.new_supplier_payment_requests pr
LEFT JOIN public.purchase_orders po ON po.id = pr.purchase_order_id
WHERE pr.purchase_order_id IS NOT NULL AND po.id IS NULL
ORDER BY relationship;

-- 4. Duplicate Check on Uniqueness Candidates
SELECT 'notifications.event_key duplicates' AS check_name, count(*) AS duplicate_groups
FROM (
  SELECT event_key FROM public.notifications
  WHERE event_key IS NOT NULL
  GROUP BY event_key HAVING count(*) > 1
) x
UNION ALL
SELECT 'platform_user_roles (user_id, role_id) duplicates', count(*)
FROM (
  SELECT user_id, role_id FROM public.platform_user_roles
  GROUP BY user_id, role_id HAVING count(*) > 1
) y;

-- 5. Verify Phase 4A Constraints, Triggers, and Indexes Presence
SELECT
  cl.relname AS table_name,
  con.conname AS constraint_name,
  CASE con.contype WHEN 'f' THEN 'FOREIGN KEY' WHEN 'c' THEN 'CHECK' WHEN 'u' THEN 'UNIQUE' END AS kind,
  con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class cl ON cl.oid = con.conrelid
JOIN pg_namespace ns ON ns.oid = cl.relnamespace
WHERE ns.nspname = 'public'
  AND (con.conname LIKE 'fk_new_p4a_%' OR con.conname LIKE 'chk_new_p4a_%')
ORDER BY cl.relname, con.conname;

SELECT
  tablename AS table_name,
  indexname AS index_name
FROM pg_indexes
WHERE schemaname = 'public'
  AND (indexname LIKE 'idx_new_p4a_%' OR indexname LIKE 'uq_new_p4a_%')
ORDER BY tablename, indexname;

SELECT
  cl.relname AS table_name,
  t.tgname AS trigger_name
FROM pg_trigger t
JOIN pg_class cl ON cl.oid = t.tgrelid
JOIN pg_namespace ns ON ns.oid = cl.relnamespace
WHERE ns.nspname = 'public'
  AND NOT t.tgisinternal
  AND (t.tgname LIKE 'trg_new_%')
ORDER BY cl.relname, t.tgname;

-- 6. Identify Any Public Tables Still Without RLS Enabled
SELECT t.tablename AS rls_disabled_table
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.schemaname
WHERE t.schemaname = 'public'
  AND NOT c.relrowsecurity
ORDER BY t.tablename;
