-- ============================================================================
-- PicklePro Demand Forecasting Additive Migration
-- Safely upgrades existing notebook_digitizations tables with approval gating,
-- source traceability, and deduplication fingerprints.
-- ============================================================================

ALTER TABLE public.notebook_digitizations
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'Pending Approval';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'notebook_digitizations_approval_status_check'
  ) THEN
    ALTER TABLE public.notebook_digitizations
      ADD CONSTRAINT notebook_digitizations_approval_status_check
      CHECK (approval_status IN ('Pending Approval', 'Approved', 'Rejected'));
  END IF;
END $$;

ALTER TABLE public.notebook_digitizations
  ADD COLUMN IF NOT EXISTS approved_by text DEFAULT '',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approval_note text DEFAULT '',
  ADD COLUMN IF NOT EXISTS approval_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS source_fingerprint text DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_notebook_digitizations_approval
  ON public.notebook_digitizations (approval_status, created_at DESC);
