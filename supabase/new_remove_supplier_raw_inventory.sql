-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU: SUPPLIER RAW INVENTORY REMOVAL AUDIT MIGRATION
-- ============================================================================
-- Scope: Targeted cleanup of the removed legacy Supplier -> Raw Inventory
-- ("Ingredient lots") UI feature ONLY.
--
-- IMPORTANT SAFETY & DEPENDENCY AUDIT FINDINGS:
-- 1. Legacy UI screens removed on frontend:
--    - app/supplier/(tabs)/inventory.tsx
--    - app/supplier/add-ingredient.tsx
--    - app/supplier/edit-ingredient/[id].tsx
--    - app/supplier/ingredient/[id].tsx
--    - app/supplier/stock-update/[id].tsx
--
-- 2. Shared table `public.supplier_ingredients` CANNOT be dropped directly yet
--    because active preserved Supplier/Manufacturer SQL RPCs still read/write
--    and row-lock it:
--      * public.publish_fpo_listing_and_match(JSONB, JSONB)
--          (writes mirror rows for Publish Raw Materials)
--      * public.issue_fpo_purchase_order(...) /
--        public.create_po_from_marketplace_listing(...) /
--        public.issue_split_fpo_purchase_orders(...)
--          (SELECT ... FOR UPDATE + UPDATE stock reservation on PO creation)
--      * public.get_registered_fpos_for_procurement()
--          (reads supplier_ingredients alongside fpo_product_listings)
--      * server.ts GET /api/procurement/registered-fpos
--
-- 3. Preserved tables (DO NOT TOUCH):
--    - public.fpo_inventory (linked to fpo_product_listings)
--    - public.fpo_product_listings (Publish Raw Materials)
--    - public.new_supplier_ingredients, public.new_supplier_godowns,
--      public.new_supplier_ingredient_stock_logs, public.new_supplier_inquiries
--      (Supplier Hub & Multi-Godown Stock)
--    - public.supplier_orders, public.quotations, public.fpo_quotes,
--      public.fpo_request_recipients, public.shipments, public.quality_records,
--      public.invoices, public.supplier_profiles
--    - public.manufacturer_inventory_lots (Manufacturer Raw Material Stock)
--    - All Customer tables
--
-- Execution Policy:
-- - Do NOT use CASCADE blindly or TRUNCATE any table.
-- - Guarded PL/pgSQL block below inspects pg_proc at runtime: if any active
--   preserved RPC still references `supplier_ingredients`, the DROP is safely
--   skipped with a NOTICE instead of breaking Publish Raw Materials or POs.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_dependent_procs TEXT;
  v_table_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'supplier_ingredients'
  ) INTO v_table_exists;

  IF NOT v_table_exists THEN
    RAISE NOTICE 'public.supplier_ingredients does not exist; nothing to clean up.';
    RETURN;
  END IF;

  SELECT string_agg(p.proname, ', ' ORDER BY p.proname)
  INTO v_dependent_procs
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (
      'publish_fpo_listing_and_match',
      'issue_fpo_purchase_order',
      'create_po_from_marketplace_listing',
      'issue_split_fpo_purchase_orders',
      'get_registered_fpos_for_procurement'
    )
    AND p.prosrc ILIKE '%supplier_ingredients%';

  IF v_dependent_procs IS NOT NULL THEN
    COMMENT ON TABLE public.supplier_ingredients IS
      'Legacy Raw Inventory UI removed. Table deliberately preserved because active RPCs still depend on it: publish_fpo_listing_and_match, issue_fpo_purchase_order, get_registered_fpos_for_procurement.';

    RAISE NOTICE 'DEPENDENCY GUARD TRIGGERED: Preserving public.supplier_ingredients because active RPCs still reference it: %. Refactor those RPCs before dropping.', v_dependent_procs;
    RETURN;
  END IF;

  -- Safe teardown branch (executes ONLY after active RPC dependencies are decoupled):
  DROP POLICY IF EXISTS "B2B read ingredients" ON public.supplier_ingredients;
  DROP POLICY IF EXISTS "Suppliers manage own ingredients" ON public.supplier_ingredients;
  DROP POLICY IF EXISTS "Authenticated users read supplier_ingredients" ON public.supplier_ingredients;
  DROP POLICY IF EXISTS "Suppliers manage own supplier_ingredients" ON public.supplier_ingredients;

  IF EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'supplier_ingredients'
  ) THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.supplier_ingredients;
  END IF;

  DROP INDEX IF EXISTS public.idx_supplier_ingredients_fpo;
  DROP TABLE IF EXISTS public.supplier_ingredients;
  RAISE NOTICE 'Safely dropped decoupled legacy table public.supplier_ingredients.';
END $$;

COMMIT;
