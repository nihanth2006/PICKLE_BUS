-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU: SHOP OWNER & MANUFACTURER PICKLE OUTLET SALES
-- ============================================================================

BEGIN;

-- 1. Shop Owner Profiles Table
CREATE TABLE IF NOT EXISTS public.shop_owner_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL,
  shop_type TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  linked_manufacturer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_owner_profiles_user ON public.shop_owner_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_shop_owner_profiles_city_state ON public.shop_owner_profiles(lower(city), lower(state));

-- 2. Manufacturer Outlet Shops Table
CREATE TABLE IF NOT EXISTS public.manufacturer_outlet_shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL,
  shop_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL,
  shop_type TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  linked_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manufacturer_outlet_shops_mfg ON public.manufacturer_outlet_shops(manufacturer_id);
CREATE INDEX IF NOT EXISTS idx_manufacturer_outlet_shops_user ON public.manufacturer_outlet_shops(linked_user_id);

-- 3. Outlet Stock Offers Table
CREATE TABLE IF NOT EXISTS public.outlet_stock_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  packet_size TEXT NOT NULL,
  packet_count INTEGER NOT NULL CHECK (packet_count > 0),
  price_per_packet INTEGER NOT NULL CHECK (price_per_packet > 0),
  total_quantity_kg NUMERIC(10,2) NOT NULL CHECK (total_quantity_kg > 0),
  total_value_inr INTEGER NOT NULL CHECK (total_value_inr >= 0),
  reporting_period TEXT NOT NULL,
  manufacturing_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  notes TEXT,
  status TEXT NOT NULL CHECK (status IN ('Active', 'Sold Out', 'Expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outlet_stock_offers_mfg ON public.outlet_stock_offers(manufacturer_id, status);

-- 4. Outlet Requests Table
CREATE TABLE IF NOT EXISTS public.outlet_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.manufacturer_outlet_shops(id) ON DELETE CASCADE,
  shop_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  manufacturer_id UUID NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  packet_size TEXT NOT NULL,
  packet_count INTEGER NOT NULL CHECK (packet_count > 0),
  preferred_delivery_date DATE NOT NULL,
  estimated_amount_inr INTEGER NOT NULL CHECK (estimated_amount_inr >= 0),
  message TEXT,
  status TEXT NOT NULL CHECK (status IN ('NEW', 'REVISED_OFFER_SENT', 'ACCEPTED', 'REJECTED', 'CONVERTED_TO_ORDER')),
  revised_packet_count INTEGER,
  revised_price_per_packet INTEGER,
  revised_delivery_date DATE,
  revised_delivery_charge INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outlet_requests_shop ON public.outlet_requests(shop_id, status);
CREATE INDEX IF NOT EXISTS idx_outlet_requests_mfg ON public.outlet_requests(manufacturer_id, status);

-- 5. Outlet Orders Table
CREATE TABLE IF NOT EXISTS public.outlet_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID REFERENCES public.outlet_requests(id) ON DELETE SET NULL,
  offer_id UUID REFERENCES public.outlet_stock_offers(id) ON DELETE SET NULL,
  shop_id UUID NOT NULL REFERENCES public.manufacturer_outlet_shops(id) ON DELETE RESTRICT,
  shop_name TEXT NOT NULL,
  manufacturer_id UUID NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  batch_id TEXT NOT NULL,
  packet_size TEXT NOT NULL,
  packet_count INTEGER NOT NULL CHECK (packet_count > 0),
  total_quantity_kg NUMERIC(10,2) NOT NULL CHECK (total_quantity_kg > 0),
  unit_price_per_packet INTEGER NOT NULL CHECK (unit_price_per_packet > 0),
  subtotal_inr INTEGER NOT NULL CHECK (subtotal_inr >= 0),
  tax_inr INTEGER NOT NULL DEFAULT 0 CHECK (tax_inr >= 0),
  delivery_charge_inr INTEGER NOT NULL DEFAULT 0 CHECK (delivery_charge_inr >= 0),
  grand_total_inr INTEGER NOT NULL CHECK (grand_total_inr >= 0),
  expected_delivery_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Confirmed', 'Processing', 'Packing', 'Ready for Dispatch', 'Dispatched', 'In Transit', 'Delivered', 'Delivery Confirmed', 'Cancelled', 'Returned')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('Unpaid', 'Partially Paid', 'Paid', 'Refunded', 'Payment Failed')),
  vehicle_ref TEXT,
  delivery_partner TEXT,
  tracking_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outlet_orders_shop ON public.outlet_orders(shop_id, status);
CREATE INDEX IF NOT EXISTS idx_outlet_orders_mfg ON public.outlet_orders(manufacturer_id, status);

-- Enable RLS
ALTER TABLE public.shop_owner_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_outlet_shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outlet_stock_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outlet_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outlet_orders ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Shop owners manage own profile" ON public.shop_owner_profiles;
CREATE POLICY "Shop owners manage own profile" ON public.shop_owner_profiles
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Manufacturers and linked shop owners access outlet shops" ON public.manufacturer_outlet_shops;
CREATE POLICY "Manufacturers and linked shop owners access outlet shops" ON public.manufacturer_outlet_shops
  FOR ALL TO authenticated
  USING (manufacturer_id = auth.uid() OR linked_user_id = auth.uid())
  WITH CHECK (manufacturer_id = auth.uid() OR linked_user_id = auth.uid());

DROP POLICY IF EXISTS "Authenticated users access outlet stock offers" ON public.outlet_stock_offers;
CREATE POLICY "Authenticated users access outlet stock offers" ON public.outlet_stock_offers
  FOR ALL TO authenticated
  USING (true)
  WITH CHECK (manufacturer_id = auth.uid());

DROP POLICY IF EXISTS "Shops and manufacturers access outlet requests" ON public.outlet_requests;
CREATE POLICY "Shops and manufacturers access outlet requests" ON public.outlet_requests
  FOR ALL TO authenticated
  USING (manufacturer_id = auth.uid() OR shop_id IN (SELECT id FROM public.manufacturer_outlet_shops WHERE linked_user_id = auth.uid()))
  WITH CHECK (manufacturer_id = auth.uid() OR shop_id IN (SELECT id FROM public.manufacturer_outlet_shops WHERE linked_user_id = auth.uid()));

DROP POLICY IF EXISTS "Shops and manufacturers access outlet orders" ON public.outlet_orders;
CREATE POLICY "Shops and manufacturers access outlet orders" ON public.outlet_orders
  FOR ALL TO authenticated
  USING (manufacturer_id = auth.uid() OR shop_id IN (SELECT id FROM public.manufacturer_outlet_shops WHERE linked_user_id = auth.uid()))
  WITH CHECK (manufacturer_id = auth.uid() OR shop_id IN (SELECT id FROM public.manufacturer_outlet_shops WHERE linked_user_id = auth.uid()));

COMMIT;
