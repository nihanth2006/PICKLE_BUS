-- ============================================================================
-- PICKLEPRO: NEW PRODUCTION BATCHES & SNAPSHOTS TABLE MIGRATION (FIXED PERMISSIONS)
-- ============================================================================
-- File: supabase/new_production_batches.sql
-- Purpose: Store verified production batches with proper grants and RLS policies.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS new_production_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id TEXT UNIQUE NOT NULL,
  product_id TEXT NOT NULL,
  pickle_name TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  recipe_version TEXT NOT NULL,
  ingredient_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by TEXT NOT NULL,
  verified_date TIMESTAMPTZ DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'VERIFIED_AND_STARTED',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS and grant full permissions to roles
ALTER TABLE new_production_batches ENABLE ROW LEVEL SECURITY;

GRANT ALL ON new_production_batches TO postgres, anon, authenticated, service_role;

DROP POLICY IF EXISTS "Enable insert for all users" ON new_production_batches;
DROP POLICY IF EXISTS "Enable select for all users" ON new_production_batches;

CREATE POLICY "Enable insert for all users" ON new_production_batches FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable select for all users" ON new_production_batches FOR SELECT USING (true);

COMMIT;
