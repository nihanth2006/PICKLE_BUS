-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU: REMOVE PUBLISH RAW MATERIALS FEATURE MIGRATION
-- ============================================================================
-- Safe, 100% idempotent cleanup script.
-- If 'fpo_product_listings' already does not exist (or was previously dropped),
-- this script succeeds cleanly without 42P01 errors.
-- ============================================================================

BEGIN;

-- 1. Detach foreign-key constraints if referencing tables exist
ALTER TABLE IF EXISTS public.fpo_request_recipients
  DROP CONSTRAINT IF EXISTS fpo_request_recipients_matched_listing_id_fkey;

ALTER TABLE IF EXISTS public.fpo_inventory
  DROP CONSTRAINT IF EXISTS fpo_inventory_listing_id_fkey;

ALTER TABLE IF EXISTS public.fpo_quotes
  DROP CONSTRAINT IF EXISTS fpo_quotes_listing_id_fkey;

ALTER TABLE IF EXISTS public.purchase_orders
  DROP CONSTRAINT IF EXISTS purchase_orders_listing_id_fkey;

ALTER TABLE IF EXISTS public.supplier_orders
  DROP CONSTRAINT IF EXISTS supplier_orders_listing_id_fkey;

-- 2. Drop RPCs associated with Publish Raw Materials
DROP FUNCTION IF EXISTS public.publish_fpo_listing_and_match(JSONB, JSONB);
DROP FUNCTION IF EXISTS public.publish_fpo_listing_and_match(JSONB);
DROP FUNCTION IF EXISTS public.get_active_marketplace_listings();

-- 3. Safely drop table with CASCADE (CASCADE automatically removes all associated triggers)
DROP TABLE IF EXISTS public.fpo_product_listings CASCADE;

COMMIT;
