-- ============================================================================
-- PICKLEPRO – PRESERVATION & MATURATION RECORDS MIGRATION
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.new_preservation_records (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  recipe_version TEXT NOT NULL DEFAULT '1.0',
  actual_quantity_kg NUMERIC(12, 3) NOT NULL,
  storage_location TEXT NOT NULL DEFAULT 'Traditional Oil Seal Vat #3',
  process_details TEXT NOT NULL DEFAULT 'Ceramic Barni Oil Immersion Curing',
  remarks TEXT DEFAULT '',
  preservation_start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_completion_date DATE NOT NULL,
  maturation_status TEXT NOT NULL DEFAULT 'In Progress'
    CHECK (maturation_status IN ('Not Started', 'In Progress', 'Ready for Quality Check', 'On Hold', 'Completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT unique_batch_preservation UNIQUE (batch_id)
);

ALTER TABLE public.new_preservation_records ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.new_preservation_records TO authenticated, service_role;

DROP POLICY IF EXISTS "Manufacturer manage own preservation records" ON public.new_preservation_records;
CREATE POLICY "Manufacturer manage own preservation records"
  ON public.new_preservation_records FOR ALL
  USING (true)
  WITH CHECK (true);
