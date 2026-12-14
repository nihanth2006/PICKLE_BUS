-- ============================================================================
-- PICKLEPRO: MANUFACTURER MODULE CLEANUP MIGRATION
-- ============================================================================
-- Purpose: Safely drop obsolete manufacturer tables exclusively associated with
-- removed features (Procurement, FPO Marketplace, Quotation Comparison,
-- Purchase Orders, Production Batches, Inventory, Slow-Moving Stock, Recipes).
--
-- PRESERVED OBJECTS:
-- - All Customer tables, orders, cart items, addresses, wishlist, feedback.
-- - All Supplier tables, profiles, ingredients.
-- - Shared marketplace tables if shared with suppliers.
-- - Retained Manufacturer tables: digitized_notebooks, customer_complaints,
--   manufacturer_profiles, manufacturer_bank_details, manufacturer_documents,
--   manufacturer_products.
-- ============================================================================

-- Wrap in transaction so everything rolls back if any error occurs
BEGIN;

-- Drop obsolete manufacturer tables with CASCADE to handle dependent foreign keys
DROP TABLE IF EXISTS fpo_quotes CASCADE;
DROP TABLE IF EXISTS fpo_ranking_results CASCADE;
DROP TABLE IF EXISTS fpo_request_recipients CASCADE;
DROP TABLE IF EXISTS manufacturer_listing_matches CASCADE;
DROP TABLE IF EXISTS procurement_requests CASCADE;
DROP TABLE IF EXISTS procurement_notifications CASCADE;
DROP TABLE IF EXISTS production_batch_items CASCADE;
DROP TABLE IF EXISTS production_batches CASCADE;
DROP TABLE IF EXISTS finished_goods_inventory CASCADE;
DROP TABLE IF EXISTS finished_inventory_lots CASCADE;
DROP TABLE IF EXISTS pickle_recipes CASCADE;
DROP TABLE IF EXISTS manufacturer_inventory_lots CASCADE;
DROP TABLE IF EXISTS slow_moving_stock CASCADE;
DROP TABLE IF EXISTS purchase_orders CASCADE;
DROP TABLE IF EXISTS fpo_product_listings CASCADE;

COMMIT;
