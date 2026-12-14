-- ============================================================================
-- PICKLEPRO: MANUFACTURER RECIPE MANAGEMENT SCHEMA MIGRATION
-- ============================================================================
-- File: supabase/new_recipe_management.sql
-- Purpose: Normalized architecture for manufacturer recipes, versions, ingredients,
-- approvals, batch snapshots, verification checks, and consumption.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS manufacturer_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL,
  pickle_name TEXT NOT NULL,
  category TEXT NOT NULL,
  recipe_id TEXT UNIQUE NOT NULL,
  current_version TEXT NOT NULL DEFAULT '1.0',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS manufacturer_recipe_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipe_uuid UUID REFERENCES manufacturer_recipes(id) ON DELETE CASCADE,
  version_number TEXT NOT NULL,
  recipe_name TEXT NOT NULL,
  ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
  preparation_instructions JSONB NOT NULL DEFAULT '[]'::jsonb,
  preservation_requirements JSONB NOT NULL DEFAULT '{}'::jsonb,
  expected_yield_kg NUMERIC(10,2) NOT NULL DEFAULT 0,
  batch_size_kg NUMERIC(10,2) NOT NULL DEFAULT 0,
  preparation_duration_hours NUMERIC(6,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft',
  created_by TEXT NOT NULL,
  created_date TEXT NOT NULL,
  modification_reason TEXT,
  approved_by TEXT,
  approval_date TEXT,
  UNIQUE(recipe_uuid, version_number)
);

CREATE TABLE IF NOT EXISTS manufacturer_batch_recipe_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  recipe_id TEXT NOT NULL,
  recipe_version TEXT NOT NULL,
  ingredient_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  verified_by TEXT NOT NULL,
  verified_date TIMESTAMPTZ DEFAULT now(),
  verification_status TEXT NOT NULL DEFAULT 'VERIFIED_AND_STARTED'
);

-- RLS Policies
ALTER TABLE manufacturer_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturer_recipe_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturer_batch_recipe_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read access to manufacturer recipes" ON manufacturer_recipes FOR SELECT USING (true);
CREATE POLICY "Allow all access to manufacturer recipes for authenticated" ON manufacturer_recipes FOR ALL USING (true);

CREATE POLICY "Allow read access to recipe versions" ON manufacturer_recipe_versions FOR SELECT USING (true);
CREATE POLICY "Allow all access to recipe versions for authenticated" ON manufacturer_recipe_versions FOR ALL USING (true);

CREATE POLICY "Allow read access to batch snapshots" ON manufacturer_batch_recipe_snapshots FOR SELECT USING (true);
CREATE POLICY "Allow all access to batch snapshots for authenticated" ON manufacturer_batch_recipe_snapshots FOR ALL USING (true);

COMMIT;
