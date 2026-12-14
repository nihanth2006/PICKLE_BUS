-- ============================================================================
-- PICKLEPRO – FIX PURCHASE ORDERS REQUEST_ID FOREIGN KEY MIGRATION
-- Drops the restrictive foreign key constraint on purchase_orders.request_id
-- to allow linking both legacy procurement_requests and new_manufacturer_requirements.
-- ============================================================================

DO $$
DECLARE
  r RECORD;
BEGIN
  -- Find and drop any foreign key constraint on purchase_orders referencing request_id
  FOR r IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    WHERE tc.table_name = 'purchase_orders'
      AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'request_id'
  LOOP
    EXECUTE format('ALTER TABLE public.purchase_orders DROP CONSTRAINT IF EXISTS %I', r.constraint_name);
  END LOOP;
END
$$;

-- Ensure request_id is TEXT type and fully accessible
ALTER TABLE public.purchase_orders
  ALTER COLUMN request_id TYPE TEXT;

-- Ensure indices for fast lookup
CREATE INDEX IF NOT EXISTS idx_purchase_orders_request_id ON public.purchase_orders(request_id);
CREATE INDEX IF NOT EXISTS idx_purchase_orders_manufacturer ON public.purchase_orders(manufacturer_id, status);
