-- ============================================================================
-- PicklePro AI Notebook Digitization Migration (Additive)
-- Stores handwritten sales register scans with approval & audit metadata
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notebook_digitizations (
  id text PRIMARY KEY,
  title text NOT NULL DEFAULT 'Handwritten Sales Register',
  source_file_name text NOT NULL DEFAULT '',
  mime_type text NOT NULL DEFAULT 'image/jpeg',
  detected_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  entries jsonb NOT NULL DEFAULT '[]'::jsonb,
  reported_total_qty text DEFAULT '',
  reported_total_sales text DEFAULT '',
  calculated_total_qty numeric NOT NULL DEFAULT 0,
  calculated_total_sales numeric NOT NULL DEFAULT 0,
  confirmed_by text NOT NULL DEFAULT '',
  approval_status text NOT NULL DEFAULT 'Pending Approval'
    CHECK (approval_status IN ('Pending Approval', 'Approved', 'Rejected')),
  approved_by text DEFAULT '',
  approved_at timestamptz,
  approval_note text DEFAULT '',
  approval_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_fingerprint text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notebook_digitizations_created
  ON public.notebook_digitizations (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notebook_digitizations_approval
  ON public.notebook_digitizations (approval_status, created_at DESC);

ALTER TABLE public.notebook_digitizations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notebook_digitizations'
      AND policyname = 'notebook_digitizations_b2b_all'
  ) THEN
    CREATE POLICY "notebook_digitizations_b2b_all"
      ON public.notebook_digitizations
      FOR ALL
      TO authenticated
      USING (public.is_b2b_user())
      WITH CHECK (public.is_b2b_user());
  END IF;
END $$;
