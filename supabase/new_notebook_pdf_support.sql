-- ============================================================================
-- MA INTI PACHALLU (PICKLEPRO) — MULTI-PAGE NOTEBOOK PDF DIGITIZATION SUPPORT
-- ============================================================================
-- Additive, non-destructive migration that preserves all existing
-- notebook_digitizations records and columns while adding:
--   1. Private Storage bucket `notebook-digitization-pdfs` (PDF only, 25 MB)
--   2. Processing session metadata table `new_notebook_pdf_sessions`
--   3. Optional traceability columns on `notebook_digitizations`
--
-- NEVER stores PDF binary data inside PostgreSQL JSONB columns.
-- ============================================================================

-- 1. Private Storage bucket for original uploaded notebook PDFs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'notebook-digitization-pdfs',
  'notebook-digitization-pdfs',
  false,
  26214400, -- 25 MB
  ARRAY['application/pdf']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = ARRAY['application/pdf']::text[];

-- Owner-scoped storage policies: <manufacturer_user_id>/<session_id>/<filename>.pdf
DROP POLICY IF EXISTS "notebook_pdf_owner_select" ON storage.objects;
CREATE POLICY "notebook_pdf_owner_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'notebook-digitization-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "notebook_pdf_owner_insert" ON storage.objects;
CREATE POLICY "notebook_pdf_owner_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'notebook-digitization-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "notebook_pdf_owner_delete" ON storage.objects;
CREATE POLICY "notebook_pdf_owner_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'notebook-digitization-pdfs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. PDF Processing Session Metadata Table
CREATE TABLE IF NOT EXISTS public.new_notebook_pdf_sessions (
  id TEXT PRIMARY KEY,
  manufacturer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_file_name TEXT NOT NULL,
  storage_path TEXT,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  total_pages INTEGER NOT NULL DEFAULT 0 CHECK (total_pages >= 0),
  completed_pages INTEGER NOT NULL DEFAULT 0 CHECK (completed_pages >= 0),
  failed_pages INTEGER NOT NULL DEFAULT 0 CHECK (failed_pages >= 0),
  extracted_record_count INTEGER NOT NULL DEFAULT 0 CHECK (extracted_record_count >= 0),
  review_required_count INTEGER NOT NULL DEFAULT 0 CHECK (review_required_count >= 0),
  processing_status TEXT NOT NULL DEFAULT 'queued'
    CHECK (processing_status IN ('queued', 'processing', 'completed', 'completed_with_errors', 'failed')),
  page_results JSONB NOT NULL DEFAULT '[]'::jsonb,
  linked_digitization_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_new_notebook_pdf_sessions_mfg_created
  ON public.new_notebook_pdf_sessions (manufacturer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_notebook_pdf_sessions_linked_dig
  ON public.new_notebook_pdf_sessions (linked_digitization_id)
  WHERE linked_digitization_id IS NOT NULL;

ALTER TABLE public.new_notebook_pdf_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "new_notebook_pdf_sessions_owner_select" ON public.new_notebook_pdf_sessions;
CREATE POLICY "new_notebook_pdf_sessions_owner_select"
  ON public.new_notebook_pdf_sessions FOR SELECT
  TO authenticated
  USING (manufacturer_user_id = auth.uid());

DROP POLICY IF EXISTS "new_notebook_pdf_sessions_owner_insert" ON public.new_notebook_pdf_sessions;
CREATE POLICY "new_notebook_pdf_sessions_owner_insert"
  ON public.new_notebook_pdf_sessions FOR INSERT
  TO authenticated
  WITH CHECK (manufacturer_user_id = auth.uid());

DROP POLICY IF EXISTS "new_notebook_pdf_sessions_owner_update" ON public.new_notebook_pdf_sessions;
CREATE POLICY "new_notebook_pdf_sessions_owner_update"
  ON public.new_notebook_pdf_sessions FOR UPDATE
  TO authenticated
  USING (manufacturer_user_id = auth.uid())
  WITH CHECK (manufacturer_user_id = auth.uid());

-- 3. Additive optional traceability columns on existing notebook_digitizations table
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'notebook_digitizations'
  ) THEN
    ALTER TABLE public.notebook_digitizations
      ADD COLUMN IF NOT EXISTS pdf_session_id TEXT,
      ADD COLUMN IF NOT EXISTS source_page_count INTEGER,
      ADD COLUMN IF NOT EXISTS source_pdf_storage_path TEXT;
  END IF;
END $$;
