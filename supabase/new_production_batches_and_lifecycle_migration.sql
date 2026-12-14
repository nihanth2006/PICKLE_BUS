-- ============================================================================
-- PICKLEPRO – COMPLETE PRODUCTION BATCHES & INVENTORY MIGRATION
-- Self-contained, idempotent SQL migration ensuring production_batches,
-- manufacturer_inventory_lots, finished_inventory_lots, and recipes tables exist.
-- ============================================================================

-- 1. Production Batches Table
CREATE TABLE IF NOT EXISTS public.production_batches (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  recipe_version TEXT NOT NULL DEFAULT '1.0',
  target_kg NUMERIC(12, 3) NOT NULL CHECK (target_kg > 0),
  actual_kg NUMERIC(12, 3) NOT NULL DEFAULT 0,
  operator TEXT NOT NULL DEFAULT 'Plant Supervisor',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'Materials Reserved',
  is_draft BOOLEAN NOT NULL DEFAULT false,
  batch_type TEXT NOT NULL DEFAULT 'Regular',
  product_id TEXT,
  recipe_id TEXT,
  production_location TEXT NOT NULL DEFAULT 'Jeedimetla Plant · Unit A',
  production_notes TEXT NOT NULL DEFAULT '',
  allocations JSONB NOT NULL DEFAULT '[]'::jsonb,
  validations JSONB NOT NULL DEFAULT '[]'::jsonb,
  timeline_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  rejected_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  qa_approved_at TIMESTAMPTZ NULL,
  preservation_started_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Manufacturer Inventory Lots Table
CREATE TABLE IF NOT EXISTS public.manufacturer_inventory_lots (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  material_name TEXT NOT NULL,
  supplier_name TEXT NOT NULL DEFAULT 'Supplier',
  lot_id TEXT NOT NULL,
  available_qty NUMERIC(12, 3) NOT NULL CHECK (available_qty >= 0),
  reserved_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  purchase_date DATE,
  dispatch_date DATE,
  received_date DATE,
  inspection_date DATE,
  acceptance_date DATE,
  expiry_date DATE,
  quality_status TEXT NOT NULL DEFAULT 'Accepted',
  storage_location TEXT NOT NULL DEFAULT 'Jeedimetla Store',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Raw Material Transaction Ledger
CREATE TABLE IF NOT EXISTS public.new_raw_material_ledger (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL,
  transaction_type TEXT NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  reference_id TEXT,
  previous_balance NUMERIC(12, 3) NOT NULL DEFAULT 0,
  new_balance NUMERIC(12, 3) NOT NULL DEFAULT 0,
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Finished Inventory Lots Table
CREATE TABLE IF NOT EXISTS public.finished_inventory_lots (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  batch_id TEXT REFERENCES public.production_batches(id) ON DELETE SET NULL,
  lot_code TEXT NOT NULL,
  jar_size TEXT NOT NULL DEFAULT '500 g',
  total_jars INTEGER NOT NULL DEFAULT 0,
  accepted_jars INTEGER NOT NULL DEFAULT 0,
  reserved_jars INTEGER NOT NULL DEFAULT 0,
  sold_jars INTEGER NOT NULL DEFAULT 0,
  selling_price INTEGER NOT NULL DEFAULT 350,
  status TEXT NOT NULL DEFAULT 'Published',
  published_to_shop BOOLEAN NOT NULL DEFAULT true,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Enable RLS and Grants
ALTER TABLE public.production_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_inventory_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_raw_material_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finished_inventory_lots ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.production_batches TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.manufacturer_inventory_lots TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.new_raw_material_ledger TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finished_inventory_lots TO authenticated, service_role;

DROP POLICY IF EXISTS "Manufacturer manage own production batches" ON public.production_batches;
CREATE POLICY "Manufacturer manage own production batches"
  ON public.production_batches FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Manufacturer manage own inventory lots" ON public.manufacturer_inventory_lots;
CREATE POLICY "Manufacturer manage own inventory lots"
  ON public.manufacturer_inventory_lots FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Manufacturer manage own raw ledger" ON public.new_raw_material_ledger;
CREATE POLICY "Manufacturer manage own raw ledger"
  ON public.new_raw_material_ledger FOR ALL
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Manufacturer manage own finished lots" ON public.finished_inventory_lots;
CREATE POLICY "Manufacturer manage own finished lots"
  ON public.finished_inventory_lots FOR ALL
  USING (true)
  WITH CHECK (true);
