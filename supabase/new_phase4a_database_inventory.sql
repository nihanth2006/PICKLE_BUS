-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4A Complete Database Inventory (READ-ONLY)
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Strictly READ-ONLY catalog inspection script. Modifies ZERO objects or rows.
-- Run in Supabase Dashboard -> SQL Editor (or psql) to capture live counts and
-- full per-object metadata across public, auth, and storage schemas.
-- ============================================================================

-- 1. High-level summary counts across public schema
SELECT
  (SELECT count(*) FROM information_schema.schemata
    WHERE schema_name NOT LIKE 'pg_%' AND schema_name <> 'information_schema') AS schema_count,
  (SELECT count(*) FROM pg_tables WHERE schemaname = 'public') AS public_table_count,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public') AS public_column_count,
  (SELECT count(*) FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' AND c.contype = 'p') AS primary_key_count,
  (SELECT count(*) FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' AND c.contype = 'f') AS foreign_key_count,
  (SELECT count(*) FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' AND c.contype = 'u') AS unique_constraint_count,
  (SELECT count(*) FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    WHERE n.nspname = 'public' AND c.contype = 'c') AS check_constraint_count,
  (SELECT count(*) FROM pg_indexes WHERE schemaname = 'public') AS public_index_count,
  (SELECT count(*) FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public') AS public_function_count,
  (SELECT count(*) FROM pg_trigger t
    JOIN pg_class cl ON cl.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    WHERE n.nspname = 'public' AND NOT t.tgisinternal) AS public_trigger_count,
  (SELECT count(*) FROM pg_class cl
    JOIN pg_namespace n ON n.oid = cl.relnamespace
    WHERE n.nspname = 'public' AND cl.relkind = 'r' AND cl.relrowsecurity) AS rls_enabled_table_count,
  (SELECT count(*) FROM pg_policies WHERE schemaname = 'public') AS rls_policy_count;

-- 2. Complete table inventory (columns, FKs, indexes, RLS, policy count)
SELECT
  t.tablename AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced,
  (SELECT count(*) FROM information_schema.columns col
    WHERE col.table_schema = 'public' AND col.table_name = t.tablename) AS column_count,
  (SELECT count(*) FROM pg_constraint con
    WHERE con.conrelid = c.oid AND con.contype = 'p') AS pk_count,
  (SELECT count(*) FROM pg_constraint con
    WHERE con.conrelid = c.oid AND con.contype = 'f') AS fk_count,
  (SELECT count(*) FROM pg_constraint con
    WHERE con.conrelid = c.oid AND con.contype = 'u') AS unique_count,
  (SELECT count(*) FROM pg_constraint con
    WHERE con.conrelid = c.oid AND con.contype = 'c') AS check_count,
  (SELECT count(*) FROM pg_indexes ix
    WHERE ix.schemaname = 'public' AND ix.tablename = t.tablename) AS index_count,
  (SELECT count(*) FROM pg_policies pol
    WHERE pol.schemaname = 'public' AND pol.tablename = t.tablename) AS policy_count
FROM pg_tables t
JOIN pg_class c ON c.relname = t.tablename
JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = t.schemaname
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

-- 3. Complete column, data type, nullability, and default inventory
SELECT
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

-- 4. Complete foreign-key relationship inventory (including validation state)
SELECT
  con.conname AS constraint_name,
  src.relname AS source_table,
  pg_get_constraintdef(con.oid) AS definition,
  con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class src ON src.oid = con.conrelid
JOIN pg_namespace n ON n.oid = src.relnamespace
WHERE n.nspname = 'public' AND con.contype = 'f'
ORDER BY src.relname, con.conname;

-- 5. Complete unique and check constraints inventory
SELECT
  src.relname AS table_name,
  con.conname AS constraint_name,
  CASE con.contype WHEN 'u' THEN 'UNIQUE' WHEN 'c' THEN 'CHECK' END AS constraint_type,
  pg_get_constraintdef(con.oid) AS definition,
  con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class src ON src.oid = con.conrelid
JOIN pg_namespace n ON n.oid = src.relnamespace
WHERE n.nspname = 'public' AND con.contype IN ('u', 'c')
ORDER BY src.relname, con.contype, con.conname;

-- 6. Complete index inventory
SELECT
  tablename AS table_name,
  indexname AS index_name,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;

-- 7. Functions and triggers inventory
SELECT
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  p.prosecdef AS security_definer,
  p.proconfig AS function_config
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
ORDER BY p.proname;

SELECT
  cl.relname AS table_name,
  t.tgname AS trigger_name,
  pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger t
JOIN pg_class cl ON cl.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = cl.relnamespace
WHERE n.nspname = 'public' AND NOT t.tgisinternal
ORDER BY cl.relname, t.tgname;

-- 8. RLS policies and GRANT privileges inventory
SELECT
  tablename AS table_name,
  policyname AS policy_name,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

SELECT
  table_name,
  grantee,
  string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated', 'service_role')
GROUP BY table_name, grantee
ORDER BY table_name, grantee;

-- 9. Storage buckets & Storage RLS policies
SELECT id, name, public, file_size_limit, allowed_mime_types, created_at
FROM storage.buckets
ORDER BY id;

SELECT policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY policyname;

-- 10. Realtime publications
SELECT pubname, schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
ORDER BY schemaname, tablename;

-- 11. Supabase CLI migration tracking status (safe when migrations were applied via SQL Editor)
SELECT
  to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS cli_migration_table_exists,
  CASE
    WHEN to_regclass('supabase_migrations.schema_migrations') IS NOT NULL
      THEN 'Initialized (run SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version DESC)'
    ELSE 'Migrations applied via SQL Editor (supabase_migrations.schema_migrations not initialized)'
  END AS migration_tracking_status;
