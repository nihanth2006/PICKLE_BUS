-- ============================================================================
-- PICKLEPRO – PHASE 1 MATERIAL RECEIVING & INVENTORY LEDGER MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Ensures purchase_orders exists, extends it with receiving fields,
-- and creates material_receipts & inventory transaction logs.
-- ============================================================================

-- 1. Ensure supplier_profiles exists for FK reference
CREATE TABLE IF NOT EXISTS public.supplier_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  fssai_number TEXT,
  status TEXT NOT NULL DEFAULT 'Approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Ensure procurement_requests exists
CREATE TABLE IF NOT EXISTS public.procurement_requests (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  raw_material TEXT NOT NULL,
  required_quantity NUMERIC(12, 3) NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  quality_grade TEXT NOT NULL,
  max_price_per_unit NUMERIC(10, 2) NOT NULL,
  required_delivery_date DATE NOT NULL,
  delivery_address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Ensure purchase_orders table exists
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  manufacturer_name TEXT NOT NULL DEFAULT 'Manufacturer',
  fpo_id UUID REFERENCES public.supplier_profiles(id) ON DELETE CASCADE,
  fpo_name TEXT NOT NULL DEFAULT 'Supplier',
  request_id TEXT REFERENCES public.procurement_requests(id) ON DELETE SET NULL,
  ingredient_id TEXT,
  raw_material TEXT NOT NULL,
  quality_grade TEXT NOT NULL,
  lot_id TEXT NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  price_per_unit NUMERIC(10, 2) NOT NULL CHECK (price_per_unit >= 0),
  delivery_charge NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_value NUMERIC(12, 2) NOT NULL CHECK (total_value >= 0),
  delivery_by TEXT NOT NULL,
  delivery_address TEXT NOT NULL,
  payment_terms TEXT NOT NULL DEFAULT 'Net 30',
  status TEXT NOT NULL DEFAULT 'CONFIRMED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Extend purchase_orders with receiving columns
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS received_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS accepted_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejected_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS material_receiving_status TEXT NOT NULL DEFAULT 'Awaiting Inspection'
    CHECK (material_receiving_status IN ('Awaiting Inspection', 'Accepted', 'Partially Accepted', 'Rejected')),
  ADD COLUMN IF NOT EXISTS storage_location TEXT NOT NULL DEFAULT 'Jeedimetla Dry Store',
  ADD COLUMN IF NOT EXISTS supplier_lot_number TEXT,
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS received_by TEXT;

-- 5. Material Receipts Table
CREATE TABLE IF NOT EXISTS public.new_material_receipts (
  id TEXT PRIMARY KEY,
  purchase_order_id TEXT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  supplier_id TEXT,
  supplier_name TEXT,
  ingredient_name TEXT NOT NULL,
  received_quantity NUMERIC(12, 3) NOT NULL CHECK (received_quantity >= 0),
  accepted_quantity NUMERIC(12, 3) NOT NULL CHECK (accepted_quantity >= 0),
  rejected_quantity NUMERIC(12, 3) NOT NULL CHECK (rejected_quantity >= 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  purchase_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
  supplier_lot_number TEXT,
  expiry_date DATE,
  quality_inspection_status TEXT NOT NULL DEFAULT 'Accepted'
    CHECK (quality_inspection_status IN ('Accepted', 'Partially Accepted', 'Rejected', 'Awaiting Inspection')),
  storage_location TEXT NOT NULL DEFAULT 'Jeedimetla Dry Store',
  received_by TEXT NOT NULL DEFAULT 'Floor Manager',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_material_receipts_po
  ON public.new_material_receipts(purchase_order_id, receipt_date DESC);

-- 6. Raw Material Inventory Transaction Ledger
CREATE TABLE IF NOT EXISTS public.new_raw_material_ledger (
  id TEXT PRIMARY KEY,
  manufacturer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ingredient_name TEXT NOT NULL,
  transaction_type TEXT NOT NULL
    CHECK (transaction_type IN ('Purchase Receipt', 'Production Reservation', 'Production Consumption', 'Production Return', 'Supplier Return', 'Stock Adjustment', 'Damaged Stock', 'Expired Stock')),
  quantity NUMERIC(12, 3) NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg',
  reference_id TEXT,
  previous_balance NUMERIC(12, 3) NOT NULL DEFAULT 0,
  new_balance NUMERIC(12, 3) NOT NULL DEFAULT 0,
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_new_raw_material_ledger_mfg
  ON public.new_raw_material_ledger(manufacturer_id, created_at DESC);

-- 7. Enable RLS and Policies
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_material_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_raw_material_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Manufacturer manage own purchase orders" ON public.purchase_orders;
CREATE POLICY "Manufacturer manage own purchase orders"
  ON public.purchase_orders
  FOR ALL
  USING (manufacturer_id = auth.uid())
  WITH CHECK (manufacturer_id = auth.uid());

DROP POLICY IF EXISTS "Manufacturer manage own material receipts" ON public.new_material_receipts;
CREATE POLICY "Manufacturer manage own material receipts"
  ON public.new_material_receipts
  FOR ALL
  USING (manufacturer_id = auth.uid())
  WITH CHECK (manufacturer_id = auth.uid());

DROP POLICY IF EXISTS "Manufacturer manage own material ledger" ON public.new_raw_material_ledger;
CREATE POLICY "Manufacturer manage own material ledger"
  ON public.new_raw_material_ledger
  FOR ALL
  USING (manufacturer_id = auth.uid())
  WITH CHECK (manufacturer_id = auth.uid());
