-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU – COMPLETE SUPABASE MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Preserves all 56 existing rows in public.customer_products and existing data.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Profile Role Column, Avatar & Admin Allowlist
ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer'
    CHECK (role IN ('customer', 'supplier', 'manufacturer', 'admin')),
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;

-- Security helper functions (SECURITY DEFINER avoids recursive RLS lookups)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.customer_profiles WHERE id = auth.uid() AND role = 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_b2b_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.customer_profiles
      WHERE id = auth.uid() AND role IN ('supplier', 'manufacturer', 'admin')
    )
  );
$$;

-- Prevent non-admin users from self-escalating customer_profiles.role to 'admin'
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
BEGIN
  is_client_caller :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'admin' AND is_client_caller AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only an administrator may assign admin role'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF is_client_caller AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only an administrator may change profile role'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_non_admin_role_change ON public.customer_profiles;
CREATE TRIGGER trg_prevent_non_admin_role_change
  BEFORE INSERT OR UPDATE ON public.customer_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_non_admin_role_change();

-- Harden signup trigger: never trust client-supplied 'admin' role
CREATE OR REPLACE FUNCTION public.handle_new_customer_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  safe_role TEXT;
BEGIN
  safe_role := CASE
    WHEN COALESCE(NEW.raw_user_meta_data->>'role', 'customer') IN ('supplier', 'manufacturer')
      THEN NEW.raw_user_meta_data->>'role'
    ELSE 'customer'
  END;

  INSERT INTO public.customer_profiles (id, full_name, email, mobile, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data->>'mobile',
    safe_role
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- Admin RLS for admin_users & customer_profiles
DROP POLICY IF EXISTS "Users can check own admin status" ON public.admin_users;
CREATE POLICY "Users can check own admin status"
  ON public.admin_users FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage admin_users" ON public.admin_users;
CREATE POLICY "Admins manage admin_users"
  ON public.admin_users FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins read and manage all profiles" ON public.customer_profiles;
CREATE POLICY "Admins read and manage all profiles"
  ON public.customer_profiles FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 2. Categories & Product Images (Preserves all 56 existing customer_products)
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read categories" ON public.categories;
CREATE POLICY "Public can read categories"
  ON public.categories FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage categories" ON public.categories;
CREATE POLICY "Admins manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

ALTER TABLE public.customer_products
  ADD COLUMN IF NOT EXISTS category_id TEXT REFERENCES public.categories(id) ON DELETE SET NULL;

INSERT INTO public.categories (id, name, slug, description, display_order)
VALUES
  ('cat-mango', 'Mango', 'mango', 'Sun-cured Andhra Avakaya, Magaya, and regional raw mango pickles', 1),
  ('cat-lemon', 'Lemon', 'lemon', 'Traditional Nimbu, sweet jaggery lemon, and citrus preserves', 2),
  ('cat-chilli', 'Chilli', 'chilli', 'Guntur Pandu Mirchi and fiery green/red chilli pickles', 3),
  ('cat-vegetable', 'Vegetable', 'vegetable', 'Country tomato, garlic, ginger, and seasonal vegetable pickles', 4),
  ('cat-gongura', 'Gongura', 'gongura', 'Tangy red-stem sorrel leaves and leafy regional classics', 5),
  ('cat-fruit', 'Fruit', 'fruit', 'Amla, raw jackfruit, wood apple, and orchard fruit pickles', 6),
  ('cat-non-veg', 'Non-Veg', 'non-veg', 'Homestyle chicken, mutton, prawn, and fish pickles', 7),
  ('cat-special', 'Special', 'special', 'Heritage and festive regional pickle specialties', 8)
ON CONFLICT (id) DO NOTHING;

UPDATE public.customer_products p
SET category_id = c.id
FROM public.categories c
WHERE p.category = c.name AND p.category_id IS NULL;

-- Admin policies for managing customer_products without affecting public read
DROP POLICY IF EXISTS "Admins manage customer products" ON public.customer_products;
CREATE POLICY "Admins manage customer products"
  ON public.customer_products FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL REFERENCES public.customer_products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Product jar',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, sort_order)
);

ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read product images" ON public.product_images;
CREATE POLICY "Public can read product images"
  ON public.product_images FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins manage product images" ON public.product_images;
CREATE POLICY "Admins manage product images"
  ON public.product_images FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Populate gallery rows for all 56 existing products without altering product rows
INSERT INTO public.product_images (product_id, image_url, label, sort_order, is_primary)
SELECT id, image, 'Product jar', 0, true
FROM public.customer_products
ON CONFLICT (product_id, sort_order) DO NOTHING;

