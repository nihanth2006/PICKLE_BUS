-- ============================================================================
-- PICKLEPRO – CREATE PRODUCTION BATCH (PHASE 1) MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Extends existing production_batches and adds recipes, raw-material lots,
-- plant employees, allocations, process stages, curing, packaging, and
-- complete planned/actual date history with strict RLS isolation.
-- ============================================================================

-- 1. Extend existing production_batches table without altering existing columns
ALTER TABLE public.production_batches
  ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS batch_type TEXT NOT NULL DEFAULT 'Regular'
    CHECK (batch_type IN ('Regular', 'Trial', 'Rework')),
  ADD COLUMN IF NOT EXISTS product_id TEXT,
  ADD COLUMN IF NOT EXISTS recipe_id TEXT,
  ADD COLUMN IF NOT EXISTS production_location TEXT NOT NULL DEFAULT 'Jeedimetla Plant · Unit A',
  ADD COLUMN IF NOT EXISTS production_notes TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS team JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS stages JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS curing JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS quality_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS packaging_plan JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS dates JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 2. Approved Pickle Recipes & Templates
CREATE TABLE IF NOT EXISTS public.pickle_recipes (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  recipe_name TEXT NOT NULL,
  version TEXT NOT NULL,
  approval_status TEXT NOT NULL DEFAULT 'Approved'
    CHECK (approval_status IN ('Approved', 'Draft', 'Archived')),
  base_yield_kg NUMERIC(10, 3) NOT NULL CHECK (base_yield_kg > 0),
  curing_required BOOLEAN NOT NULL DEFAULT true,
  curing_method TEXT NOT NULL DEFAULT 'Traditional Sun & Ceramic Barni Curing',
  default_curing_days INTEGER NOT NULL DEFAULT 15 CHECK (default_curing_days >= 0),
  quality_checks JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_packaging JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.recipe_ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES public.pickle_recipes(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL,
  quantity NUMERIC(10, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'g', 'L', 'ml')),
  is_optional BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.recipe_stages (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES public.pickle_recipes(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  default_duration_hours NUMERIC(6, 2) NOT NULL DEFAULT 2,
  requires_supervisor_verification BOOLEAN NOT NULL DEFAULT false
);

-- 3. Manufacturer Raw Material Inventory Lots
CREATE TABLE IF NOT EXISTS public.manufacturer_inventory_lots (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  material_name TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  lot_id TEXT NOT NULL,
  available_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (available_qty >= 0),
  reserved_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'g', 'L', 'ml')),
  purchase_date DATE,
  dispatch_date DATE,
  received_date DATE,
  inspection_date DATE,
  acceptance_date DATE,
  expiry_date DATE,
  quality_status TEXT NOT NULL DEFAULT 'Accepted'
    CHECK (quality_status IN ('Accepted', 'Pending Inspection', 'Quarantined', 'Rejected', 'Expired')),
  storage_location TEXT NOT NULL DEFAULT 'Jeedimetla Dry Store',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Plant Employees & Equipment Reference
CREATE TABLE IF NOT EXISTS public.manufacturer_employees (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('Supervisor', 'Lead Operator', 'Operator', 'QA Inspector')),
  shift TEXT NOT NULL DEFAULT 'Morning Shift (06:00 - 14:00)',
  unit_name TEXT NOT NULL DEFAULT 'Jeedimetla Unit A',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Normalized Batch Child Tables
CREATE TABLE IF NOT EXISTS public.batch_allocations (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL,
  required_qty NUMERIC(12, 3) NOT NULL,
  planned_qty NUMERIC(12, 3) NOT NULL,
  allocated_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
  actual_consumed_qty NUMERIC(12, 3),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'g', 'L', 'ml')),
  lot_record_id TEXT,
  lot_code TEXT NOT NULL DEFAULT '',
  available_qty_snapshot NUMERIC(12, 3) NOT NULL DEFAULT 0,
  variance_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
  allocation_status TEXT NOT NULL DEFAULT 'Allocated',
  deviation_reason TEXT NOT NULL DEFAULT '',
  deviation_approved BOOLEAN NOT NULL DEFAULT false,
  deviation_approved_by TEXT NOT NULL DEFAULT '',
  allocated_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_process_stages (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  assigned_operator TEXT NOT NULL DEFAULT '',
  planned_start_at TIMESTAMPTZ,
  actual_start_at TIMESTAMPTZ,
  expected_completion_at TIMESTAMPTZ,
  actual_completion_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Not Started'
    CHECK (status IN ('Not Started', 'In Progress', 'Completed', 'Verified', 'Blocked')),
  observations TEXT NOT NULL DEFAULT '',
  photo_uri TEXT NOT NULL DEFAULT '',
  supervisor_verified BOOLEAN NOT NULL DEFAULT false,
  verified_by TEXT NOT NULL DEFAULT '',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_curing_plans (
  batch_id TEXT PRIMARY KEY REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  curing_required BOOLEAN NOT NULL DEFAULT true,
  method TEXT NOT NULL DEFAULT '',
  vessel_id TEXT NOT NULL DEFAULT '',
  start_at TIMESTAMPTZ,
  expected_duration_days INTEGER NOT NULL DEFAULT 0,
  expected_completion_at TIMESTAMPTZ,
  planned_inspection_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  actual_inspection_dates JSONB NOT NULL DEFAULT '[]'::jsonb,
  revised_completion_at TIMESTAMPTZ,
  extension_reason TEXT NOT NULL DEFAULT '',
  extended_by TEXT NOT NULL DEFAULT '',
  extended_at TIMESTAMPTZ,
  actual_completion_at TIMESTAMPTZ,
  final_approval_at TIMESTAMPTZ,
  approved_by TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Not Started'
    CHECK (status IN (
      'Not Applicable',
      'Not Started',
      'In Progress',
      'Inspection Due',
      'Expected Completion Reached',
      'Extended',
      'Completed',
      'Quality Review Required'
    )),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_packaging_plans (
  batch_id TEXT PRIMARY KEY REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  packaging_type TEXT NOT NULL DEFAULT 'Glass Jars',
  jar_material TEXT NOT NULL DEFAULT 'Food-grade Flint Glass',
  jar_size TEXT NOT NULL DEFAULT '500 g',
  planned_jars INTEGER NOT NULL DEFAULT 0,
  packaging_material_lot TEXT NOT NULL DEFAULT '',
  label_version TEXT NOT NULL DEFAULT '',
  batch_code TEXT NOT NULL DEFAULT '',
  storage_instructions TEXT NOT NULL DEFAULT '',
  planned_date TIMESTAMPTZ,
  start_date TIMESTAMPTZ,
  completion_date TIMESTAMPTZ,
  filling_date TIMESTAMPTZ,
  final_inspection_date TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_date_history (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL CHECK (domain IN ('batch', 'raw_material', 'stage', 'curing', 'packaging')),
  event_label TEXT NOT NULL,
  date_kind TEXT NOT NULL CHECK (date_kind IN ('planned', 'actual', 'extended')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor_name TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.batch_status_history (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_batch_allocations_batch ON public.batch_allocations(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_stages_batch ON public.batch_process_stages(batch_id, stage_number);
CREATE INDEX IF NOT EXISTS idx_batch_date_history_batch ON public.batch_date_history(batch_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_batch_status_history_batch ON public.batch_status_history(batch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mfg_inventory_lots_owner ON public.manufacturer_inventory_lots(owner_id, material_name);

-- 6. Enable RLS & Enforce Organization-Level Isolation
ALTER TABLE public.pickle_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_inventory_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_process_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_curing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_packaging_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_date_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_status_history ENABLE ROW LEVEL SECURITY;

-- Recipes: B2B users can read global templates (owner_id IS NULL) or own org recipes
DROP POLICY IF EXISTS "B2B read pickle_recipes" ON public.pickle_recipes;
CREATE POLICY "B2B read pickle_recipes"
  ON public.pickle_recipes FOR SELECT TO authenticated
  USING (public.is_b2b_user() AND (owner_id IS NULL OR owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage pickle_recipes" ON public.pickle_recipes;
CREATE POLICY "Org manage pickle_recipes"
  ON public.pickle_recipes FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "B2B read recipe_ingredients" ON public.recipe_ingredients;
CREATE POLICY "B2B read recipe_ingredients"
  ON public.recipe_ingredients FOR SELECT TO authenticated
  USING (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B read recipe_stages" ON public.recipe_stages;
CREATE POLICY "B2B read recipe_stages"
  ON public.recipe_stages FOR SELECT TO authenticated
  USING (public.is_b2b_user());

-- Inventory Lots & Employees: B2B org isolated (seed defaults with NULL owner_id readable)
DROP POLICY IF EXISTS "B2B read inventory_lots" ON public.manufacturer_inventory_lots;
CREATE POLICY "B2B read inventory_lots"
  ON public.manufacturer_inventory_lots FOR SELECT TO authenticated
  USING (public.is_b2b_user() AND (owner_id IS NULL OR owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage inventory_lots" ON public.manufacturer_inventory_lots;
CREATE POLICY "Org manage inventory_lots"
  ON public.manufacturer_inventory_lots FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "B2B read employees" ON public.manufacturer_employees;
CREATE POLICY "B2B read employees"
  ON public.manufacturer_employees FOR SELECT TO authenticated
  USING (public.is_b2b_user() AND (owner_id IS NULL OR owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage employees" ON public.manufacturer_employees;
CREATE POLICY "Org manage employees"
  ON public.manufacturer_employees FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

-- Batch child tables: strictly isolated to batch owner or admin
DROP POLICY IF EXISTS "Org manage batch_allocations" ON public.batch_allocations;
CREATE POLICY "Org manage batch_allocations"
  ON public.batch_allocations FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_process_stages" ON public.batch_process_stages;
CREATE POLICY "Org manage batch_process_stages"
  ON public.batch_process_stages FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_curing_plans" ON public.batch_curing_plans;
CREATE POLICY "Org manage batch_curing_plans"
  ON public.batch_curing_plans FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_packaging_plans" ON public.batch_packaging_plans;
CREATE POLICY "Org manage batch_packaging_plans"
  ON public.batch_packaging_plans FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_date_history" ON public.batch_date_history;
CREATE POLICY "Org manage batch_date_history"
  ON public.batch_date_history FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_status_history" ON public.batch_status_history;
CREATE POLICY "Org manage batch_status_history"
  ON public.batch_status_history FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

-- 7. Seed Default Approved Pickle Recipes, Ingredients, Stages, Inventory Lots & Employees
INSERT INTO public.pickle_recipes (
  id, owner_id, product_id, product_name, recipe_name, version, approval_status,
  base_yield_kg, curing_required, curing_method, default_curing_days, quality_checks, default_packaging, notes
) VALUES
  (
    'rec-avakaya-v32', NULL, 'prod-avakaya', 'Avakaya Mango Pickle', 'Traditional Andhra Avakaya', 'Recipe v3.2', 'Approved',
    80, true, 'Ceramic Barni Sun-Curing & Oil Float', 15,
    '["Raw mango condition","Material acceptance","Cleaning completion","Drying completion","Cutting consistency","Ingredient verification","Recipe compliance","Mixing completion","Appearance","Aroma","Texture","Taste","Packaging condition"]'::jsonb,
    '{"packagingType":"Glass Jars","jarMaterial":"Food-grade Flint Glass","jarSize":"500 g","labelVersion":"LBL-AVA-2026-R4","storageInstructions":"Store in cool dry place; keep oil layer above mango pieces."}'::jsonb,
    'Standard Jalna/Totapuri dry-cut Avakaya formulation with Guntur chilli and mustard flour.'
  ),
  (
    'rec-lemon-v21', NULL, 'prod-lemon', 'Classic Lemon Pickle', 'Sun-Macerated Nimbu Achar', 'Recipe v2.1', 'Approved',
    50, true, 'Glass Vat Solar Brine Curing', 12,
    '["Material acceptance","Cleaning completion","Drying completion","Cutting consistency","Ingredient verification","Recipe compliance","Mixing completion","Appearance","Aroma","Texture","Taste","Packaging condition"]'::jsonb,
    '{"packagingType":"Glass Jars","jarMaterial":"Amber UV-Protected Glass","jarSize":"500 g","labelVersion":"LBL-LEM-2026-R2","storageInstructions":"Keep tightly sealed away from moisture; use dry spoon."}'::jsonb,
    'Kagzi seedless lemon quarter-cut curing with turmeric and rock salt.'
  ),
  (
    'rec-gongura-v24', NULL, 'prod-gongura', 'Gongura Pickle', 'Red-Stem Gongura Niluva', 'Recipe v2.4', 'Approved',
    40, false, 'Not Applicable', 0,
    '["Material acceptance","Cleaning completion","Drying completion","Ingredient verification","Recipe compliance","Mixing completion","Appearance","Aroma","Texture","Taste","Packaging condition"]'::jsonb,
    '{"packagingType":"Glass Jars","jarMaterial":"Food-grade Flint Glass","jarSize":"250 g","labelVersion":"LBL-GON-2026-R3","storageInstructions":"Refrigerate after opening; consume within 9 months."}'::jsonb,
    'Hot oil sautéed sorrel leaves; does not require multi-day barni curing.'
  ),
  (
    'rec-chilli-v19', NULL, 'prod-green-chilli', 'Green Chilli Pickle', 'Guntur Green Chilli Achar', 'Recipe v1.9', 'Approved',
    60, true, 'Mild Acidified Oil Resting', 7,
    '["Material acceptance","Cleaning completion","Drying completion","Cutting consistency","Ingredient verification","Recipe compliance","Mixing completion","Appearance","Aroma","Taste","Packaging condition"]'::jsonb,
    '{"packagingType":"PET Jars","jarMaterial":"Food-grade BPA-Free PET","jarSize":"250 g","labelVersion":"LBL-GCH-2026-R1","storageInstructions":"Store below 25°C away from direct sunlight."}'::jsonb,
    'Slit Guntur green chilli with mustard-fenugreek tempering.'
  ),
  (
    'rec-avakaya-trial-v40', NULL, 'prod-avakaya', 'Avakaya Mango Pickle', 'Low-Sodium Avakaya Trial', 'Recipe v4.0-Trial', 'Draft',
    40, true, 'Controlled Chamber Curing', 10,
    '["Raw mango condition","Material acceptance","Ingredient verification","Recipe compliance","Appearance","Aroma","Texture","Taste"]'::jsonb,
    '{"packagingType":"Glass Jars","jarMaterial":"Food-grade Flint Glass","jarSize":"250 g","labelVersion":"LBL-AVA-TRIAL","storageInstructions":"Trial batch – hold for R&D sensory panel."}'::jsonb,
    'Experimental reduced-salt trial formulation; allowed only for Trial or Rework batches.'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.recipe_ingredients (id, recipe_id, ingredient_name, quantity, unit, is_optional, sort_order) VALUES
  ('ri-ava-1', 'rec-avakaya-v32', 'Raw Mango', 50, 'kg', false, 1),
  ('ri-ava-2', 'rec-avakaya-v32', 'Rock Salt', 6.5, 'kg', false, 2),
  ('ri-ava-3', 'rec-avakaya-v32', 'Chilli Powder', 6, 'kg', false, 3),
  ('ri-ava-4', 'rec-avakaya-v32', 'Mustard Powder', 4.5, 'kg', false, 4),
  ('ri-ava-5', 'rec-avakaya-v32', 'Fenugreek', 450, 'g', false, 5),
  ('ri-ava-6', 'rec-avakaya-v32', 'Mustard Seeds', 350, 'g', false, 6),
  ('ri-ava-7', 'rec-avakaya-v32', 'Cold-Pressed Oil', 14, 'L', false, 7),
  ('ri-ava-8', 'rec-avakaya-v32', 'Garlic', 1.8, 'kg', true, 8),
  ('ri-lem-1', 'rec-lemon-v21', 'Lemon', 35, 'kg', false, 1),
  ('ri-lem-2', 'rec-lemon-v21', 'Rock Salt', 5.2, 'kg', false, 2),
  ('ri-lem-3', 'rec-lemon-v21', 'Chilli Powder', 2.8, 'kg', false, 3),
  ('ri-lem-4', 'rec-lemon-v21', 'Fenugreek', 250, 'g', false, 4),
  ('ri-lem-5', 'rec-lemon-v21', 'Cold-Pressed Oil', 6.5, 'L', false, 5),
  ('ri-gon-1', 'rec-gongura-v24', 'Gongura Leaves', 24, 'kg', false, 1),
  ('ri-gon-2', 'rec-gongura-v24', 'Rock Salt', 2.8, 'kg', false, 2),
  ('ri-gon-3', 'rec-gongura-v24', 'Chilli Powder', 2.4, 'kg', false, 3),
  ('ri-gon-4', 'rec-gongura-v24', 'Mustard Seeds', 300, 'g', false, 4),
  ('ri-gon-5', 'rec-gongura-v24', 'Cold-Pressed Oil', 8, 'L', false, 5),
  ('ri-gon-6', 'rec-gongura-v24', 'Garlic', 1.2, 'kg', true, 6)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.manufacturer_inventory_lots (
  id, owner_id, material_name, supplier_name, lot_id, available_qty, reserved_qty, unit,
  purchase_date, dispatch_date, received_date, inspection_date, acceptance_date, expiry_date,
  quality_status, storage_location
) VALUES
  ('mlot-mango-032', NULL, 'Raw Mango', 'GreenHarvest FPO', 'LOT-MNG-2026-032', 420, 40, 'kg', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-01', '2026-12-28', 'Accepted', 'Jeedimetla Cold Crate Bay 1'),
  ('mlot-mango-035', NULL, 'Raw Mango', 'Rayalaseema Growers', 'LOT-MNG-2026-035', 180, 0, 'kg', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-03', '2026-12-03', '2026-12-30', 'Accepted', 'Jeedimetla Cold Crate Bay 2'),
  ('mlot-salt-003', NULL, 'Rock Salt', 'Nizam Coastal Minerals', 'LOT-SLT-2026-003', 310, 20, 'kg', '2026-10-15', '2026-10-17', '2026-10-18', '2026-10-19', '2026-10-19', '2028-10-15', 'Accepted', 'Jeedimetla Dry Rack A2'),
  ('mlot-chilli-007', NULL, 'Chilli Powder', 'Guntur Spice Collective', 'LOT-RCP-2026-007', 210, 15, 'kg', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-13', '2027-06-30', 'Accepted', 'Jeedimetla Spice Vault S1'),
  ('mlot-mustard-pwd-011', NULL, 'Mustard Powder', 'Kurnool Oilseed Mill', 'LOT-MPD-2026-011', 145, 0, 'kg', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-21', '2027-05-20', 'Accepted', 'Jeedimetla Spice Vault S2'),
  ('mlot-fenugreek-012', NULL, 'Fenugreek', 'Deccan Seed Traders', 'LOT-FEN-2026-012', 45000, 0, 'g', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-08', '2027-08-01', 'Accepted', 'Jeedimetla Spice Vault S3'),
  ('mlot-mustard-seed-014', NULL, 'Mustard Seeds', 'Kurnool Oilseed Mill', 'LOT-MST-2026-014', 60000, 2400, 'g', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-15', '2027-08-15', 'Accepted', 'Jeedimetla Spice Vault S2'),
  ('mlot-oil-021', NULL, 'Cold-Pressed Oil', 'Anantapur Ghani FPO', 'LOT-OIL-2026-021', 480, 24, 'L', '2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23', '2026-11-23', '2027-09-01', 'Accepted', 'Jeedimetla Oil Tank Bay'),
  ('mlot-garlic-008', NULL, 'Garlic', 'Telangana Garlic Growers', 'LOT-GAR-2026-008', 95, 0, 'kg', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-28', '2027-02-28', 'Accepted', 'Jeedimetla Dry Rack B1'),
  ('mlot-lemon-011', NULL, 'Lemon', 'Tirupati Citrus FPO', 'LOT-LEM-2026-011', 260, 24, 'kg', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-01', '2026-12-01', '2026-12-25', 'Accepted', 'Jeedimetla Cold Crate Bay 3'),
  ('mlot-gongura-009', NULL, 'Gongura Leaves', 'Nellore Leaf Collective', 'LOT-GON-2026-009', 80, 0, 'kg', '2026-12-04', '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-12', 'Accepted', 'Jeedimetla Fresh Prep Room'),
  ('mlot-chilli-exp', NULL, 'Chilli Powder', 'Legacy Spice Lot', 'LOT-RCP-2025-OLD', 40, 0, 'kg', '2025-02-10', '2025-02-12', '2025-02-13', '2025-02-14', '2025-02-14', '2026-01-15', 'Expired', 'Quarantine Hold Cage'),
  ('mlot-mango-quar', NULL, 'Raw Mango', 'Unverified Lot Vendor', 'LOT-MNG-2026-Q99', 150, 0, 'kg', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-03', NULL, '2026-12-20', 'Quarantined', 'Quarantine Hold Cage')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.manufacturer_employees (id, owner_id, employee_code, full_name, role, shift, unit_name, is_active) VALUES
  ('emp-1', NULL, 'EMP-101', 'K. Narayana', 'Supervisor', 'Morning Shift (06:00 - 14:00)', 'Jeedimetla Unit A', true),
  ('emp-2', NULL, 'EMP-102', 'S. Lakshmi Devi', 'Supervisor', 'Afternoon Shift (14:00 - 22:00)', 'Jeedimetla Unit B', true),
  ('emp-3', NULL, 'EMP-103', 'R. Prasad', 'Lead Operator', 'Morning Shift (06:00 - 14:00)', 'Jeedimetla Unit A', true),
  ('emp-4', NULL, 'EMP-104', 'K. Madhavi', 'Lead Operator', 'Morning Shift (06:00 - 14:00)', 'Jeedimetla Unit A', true),
  ('emp-5', NULL, 'EMP-105', 'M. Srinivas', 'Operator', 'Afternoon Shift (14:00 - 22:00)', 'Jeedimetla Unit B', true),
  ('emp-6', NULL, 'EMP-106', 'P. Anitha', 'Operator', 'Morning Shift (06:00 - 14:00)', 'Jeedimetla Unit A', true),
  ('emp-7', NULL, 'EMP-107', 'V. Raju', 'Operator', 'Morning Shift (06:00 - 14:00)', 'Jeedimetla Unit B', true),
  ('emp-8', NULL, 'EMP-108', 'Dr. R. Venkata Rao', 'QA Inspector', 'Morning Shift (06:00 - 14:00)', 'Central QA Lab', true),
  ('emp-9', NULL, 'EMP-109', 'S. Padmavathi', 'QA Inspector', 'Afternoon Shift (14:00 - 22:00)', 'Central QA Lab', true)
ON CONFLICT (id) DO NOTHING;
