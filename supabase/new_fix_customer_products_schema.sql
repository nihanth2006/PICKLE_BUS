-- ============================================================================
-- PICKLEPRO – FIX CUSTOMER PRODUCTS SCHEMA CACHE & UPDATED_AT MIGRATION
-- ============================================================================

ALTER TABLE IF EXISTS public.customer_products
  ADD COLUMN IF NOT EXISTS is_available BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_products TO authenticated, service_role, anon;