INSERT INTO public.product_images (product_id, image_url, label, sort_order, is_primary)
SELECT
  id,
  CASE category
    WHEN 'Mango' THEN 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85'
    WHEN 'Lemon' THEN 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb5?auto=format&fit=crop&w=700&q=80'
    WHEN 'Gongura' THEN 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85'
    WHEN 'Chilli' THEN 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80'
    ELSE 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80'
  END,
  'Key ingredient',
  1,
  false
FROM public.customer_products
ON CONFLICT (product_id, sort_order) DO NOTHING;

INSERT INTO public.product_images (product_id, image_url, label, sort_order, is_primary)
SELECT
  id,
  'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80',
  'Whole spices',
  2,
  false
FROM public.customer_products
ON CONFLICT (product_id, sort_order) DO NOTHING;

-- 3. Normalized Order Items & Admin Support Oversight
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  maker TEXT NOT NULL DEFAULT '',
  size_label TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  image TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, product_id, size_label)
);

ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers read own order items" ON public.order_items;
CREATE POLICY "Customers read own order items"
  ON public.order_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.customer_orders o
      WHERE o.id = order_id AND o.user_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Customers insert own order items" ON public.order_items;
CREATE POLICY "Customers insert own order items"
  ON public.order_items FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.customer_orders o
      WHERE o.id = order_id AND o.user_id = auth.uid()
    )
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admins manage all order items" ON public.order_items;
CREATE POLICY "Admins manage all order items"
  ON public.order_items FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Backfill order_items from any existing customer_orders.items JSONB
INSERT INTO public.order_items (order_id, product_id, product_name, maker, size_label, unit_price, quantity, image)
SELECT
  o.id,
  COALESCE(item->>'productId', 'unknown'),
  COALESCE(item->>'name', 'Pickle Jar'),
  COALESCE(item->>'maker', ''),
  COALESCE(item->>'sizeLabel', '500 g'),
  GREATEST(0, COALESCE((item->>'unitPrice')::integer, 0)),
  GREATEST(1, COALESCE((item->>'quantity')::integer, 1)),
  COALESCE(item->>'image', '')
FROM public.customer_orders o
CROSS JOIN LATERAL jsonb_array_elements(o.items) AS item
ON CONFLICT (order_id, product_id, size_label) DO NOTHING;

ALTER TABLE public.customer_complaints
  ADD COLUMN IF NOT EXISTS attachment_url TEXT;

-- Admin oversight on orders, returns, complaints, addresses
DROP POLICY IF EXISTS "Admins manage all customer orders" ON public.customer_orders;
CREATE POLICY "Admins manage all customer orders"
  ON public.customer_orders FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage all customer returns" ON public.customer_returns;
CREATE POLICY "Admins manage all customer returns"
  ON public.customer_returns FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage all customer complaints" ON public.customer_complaints;
CREATE POLICY "Admins manage all customer complaints"
  ON public.customer_complaints FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins read customer addresses" ON public.customer_addresses;
CREATE POLICY "Admins read customer addresses"
  ON public.customer_addresses FOR SELECT TO authenticated
  USING (public.is_admin());

-- 4. Performance & Relational Indexes
CREATE INDEX IF NOT EXISTS idx_customer_products_category ON public.customer_products (category, is_available);
CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON public.product_images (product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON public.customer_addresses (user_id);
CREATE INDEX IF NOT EXISTS idx_customer_wishlist_user ON public.customer_wishlist (user_id);
CREATE INDEX IF NOT EXISTS idx_customer_cart_user ON public.customer_cart_items (user_id);
CREATE INDEX IF NOT EXISTS idx_customer_orders_user_created ON public.customer_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_customer_returns_user_created ON public.customer_returns (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_complaints_user_created ON public.customer_complaints (user_id, created_at DESC);

-- 5. Supplier, Manufacturer & Shared Operations Tables
CREATE TABLE IF NOT EXISTS public.supplier_ingredients (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  grade TEXT NOT NULL,
  lot_id TEXT NOT NULL,
  available_kg INTEGER NOT NULL DEFAULT 0 CHECK (available_kg >= 0),
  reserved_kg INTEGER NOT NULL DEFAULT 0 CHECK (reserved_kg >= 0),
  min_order_kg INTEGER NOT NULL DEFAULT 0,
  price_per_kg INTEGER NOT NULL CHECK (price_per_kg >= 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'quintal', 'L')),
  status TEXT NOT NULL CHECK (status IN ('Available', 'Low stock', 'Unavailable')),
  origin TEXT NOT NULL,
  lead_time TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  image TEXT NOT NULL,
  description TEXT NOT NULL,
  last_updated TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quotations (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  manufacturer_name TEXT NOT NULL,
  location TEXT NOT NULL,
  ingredient_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  quantity_kg INTEGER NOT NULL CHECK (quantity_kg > 0),
  delivery_by TEXT NOT NULL,
  deadline TEXT NOT NULL,
  time_remaining TEXT NOT NULL,
  packaging TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('NEW', 'DRAFT', 'SUBMITTED', 'ACCEPTED', 'DECLINED')),
  quality_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,
  manufacturer_note TEXT NOT NULL DEFAULT '',
  offered_price_per_kg INTEGER,
  delivery_charge INTEGER,
  payment_terms TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.supplier_orders (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  manufacturer_name TEXT NOT NULL,
  address TEXT NOT NULL,
  created_date TEXT NOT NULL,
  delivery_by TEXT NOT NULL,
  ingredient_name TEXT NOT NULL,
  grade TEXT NOT NULL,
  lot_id TEXT NOT NULL,
  quantity_kg INTEGER NOT NULL CHECK (quantity_kg > 0),
  price_per_kg INTEGER NOT NULL CHECK (price_per_kg >= 0),
  delivery_charge INTEGER NOT NULL DEFAULT 0,
  total_value INTEGER NOT NULL CHECK (total_value >= 0),
  payment_terms TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('NEW', 'CONFIRMED', 'PREPARING', 'DISPATCHED', 'COMPLETED')),
  image TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  order_id TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  ingredient_summary TEXT NOT NULL,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  dispatched_date TEXT NOT NULL,
  expected_date TEXT NOT NULL,
  vehicle_ref TEXT NOT NULL,
  packages TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('IN TRANSIT', 'DELIVERED', 'PREPARING')),
  current_step_index INTEGER NOT NULL DEFAULT 0,
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.quality_records (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ingredient_name TEXT NOT NULL,
  lot_id TEXT NOT NULL,
  origin TEXT NOT NULL,
  inspection_date TEXT NOT NULL,
  moisture_pct TEXT NOT NULL,
  grade_result TEXT NOT NULL,
  certificate_no TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACCEPTED', 'REVIEW DUE', 'ISSUE')),
  image TEXT NOT NULL,
  inspector TEXT NOT NULL,
  notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  po_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  due_label TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Pending', 'Overdue', 'Paid')),
  issued_date TEXT NOT NULL,
  gstin TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.production_batches (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  recipe_version TEXT NOT NULL,
  target_kg INTEGER NOT NULL CHECK (target_kg > 0),
  actual_kg INTEGER NOT NULL DEFAULT 0,
  operator TEXT NOT NULL,
  started_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('QUALITY REVIEW', 'IN PROGRESS', 'PLANNED', 'AWAITING APPROVAL', 'COMPLETED', 'BLOCKED')),
  validations JSONB NOT NULL DEFAULT '[]'::jsonb,
  lots_used JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finished_goods (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT NOT NULL UNIQUE,
  jar_size TEXT NOT NULL,
  in_stock_jars INTEGER NOT NULL DEFAULT 0,
  reserved_jars INTEGER NOT NULL DEFAULT 0,
  selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
  batch_ref TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Available', 'Low stock')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.manufacturer_complaints (
  id TEXT PRIMARY KEY,
  product_name TEXT NOT NULL,
  quote TEXT NOT NULL,
  suggested_category TEXT NOT NULL,
  linked_batch TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('HIGH', 'REVIEW', 'RESOLVED')),
  customer_city TEXT NOT NULL,
  date_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT NOT NULL,
  timestamp_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id TEXT PRIMARY KEY,
  initials TEXT NOT NULL,
  party_name TEXT NOT NULL,
  last_message TEXT NOT NULL,
  timestamp_label TEXT NOT NULL,
  unread_count INTEGER NOT NULL DEFAULT 0,
  linked_record_id TEXT NOT NULL,
  linked_record_type TEXT NOT NULL CHECK (linked_record_type IN ('PO', 'QT', 'INV')),
  role_context TEXT NOT NULL CHECK (role_context IN ('supplier', 'manufacturer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sender_side TEXT NOT NULL CHECK (sender_side IN ('me', 'them')),
  text TEXT NOT NULL,
  time_label TEXT NOT NULL,
  state TEXT CHECK (state IN ('Sent', 'Delivered', 'Read')),
  attachment_type TEXT CHECK (attachment_type IN ('photo', 'document')),
  attachment_title TEXT,
  attachment_subtitle TEXT,
  attachment_image TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('customer', 'supplier', 'manufacturer')),
  icon TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  time_label TEXT NOT NULL,
  target_route TEXT NOT NULL,
  unread BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on B2B & shared tables
ALTER TABLE public.supplier_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.production_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finished_goods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- B2B Policies: strictly require Supplier, Manufacturer, or Admin role
DROP POLICY IF EXISTS "B2B manage supplier_ingredients" ON public.supplier_ingredients;
CREATE POLICY "B2B manage supplier_ingredients"
  ON public.supplier_ingredients FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage quotations" ON public.quotations;
CREATE POLICY "B2B manage quotations"
  ON public.quotations FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage supplier_orders" ON public.supplier_orders;
CREATE POLICY "B2B manage supplier_orders"
  ON public.supplier_orders FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage shipments" ON public.shipments;
CREATE POLICY "B2B manage shipments"
  ON public.shipments FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage quality_records" ON public.quality_records;
CREATE POLICY "B2B manage quality_records"
  ON public.quality_records FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage invoices" ON public.invoices;
CREATE POLICY "B2B manage invoices"
  ON public.invoices FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage production_batches" ON public.production_batches;
CREATE POLICY "B2B manage production_batches"
  ON public.production_batches FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage finished_goods" ON public.finished_goods;
CREATE POLICY "B2B manage finished_goods"
  ON public.finished_goods FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage manufacturer_complaints" ON public.manufacturer_complaints;
CREATE POLICY "B2B manage manufacturer_complaints"
  ON public.manufacturer_complaints FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B read and append audit_logs" ON public.audit_logs;
CREATE POLICY "B2B read and append audit_logs"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B insert audit_logs" ON public.audit_logs;
CREATE POLICY "B2B insert audit_logs"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "Admins manage audit_logs" ON public.audit_logs;
CREATE POLICY "Admins manage audit_logs"
  ON public.audit_logs FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "B2B manage conversations" ON public.conversations;
CREATE POLICY "B2B manage conversations"
  ON public.conversations FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "B2B manage chat_messages" ON public.chat_messages;
CREATE POLICY "B2B manage chat_messages"
  ON public.chat_messages FOR ALL TO authenticated
  USING (public.is_b2b_user()) WITH CHECK (public.is_b2b_user());

DROP POLICY IF EXISTS "Users read own or role notifications" ON public.notifications;
CREATE POLICY "Users read own or role notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND (role = 'customer' OR public.is_b2b_user()))
  );

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND (role = 'customer' OR public.is_b2b_user()))
  )
  WITH CHECK (
    public.is_admin()
    OR user_id = auth.uid()
    OR (user_id IS NULL AND (role = 'customer' OR public.is_b2b_user()))
  );

DROP POLICY IF EXISTS "Admins manage all notifications" ON public.notifications;
CREATE POLICY "Admins manage all notifications"
  ON public.notifications FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Grants for all new and existing tables
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.categories, public.customer_products, public.product_images TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.customer_products,
  public.categories,
  public.product_images,
  public.admin_users,
  public.customer_profiles,
  public.customer_addresses,
  public.customer_wishlist,
  public.customer_cart_items,
  public.customer_orders,
  public.order_items,
  public.customer_returns,
  public.customer_complaints,
  public.supplier_ingredients,
  public.quotations,
  public.supplier_orders,
  public.shipments,
  public.quality_records,
  public.invoices,
  public.production_batches,
  public.finished_goods,
  public.manufacturer_complaints,
  public.audit_logs,
  public.conversations,
  public.chat_messages,
  public.notifications
TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 6. Supabase Storage Buckets & Policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp']),
  ('customer-uploads', 'customer-uploads', false, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read product images storage" ON storage.objects;
CREATE POLICY "Public read product images storage"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Admins manage product images storage" ON storage.objects;
CREATE POLICY "Admins manage product images storage"
  ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

DROP POLICY IF EXISTS "Customers read own uploads storage" ON storage.objects;
CREATE POLICY "Customers read own uploads storage"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'customer-uploads' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
      OR (public.is_b2b_user() AND (storage.foldername(name))[1] = 'b2b')
    )
  );

DROP POLICY IF EXISTS "Customers insert own uploads storage" ON storage.objects;
CREATE POLICY "Customers insert own uploads storage"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'customer-uploads' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Customers update own uploads storage" ON storage.objects;
CREATE POLICY "Customers update own uploads storage"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'customer-uploads' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'customer-uploads' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Customers delete own uploads storage" ON storage.objects;
CREATE POLICY "Customers delete own uploads storage"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'customer-uploads' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

-- 7. Idempotent B2B & Shared Operational Seed Data

INSERT INTO public.supplier_ingredients (id, name, category, grade, lot_id, available_kg, reserved_kg, min_order_kg, price_per_kg, unit, status, origin, lead_time, valid_until, image, description, last_updated) VALUES
  ('ing-mango', 'Raw Mango', 'Fruit & vegetables', 'Totapuri · Grade A', 'LOT-MNG-2026-032', 2840, 620, 100, 42, 'kg', 'Available', 'Chittoor, Andhra Pradesh', '2–3 working days', '2026-06-30', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85', 'Firm, mature green Totapuri mangoes · 80–120 g each, freshly harvested and sorted.', '16 Jun 2026'),
  ('ing-chilli', 'Green Chilli', 'Spices', 'Guntur Sannam', 'LOT-GCH-2026-018', 480, 180, 50, 68, 'kg', 'Low stock', 'Guntur, Andhra Pradesh', '1–2 working days', '2026-06-25', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'High-pungency Guntur green chillies packed in breathable mesh bags.', '15 Jun 2026'),
  ('ing-lemon', 'Lemon', 'Fruit & vegetables', 'Seedless · Grade A', 'LOT-LEM-2026-011', 1260, 300, 100, 54, 'kg', 'Available', 'Tirupati, Andhra Pradesh', '2–3 working days', '2026-07-05', 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb5?auto=format&fit=crop&w=700&q=80', 'Thin-skinned juicy Kagzi lemons graded for uniform curing.', '15 Jun 2026'),
  ('ing-gongura', 'Gongura Leaves', 'Fruit & vegetables', 'Red stem', 'LOT-GON-2026-009', 0, 0, 50, 36, 'kg', 'Unavailable', 'Nellore, Andhra Pradesh', '3–4 working days', '2026-06-22', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Tender red-stem sorrel leaves harvested early morning.', '12 Jun 2026'),
  ('ing-mustard', 'Mustard Seeds', 'Spices', 'Bold Brown · Cleaned', 'LOT-MST-2026-014', 900, 120, 50, 94, 'kg', 'Available', 'Kurnool, Andhra Pradesh', '2–3 working days', '2026-08-15', 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80', 'Machine-cleaned bold mustard seeds suitable for traditional pickle flour.', '14 Jun 2026'),
  ('ing-groundnut-oil', 'Groundnut Oil', 'Oil', 'Cold-pressed · Unrefined', 'LOT-OIL-2026-021', 640, 160, 100, 178, 'L', 'Available', 'Anantapur, Andhra Pradesh', '2–3 working days', '2026-09-01', 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80', 'First-press wood-churned groundnut oil in food-grade 20L drums.', '15 Jun 2026')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quotations (id, manufacturer_name, location, ingredient_name, grade, quantity_kg, delivery_by, deadline, time_remaining, packaging, status, quality_requirements, manufacturer_note, offered_price_per_kg, delivery_charge, payment_terms) VALUES
  ('QT-2026-0042', 'Sri Lakshmi Foods', 'Hyderabad, Telangana', 'Raw Mango', 'Totapuri · Grade A', 1500, '20 Jun 2026', 'Today, 5:00 PM', '4h 18m', 'Ventilated crates', 'NEW', '["Harvested within the last 5 days","No visible damage or pest infestation","Lot traceability record required"]'::jsonb, 'Regular monthly requirement if the first supply meets agreed specifications.', NULL, NULL, NULL),
  ('QT-2026-0045', 'Andhra Achar Co.', 'Guntur, Andhra Pradesh', 'Green Chilli', 'Guntur Sannam', 400, '24 Jun 2026', 'Tomorrow, 2:00 PM', '22h 40m', 'Mesh sacks (25 kg)', 'NEW', '["Moisture under 12% surface dry","Stalks intact, zero bruising","FPO lot tag on each sack"]'::jsonb, 'Priority dispatch required for July seasonal production run.', NULL, NULL, NULL),
  ('QT-2026-0038', 'Godavari Kitchens', 'Rajahmundry, Andhra Pradesh', 'Lemon', 'Seedless · Grade A', 800, '22 Jun 2026', '14 Jun 2026', 'Submitted', 'Perforated crates', 'SUBMITTED', '["Uniform yellow-green ripeness","Zero blemishes"]'::jsonb, 'Awaiting buyer confirmation on freight charges.', 53, 3200, '50% advance, balance in 15 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.supplier_orders (id, manufacturer_name, address, created_date, delivery_by, ingredient_name, grade, lot_id, quantity_kg, price_per_kg, delivery_charge, total_value, payment_terms, status, image) VALUES
  ('PO-2026-0084', 'Sri Lakshmi Foods', 'Jeedimetla Industrial Area, Hyderabad 500055', '16 Jun 2026', '20 June 2026', 'Raw Mango', 'Totapuri · Grade A', 'LOT-MNG-2026-032', 1200, 42, 4000, 54400, '50% advance · Balance within 15 days of accepted delivery.', 'NEW', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85'),
  ('PO-2026-0079', 'Telangana Traditional Foods', 'Kazipet Food Park, Warangal 506003', '14 Jun 2026', '19 June 2026', 'Green Chilli', 'Guntur Sannam', 'LOT-GCH-2026-018', 300, 68, 1800, 22200, '100% within 15 days of goods receipt.', 'PREPARING', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80'),
  ('PO-2026-0071', 'Godavari Kitchens', 'Dowleswaram Industrial Estate, Rajahmundry 533125', '06 Jun 2026', '10 June 2026', 'Lemon', 'Seedless · Grade A', 'LOT-LEM-2026-011', 1000, 54, 2200, 56200, '50% advance · Balance on delivery.', 'COMPLETED', 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb5?auto=format&fit=crop&w=700&q=80')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.shipments (id, order_id, buyer_name, ingredient_summary, origin, destination, dispatched_date, expected_date, vehicle_ref, packages, status, current_step_index, steps) VALUES
  ('SHP-2026-0021', 'PO-2026-0084', 'Sri Lakshmi Foods', '1,200 kg Raw Mango', 'Chittoor, Andhra Pradesh', 'Sri Lakshmi Foods, Hyderabad', '18 June', '20 June', 'AP 03 TX 4582', '60 crates', 'IN TRANSIT', 4, '[{"label":"Order confirmed","timestamp":"16 Jun, 11:20 AM","completed":true},{"label":"Preparing","timestamp":"17 Jun, 9:15 AM","completed":true},{"label":"Ready for dispatch","timestamp":"18 Jun, 7:40 AM","completed":true},{"label":"Dispatched","timestamp":"18 Jun, 10:05 AM","completed":true},{"label":"In transit","timestamp":"Updated today, 8:15 AM","completed":true,"current":true,"note":"Shipment has departed Kurnool transit point. Expected on schedule."},{"label":"Delivered","timestamp":"Awaiting receipt confirmation","completed":false}]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.quality_records (id, ingredient_name, lot_id, origin, inspection_date, moisture_pct, grade_result, certificate_no, status, image, inspector, notes) VALUES
  ('QC-2026-091', 'Raw Mango', 'LOT-MNG-2026-032', 'Chittoor, Andhra Pradesh', '15 Jun 2026', '79.4%', 'Grade A · Firmness 9.1/10', 'FPO-QC-AP-2026-032', 'ACCEPTED', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85', 'R. Venkata Rao (FPO QA Lead)', 'Zero pest marks, uniform Totapuri maturity verified across 12 crate samples.'),
  ('QC-2026-088', 'Green Chilli', 'LOT-GCH-2026-018', 'Guntur, Andhra Pradesh', '12 Jun 2026', '11.8%', 'Grade A · Pending periodic check', 'FPO-QC-AP-2026-018', 'REVIEW DUE', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'S. Padmavathi', 'Re-inspection due prior to dispatch of PO-2026-0079.'),
  ('QC-2026-084', 'Lemon', 'LOT-LEM-2026-011', 'Tirupati, Andhra Pradesh', '15 Jun 2026', '84.2%', 'Seedless · Grade A', 'FPO-QC-AP-2026-011', 'ACCEPTED', 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb5?auto=format&fit=crop&w=700&q=80', 'R. Venkata Rao (FPO QA Lead)', 'Juice yield and peel thickness passed all buyer specifications.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.invoices (id, buyer_name, po_id, amount, due_label, status, issued_date, gstin) VALUES
  ('INV-2026-0017', 'Sri Lakshmi Foods', 'PO-2026-0071', 54200, 'Due 24 Jun', 'Pending', '10 Jun 2026', '36AABCS1429B1Z5'),
  ('INV-2026-0013', 'Andhra Achar Co.', 'PO-2026-0068', 18200, 'Overdue by 6 days', 'Overdue', '26 May 2026', '37AAACA8821D1Z2'),
  ('INV-2026-0011', 'Godavari Kitchens', 'PO-2026-0062', 86400, 'Paid 8 Jun', 'Paid', '24 May 2026', '37AABCG5512H1Z9')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.production_batches (id, product_name, recipe_version, target_kg, actual_kg, operator, started_at, status, validations, lots_used) VALUES
  ('BAT-AVA-260616-03', 'Avakaya Mango Pickle', 'Recipe v3.2', 80, 45, 'R. Prasad', 'Today, 8:10 AM', 'QUALITY REVIEW', '[{"id":"v1","title":"Required ingredients recorded","detail":"6 of 6","status":"PASS"},{"id":"v2","title":"Source lots documented","detail":"6 of 6","status":"PASS"},{"id":"v3","title":"Salt quantity tolerance","detail":"Actual 4.8 kg · Configured 3.8–4.4 kg","status":"FAIL"},{"id":"v4","title":"Final quality review","detail":"Authorized reviewer required","status":"NOT CHECKED"}]'::jsonb, '[{"ingredient":"Raw Mango","lotId":"LOT-MNG-2026-032","quantityLabel":"34 kg"},{"ingredient":"Mustard Seeds","lotId":"LOT-MST-2026-014","quantityLabel":"2.4 kg"},{"ingredient":"Groundnut Oil","lotId":"LOT-OIL-2026-021","quantityLabel":"8 L"},{"ingredient":"Red Chilli Powder","lotId":"LOT-RCP-2026-007","quantityLabel":"3.6 kg"},{"ingredient":"Turmeric & Fenugreek","lotId":"LOT-TUR-2026-012","quantityLabel":"1.8 kg"},{"ingredient":"Rock Salt","lotId":"LOT-SLT-2026-003","quantityLabel":"4.8 kg"}]'::jsonb),
  ('BAT-LEM-260616-01', 'Classic Lemon Pickle', 'Recipe v2.1', 50, 30, 'K. Madhavi', 'Today, 6:45 AM', 'IN PROGRESS', '[{"id":"v1","title":"Required ingredients recorded","detail":"5 of 5","status":"PASS"},{"id":"v2","title":"Source lots documented","detail":"5 of 5","status":"PASS"},{"id":"v3","title":"Salt quantity tolerance","detail":"Actual 3.1 kg · Configured 2.8–3.3 kg","status":"PASS"},{"id":"v4","title":"Final quality review","detail":"Pending batch completion","status":"NOT CHECKED"}]'::jsonb, '[{"ingredient":"Lemon","lotId":"LOT-LEM-2026-011","quantityLabel":"24 kg"},{"ingredient":"Groundnut Oil","lotId":"LOT-OIL-2026-021","quantityLabel":"4 L"}]'::jsonb),
  ('BAT-TOM-260615-04', 'Spicy Tomato Pickle', 'Recipe v1.8', 60, 60, 'M. Srinivas', 'Yesterday, 2:00 PM', 'AWAITING APPROVAL', '[{"id":"v1","title":"Required ingredients recorded","detail":"6 of 6","status":"PASS"},{"id":"v2","title":"Source lots documented","detail":"6 of 6","status":"PASS"},{"id":"v3","title":"Acidity / pH tolerance","detail":"pH 3.8 · Configured ≤ 4.1","status":"PASS"},{"id":"v4","title":"Final quality review","detail":"Ready for release sign-off","status":"NOT CHECKED"}]'::jsonb, '[{"ingredient":"Red Chilli Powder","lotId":"LOT-RCP-2026-007","quantityLabel":"4.5 kg"},{"ingredient":"Groundnut Oil","lotId":"LOT-OIL-2026-021","quantityLabel":"10 L"}]'::jsonb),
  ('BAT-GON-260617-02', 'Gongura Pickle', 'Recipe v2.4', 40, 0, 'R. Prasad', 'Scheduled Tomorrow, 7:30 AM', 'PLANNED', '[{"id":"v1","title":"Required ingredients recorded","detail":"Pending batch start","status":"NOT CHECKED"},{"id":"v2","title":"Source lots documented","detail":"Pending allocation","status":"NOT CHECKED"}]'::jsonb, '[]'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.finished_goods (id, name, sku, jar_size, in_stock_jars, reserved_jars, selling_price, batch_ref, status) VALUES
  ('fg-avakaya-500', 'Andhra Avakaya Mango Pickle', 'SKU-AVA-500G', '500 g glass jar', 240, 180, 249, 'BAT-AVA-260610-02', 'Available'),
  ('fg-lemon-500', 'Classic Lemon Pickle', 'SKU-LEM-500G', '500 g glass jar', 145, 60, 199, 'BAT-LEM-260612-01', 'Available'),
  ('fg-gongura-250', 'Gongura Pickle', 'SKU-GON-250G', '250 g glass jar', 42, 30, 149, 'BAT-GON-260608-03', 'Low stock')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.manufacturer_complaints (id, product_name, quote, suggested_category, linked_batch, severity, customer_city, date_label) VALUES
  ('CMP-2026-1042', 'Avakaya Mango Pickle', '“Tasted much saltier than my previous jar.”', 'Suggested: Taste · Too salty', 'BAT-AVA-260610-02', 'REVIEW', 'Hyderabad', '15 Jun 2026'),
  ('CMP-2026-1038', 'Classic Lemon Pickle', '“Oil leaked inside the delivery box.”', 'Suggested: Packaging · Leakage', 'BAT-LEM-260605-01', 'HIGH', 'Bengaluru', '14 Jun 2026')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.audit_logs (id, actor, action, target_id, timestamp_label) VALUES
  ('aud-1', 'K. Narayana (Owner)', 'Flagged salt tolerance variance for review', 'BAT-AVA-260616-03', '16 Jun 2026 · 10:15 AM'),
  ('aud-2', 'R. Prasad (QA)', 'Verified raw material lot documentation', 'LOT-MNG-2026-032', '16 Jun 2026 · 8:05 AM')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.conversations (id, initials, party_name, last_message, timestamp_label, unread_count, linked_record_id, linked_record_type, role_context) VALUES
  ('conv-1', 'SL', 'Sri Lakshmi Foods', 'Can you confirm the crate dimensions and delivery window?', '10:38 AM', 2, 'PO-2026-0084', 'PO', 'supplier'),
  ('conv-2', 'AT', 'Andhra Traditional Foods', 'Thanks, we’ll review the revised price.', 'Yesterday', 0, 'QT-2026-0045', 'QT', 'supplier'),
  ('conv-3', 'GK', 'Godavari Kitchens', 'Invoice verification is now complete.', 'Mon', 0, 'INV-2026-0011', 'INV', 'supplier'),
  ('conv-4', 'GH', 'GreenHarvest FPO', 'Yes, 1,200 kg from LOT-MNG-2026-032 is reserved and available.', '10:42 AM', 3, 'PO-2026-0084', 'PO', 'manufacturer'),
  ('conv-5', 'RG', 'Rayalaseema Growers', 'I’ve attached the updated quotation.', 'Yesterday', 0, 'QT-2026-0045', 'QT', 'manufacturer'),
  ('conv-6', 'GF', 'Godavari Farm Collective', 'The quality document is ready for review.', 'Mon', 0, 'QT-2026-0038', 'QT', 'manufacturer')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.chat_messages (id, conversation_id, sender_side, text, time_label, state, attachment_type, attachment_title, attachment_subtitle, attachment_image) VALUES
  ('msg-1', 'conv-1', 'them', 'Hello, we’re reviewing the Raw Mango requirement for PO-2026-0084.', '10:18 AM', NULL, NULL, NULL, NULL, NULL),
  ('msg-2', 'conv-1', 'me', 'Yes, 1,200 kg from LOT-MNG-2026-032 is reserved and available.', '10:24 AM', 'Read', NULL, NULL, NULL, NULL),
  ('msg-3', 'conv-1', 'me', 'Sample photos from Chittoor grading yard.', '10:28 AM', 'Read', 'photo', 'Ingredient sample photos', '3 images · Uploaded', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85'),
  ('msg-4', 'conv-1', 'me', 'Quality_Record_LOT-MNG-032.pdf', '10:31 AM', 'Delivered', 'document', 'Quality_Record_LOT-MNG-032.pdf', NULL, NULL),
  ('msg-5', 'conv-1', 'them', 'Can you confirm the crate dimensions and delivery window?', '10:38 AM', NULL, NULL, NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.notifications (id, role, icon, title, body, time_label, target_route, unread) VALUES
  ('notif-c1', 'customer', 'receipt-outline', 'Order dispatched', 'Order #PP-C-284910 has a new recorded update.', '12 min ago', '/customer/tracking/PP-C-284910', true),
  ('notif-c2', 'customer', 'alert-circle-outline', 'Complaint response', 'More information was requested for #CR-2026-1028.', '2 hours ago', '/customer/complaints', true),
  ('notif-c3', 'customer', 'heart-outline', 'Saved product available', 'Classic Lemon Pickle is available again.', 'Yesterday', '/customer/(tabs)/explore', false),
  ('notif-s1', 'supplier', 'chatbubble-ellipses-outline', 'New message from Sri Lakshmi Foods', 'Can you confirm the crate dimensions for PO-2026-0084?', '5 min ago', '/shared/chat', true),
  ('notif-s2', 'supplier', 'document-text-outline', 'New quotation request', 'Sri Lakshmi Foods needs 1,500 kg Raw Mango. Respond by 5 PM.', '12 min ago', '/supplier/quotations', true),
  ('notif-s3', 'supplier', 'clipboard-outline', 'Purchase order received', 'PO-2026-0084 is awaiting your confirmation.', '1 hour ago', '/supplier/order/PO-2026-0084', true),
  ('notif-s4', 'supplier', 'car-outline', 'Delivery update', 'Shipment SHP-2026-0021 departed Kurnool transit point.', '3 hours ago', '/supplier/(tabs)/deliveries', false),
  ('notif-m1', 'manufacturer', 'chatbubble-ellipses-outline', 'New message from GreenHarvest FPO', '1,200 kg is reserved for PO-2026-0084.', '4 min ago', '/shared/chat', true),
  ('notif-m2', 'manufacturer', 'warning-outline', 'Batch review required', 'BAT-AVA-260616-03 has a failed configured check.', '8 min ago', '/manufacturer/batch/BAT-AVA-260616-03', true),
  ('notif-m3', 'manufacturer', 'cube-outline', 'Low-stock risk', 'Green Chilli is below its configured reorder point.', '1 hour ago', '/manufacturer/(tabs)/inventory', true),
  ('notif-m4', 'manufacturer', 'document-text-outline', 'Quotation received', 'GreenHarvest FPO responded to QT-2026-0042.', '3 hours ago', '/manufacturer/quotation-comparison', false)
ON CONFLICT (id) DO NOTHING;
