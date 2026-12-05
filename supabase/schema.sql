-- MA INTI PACHALLU (Customer Role) Supabase Schema & Row Level Security
-- Run this script in your Supabase Dashboard -> SQL Editor.

-- 1. Products catalog (Publicly readable)
CREATE TABLE IF NOT EXISTS public.customer_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  category TEXT NOT NULL,
  spice_level TEXT NOT NULL,
  tangy_level TEXT NOT NULL,
  price INTEGER NOT NULL,
  weight_label TEXT NOT NULL,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.8,
  reviews_count INTEGER NOT NULL DEFAULT 0,
  maker TEXT NOT NULL,
  origin TEXT NOT NULL,
  fssai TEXT NOT NULL,
  image TEXT NOT NULL,
  description TEXT NOT NULL,
  ingredients TEXT NOT NULL,
  storage TEXT NOT NULL,
  allergens TEXT NOT NULL,
  traceability TEXT NOT NULL,
  sizes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read customer products" ON public.customer_products;
CREATE POLICY "Public can read customer products"
  ON public.customer_products
  FOR SELECT
  USING (true);

-- 2. Customer profiles & taste profile
CREATE TABLE IF NOT EXISTS public.customer_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Customer',
  email TEXT NOT NULL,
  mobile TEXT,
  taste_profile JSONB NOT NULL DEFAULT '{
    "heatLevel": "Spicy",
    "tanginess": "Sharp & sour",
    "oilBase": "Sesame oil",
    "favouriteBase": "Mango",
    "garlicPreference": "With garlic",
    "jarSize": "500 g"
  }'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers read own profile" ON public.customer_profiles;
CREATE POLICY "Customers read own profile"
  ON public.customer_profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Customers insert own profile" ON public.customer_profiles;
CREATE POLICY "Customers insert own profile"
  ON public.customer_profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Customers update own profile" ON public.customer_profiles;
CREATE POLICY "Customers update own profile"
  ON public.customer_profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Automatically create customer_profiles row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_customer_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.customer_profiles (id, full_name, email, mobile)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data->>'mobile'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_customer ON auth.users;
CREATE TRIGGER on_auth_user_created_customer
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_customer_user();

-- 3. Customer delivery addresses
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (label IN ('Home', 'Work', 'Friend', 'Other')),
  line1 TEXT NOT NULL,
  line2 TEXT NOT NULL DEFAULT '',
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own addresses" ON public.customer_addresses;
CREATE POLICY "Customers manage own addresses"
  ON public.customer_addresses FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Customer wishlist
CREATE TABLE IF NOT EXISTS public.customer_wishlist (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

ALTER TABLE public.customer_wishlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own wishlist" ON public.customer_wishlist;
CREATE POLICY "Customers manage own wishlist"
  ON public.customer_wishlist FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. Customer cart items
CREATE TABLE IF NOT EXISTS public.customer_cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  name TEXT NOT NULL,
  maker TEXT NOT NULL,
  size_label TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  image TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id, size_label)
);

ALTER TABLE public.customer_cart_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own cart" ON public.customer_cart_items;
CREATE POLICY "Customers manage own cart"
  ON public.customer_cart_items FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. Customer orders
CREATE TABLE IF NOT EXISTS public.customer_orders (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date_label TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('IN TRANSIT', 'DISPATCHED', 'DELIVERED', 'CANCELLED', 'CONFIRMED')),
  expected_date TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal INTEGER NOT NULL,
  discount INTEGER NOT NULL DEFAULT 0,
  tax INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL,
  address TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own orders" ON public.customer_orders;
CREATE POLICY "Customers manage own orders"
  ON public.customer_orders FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 7. Customer return requests
CREATE TABLE IF NOT EXISTS public.customer_returns (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('UNDER REVIEW', 'APPROVED', 'COMPLETED')),
  image TEXT,
  created_at_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_returns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own returns" ON public.customer_returns;
CREATE POLICY "Customers manage own returns"
  ON public.customer_returns FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8. Customer complaints
CREATE TABLE IF NOT EXISTS public.customer_complaints (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  category TEXT NOT NULL,
  batch_ref TEXT,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('UNDER REVIEW', 'INFO REQUESTED', 'RESOLVED')),
  created_at_label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_complaints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Customers manage own complaints" ON public.customer_complaints;
CREATE POLICY "Customers manage own complaints"
  ON public.customer_complaints FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 8b. Required PostgREST role privileges (RLS still enforces per-user isolation)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.customer_products TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.customer_profiles,
  public.customer_addresses,
  public.customer_wishlist,
  public.customer_cart_items,
  public.customer_orders,
  public.customer_returns,
  public.customer_complaints
TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- 9. Seed all 56 MA INTI PACHALLU pickle varieties
INSERT INTO public.customer_products (
  id, name, subtitle, category, spice_level, tangy_level, price, weight_label,
  rating, reviews_count, maker, origin, fssai, image, description, ingredients,
  storage, allergens, traceability, sizes, is_available
)
VALUES
  ('prod-avakaya', 'Andhra Avakaya', 'Traditional raw mango & Guntur chilli pickle', 'Mango', 'Spicy', 'Tangy', 249, '500 g', 4.8, 326, 'Amma’s Pantry · Andhra Pradesh', 'Vijayawada, Andhra Pradesh', '13624012000481', '/assets/aistudio/image_5351d9eb.png', 'Sun-cured Totapuri raw mango pieces prepared with Guntur red chilli, stone-ground mustard, and cold-pressed sesame oil.', 'Raw Mango (62%), Cold-pressed Sesame Oil (18%), Guntur Red Chilli Powder, Mustard Seed Flour, Salt.', 'Store in a cool, dry place. Use a dry spoon.', 'Contains Mustard and Sesame.', 'Batch BAT-AVA-260616-03 · Raw Mango Lot LOT-MNG-2026-032', '[{"label":"250 g","grams":250,"price":145},{"label":"500 g","grams":500,"price":249},{"label":"1 kg","grams":1000,"price":465}]'::jsonb, true),
  ('prod-magaya', 'Magaya Pickle', 'Sun-dried raw mango shavings in spiced brine', 'Mango', 'Medium', 'Tangy', 229, '500 g', 4.6, 184, 'Godavari Kitchens · AP', 'Rajahmundry, Andhra Pradesh', '10124008001192', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85', 'Thinly shaved sun-dried raw mango matured in a robust salted mustard and fenugreek liquor.', 'Raw Mango Shavings (65%), Salt, Mustard Seed Powder, Fenugreek, Groundnut Oil.', 'Keep in airtight jar. Use dry spoon.', 'Contains Mustard and Groundnut.', 'Batch MAG-2026-01 · Lot LOT-MNG-2026-012', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":229},{"label":"1 kg","grams":1000,"price":429}]'::jsonb, true),
  ('prod-sweet-mango', 'Sweet Mango Pickle', 'Jaggery-glazed raw mango chunks with cardamom', 'Mango', 'Mild', 'Balanced', 239, '500 g', 4.7, 210, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', '/assets/aistudio/image_5351d9eb.png', 'Tender mango chunks simmered in pure organic jaggery syrup infused with cardamom and cinnamon.', 'Raw Mango (55%), Organic Jaggery (35%), Cardamom, Clove, Rock Salt.', 'Refrigerate after opening.', 'None.', 'Batch SWM-2026-04 · Lot LOT-MNG-2026-019', '[{"label":"250 g","grams":250,"price":135},{"label":"500 g","grams":500,"price":239},{"label":"1 kg","grams":1000,"price":449}]'::jsonb, true),
  ('prod-mango-thokku', 'Mango Thokku', 'Grated raw mango relish with cold-pressed oil', 'Mango', 'Spicy', 'Tangy', 199, '500 g', 4.8, 295, 'Amma’s Pantry · Andhra Pradesh', 'Vijayawada, Andhra Pradesh', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Finely grated raw mango pulp cooked down with chilli, fenugreek, and sesame oil into a rich spreadable relish.', 'Grated Raw Mango (68%), Sesame Oil, Red Chilli Powder, Mustard Powder, Salt.', 'Store in dry place.', 'Contains Sesame and Mustard.', 'Batch MTH-2026-02 · Lot LOT-MNG-2026-041', '[{"label":"250 g","grams":250,"price":115},{"label":"500 g","grams":500,"price":199},{"label":"1 kg","grams":1000,"price":369}]'::jsonb, true),
  ('prod-cut-mango', 'Cut Mango Pickle', 'Classic diced raw mango with whole spices', 'Mango', 'Spicy', 'Tangy', 219, '500 g', 4.6, 178, 'Andhra Achar Co. · AP', 'Guntur, Andhra Pradesh', '10123015000734', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85', 'Evenly diced raw mango pieces mixed with whole mustard seeds, fenugreek, and fiery chilli powder.', 'Diced Raw Mango (60%), Groundnut Oil, Chilli Powder, Mustard, Fenugreek, Salt.', 'Keep sealed.', 'Contains Groundnut and Mustard.', 'Batch CTM-2026-01 · Lot LOT-MNG-2026-022', '[{"label":"250 g","grams":250,"price":125},{"label":"500 g","grams":500,"price":219},{"label":"1 kg","grams":1000,"price":399}]'::jsonb, true),
  ('prod-garlic-mango', 'Garlic Mango Pickle', 'Raw mango pieces with crushed garlic tadka', 'Mango', 'Spicy', 'Tangy', 259, '500 g', 4.9, 310, 'Godavari Kitchens · AP', 'Rajahmundry, Andhra Pradesh', '10124008001192', 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85', 'Traditional raw mango pickle enhanced with generous chunks of farm-fresh crushed garlic.', 'Raw Mango (58%), Garlic Cloves (15%), Sesame Oil, Chilli Powder, Mustard, Salt.', 'Refrigerate for best flavor preservation.', 'Contains Sesame and Mustard.', 'Batch GMG-2026-03 · Lot LOT-MNG-2026-050', '[{"label":"250 g","grams":250,"price":149},{"label":"500 g","grams":500,"price":259},{"label":"1 kg","grams":1000,"price":489}]'::jsonb, true),
  ('prod-ripe-mango', 'Ripe Mango Pickle', 'Semi-ripe sweet & spicy mango preserve', 'Mango', 'Medium', 'Balanced', 249, '500 g', 4.7, 142, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', 'https://images.unsplash.com/photo-1711595461788-e1c3d3c68d97?auto=format&fit=crop&w=900&q=85', 'Ripe mango pulp and chunks spiced with chilli and mustard for a unique sweet-spicy kick.', 'Ripe Mango (60%), Jaggery, Chilli Powder, Sesame Oil, Salt.', 'Store in dry glass container.', 'Contains Sesame.', 'Batch RPM-2026-01 · Lot LOT-MNG-2026-061', '[{"label":"250 g","grams":250,"price":139},{"label":"500 g","grams":500,"price":249},{"label":"1 kg","grams":1000,"price":459}]'::jsonb, true),
  ('prod-mango-ginger', 'Mango Ginger Pickle', 'Raw mango combined with fresh mango ginger', 'Mango', 'Spicy', 'Tangy', 269, '500 g', 4.8, 165, 'Amma’s Pantry · Andhra Pradesh', 'Vijayawada, Andhra Pradesh', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Aromatic raw mango sliced with fresh mango ginger (Amba Haldi) and tempered in cold-pressed oil.', 'Raw Mango (45%), Mango Ginger (30%), Groundnut Oil, Chilli Powder, Salt.', 'Store in a cool dry place.', 'Contains Groundnut.', 'Batch MGI-2026-02 · Lot LOT-MNG-2026-075', '[{"label":"250 g","grams":250,"price":155},{"label":"500 g","grams":500,"price":269},{"label":"1 kg","grams":1000,"price":499}]'::jsonb, true),
  ('prod-lemon', 'Classic Lemon Pickle', 'Sun-matured Kagzi nimbu with roasted spices', 'Lemon', 'Medium', 'Tangy', 199, '500 g', 4.7, 214, 'Sri Lakshmi Foods · Telangana', 'Jeedimetla, Hyderabad', '13624012000481', '/assets/aistudio/image_5351d9eb.png', 'Seedless Kagzi lemons naturally cured in sea salt and tempered with roasted fenugreek and turmeric.', 'Seedless Lemon (68%), Rock Salt, Turmeric, Red Chilli Powder, Fenugreek, Groundnut Oil.', 'Keep tightly sealed in a clean glass jar.', 'Contains Groundnut.', 'Batch LEM-2026-01 · Lot LOT-LEM-2026-011', '[{"label":"250 g","grams":250,"price":119},{"label":"500 g","grams":500,"price":199},{"label":"1 kg","grams":1000,"price":375}]'::jsonb, true),
  ('prod-spicy-lemon', 'Spicy Lemon Pickle', 'Tangy lemons infused with extra Guntur chilli', 'Lemon', 'Spicy', 'Tangy', 209, '500 g', 4.6, 155, 'Andhra Achar Co. · AP', 'Guntur, Andhra Pradesh', '10123015000734', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'Zesty lemon quarters packed with fiery Guntur chilli powder and roasted spices.', 'Lemon (65%), Guntur Chilli Powder (18%), Salt, Mustard, Fenugreek, Oil.', 'Store in dry place.', 'Contains Mustard and Groundnut.', 'Batch SLEM-2026-02 · Lot LOT-LEM-2026-018', '[{"label":"250 g","grams":250,"price":125},{"label":"500 g","grams":500,"price":209},{"label":"1 kg","grams":1000,"price":389}]'::jsonb, true),
  ('prod-sweet-lemon', 'Sweet Lemon Pickle', 'Spiced jaggery and lemon blend', 'Lemon', 'Mild', 'Balanced', 219, '500 g', 4.8, 130, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85', 'Matured lemons cured in organic jaggery syrup with black salt and cumin.', 'Lemon (60%), Jaggery (32%), Black Salt, Cumin, Ginger Powder.', 'Store in cool dry place.', 'None.', 'Batch SWL-2026-01 · Lot LOT-LEM-2026-025', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":219},{"label":"1 kg","grams":1000,"price":399}]'::jsonb, true),
  ('prod-lime', 'Lime Pickle', 'Traditional sun-ripened lime pieces', 'Lemon', 'Medium', 'Tangy', 189, '500 g', 4.5, 98, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb5?auto=format&fit=crop&w=700&q=80', 'Small sour limes pickled whole in rock salt and aromatic spices.', 'Whole Lime (70%), Salt, Turmeric, Chilli Powder, Fenugreek.', 'Use dry spoon.', 'None.', 'Batch LIM-2026-01 · Lot LOT-LEM-2026-030', '[{"label":"250 g","grams":250,"price":109},{"label":"500 g","grams":500,"price":189},{"label":"1 kg","grams":1000,"price":350}]'::jsonb, true),
  ('prod-orange-peel', 'Orange Peel Pickle', 'Fragrant zesty orange rind pickle', 'Lemon', 'Medium', 'Tangy', 229, '250 g', 4.7, 85, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Tender sun-dried orange peel strips marinated in spicy tamarind and jaggery sauce.', 'Orange Peel (55%), Tamarind Pulp, Jaggery, Chilli Powder, Sesame Oil, Salt.', 'Refrigerate after opening.', 'Contains Sesame.', 'Batch ORP-2026-01 · Lot LOT-CIT-2026-003', '[{"label":"250 g","grams":250,"price":135},{"label":"500 g","grams":500,"price":239},{"label":"1 kg","grams":1000,"price":449}]'::jsonb, true),
  ('prod-citron', 'Citron Pickle', 'Pudukkottai style wild citron preserve', 'Lemon', 'Spicy', 'Tangy', 249, '500 g', 4.8, 112, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85', 'Wild medicinal citron (Narthanakai) cured with rock salt and crushed red chillies.', 'Citron (68%), Rock Salt, Chilli Powder, Mustard, Turmeric, Oil.', 'Keep in dry glass container.', 'Contains Mustard.', 'Batch CIT-2026-02 · Lot LOT-CIT-2026-010', '[{"label":"250 g","grams":250,"price":145},{"label":"500 g","grams":500,"price":249},{"label":"1 kg","grams":1000,"price":469}]'::jsonb, true),
  ('prod-chilli', 'Green Chilli Pickle', 'Fiery Guntur green chillies with lemon juice', 'Chilli', 'Extra spicy', 'Balanced', 139, '250 g', 4.6, 168, 'Andhra Achar Co. · Andhra Pradesh', 'Guntur, Andhra Pradesh', '10123015000734', '/assets/aistudio/image_64ebf9c6.png', 'Crisp Guntur Sannam green chillies slit and pickled in fresh lemon juice and crushed mustard.', 'Green Chilli (60%), Lemon Juice, Crushed Mustard, Turmeric, Fenugreek, Salt.', 'Store in a dry spot.', 'Contains Mustard.', 'Batch GCH-2026-04 · Lot LOT-GCH-2026-018', '[{"label":"250 g","grams":250,"price":139},{"label":"500 g","grams":500,"price":259},{"label":"1 kg","grams":1000,"price":489}]'::jsonb, true),
  ('prod-red-chilli', 'Red Chilli Pickle', 'Whole ripe red chilli pods in spiced oil', 'Chilli', 'Extra spicy', 'Tangy', 159, '250 g', 4.7, 195, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'Plump sun-dried red chillies stuffed with mustard seeds, fenugreek, and sour tamarind paste.', 'Red Chillies (55%), Tamarind Paste, Mustard, Fenugreek, Sesame Oil, Salt.', 'Use dry spoon.', 'Contains Sesame and Mustard.', 'Batch RCH-2026-01 · Lot LOT-GCH-2026-022', '[{"label":"250 g","grams":250,"price":159},{"label":"500 g","grams":500,"price":299},{"label":"1 kg","grams":1000,"price":550}]'::jsonb, true),
  ('prod-pandu-mirchi', 'Pandu Mirchi Pickle', 'Ripe red chilli paste with tamarind & garlic', 'Chilli', 'Extra spicy', 'Tangy', 179, '250 g', 4.9, 280, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', '/assets/aistudio/image_8929600d.png', 'Authentic Andhra red chilli (Pandu Mirchi) ground with fresh tamarind and garlic for an unforgettable flavor.', 'Ripe Red Chilli (60%), Tamarind (20%), Garlic, Salt, Groundnut Oil, Turmeric.', 'Store in cool dry place.', 'Contains Groundnut.', 'Batch PMR-2026-03 · Lot LOT-GCH-2026-030', '[{"label":"250 g","grams":250,"price":179},{"label":"500 g","grams":500,"price":329},{"label":"1 kg","grams":1000,"price":610}]'::jsonb, true),
  ('prod-stuffed-chilli', 'Stuffed Chilli Pickle', 'Long green chillies stuffed with mustard & spices', 'Chilli', 'Spicy', 'Tangy', 199, '250 g', 4.6, 135, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'Fat green chillies slit and stuffed with a fragrant blend of roasted mustard, fennel, and nigella seeds.', 'Green Chilli (62%), Mustard Powder, Fennel, Nigella, Lemon Juice, Sesame Oil.', 'Refrigerate after opening.', 'Contains Sesame and Mustard.', 'Batch SCH-2026-01 · Lot LOT-GCH-2026-041', '[{"label":"250 g","grams":250,"price":135},{"label":"500 g","grams":500,"price":199},{"label":"1 kg","grams":1000,"price":375}]'::jsonb, true),
  ('prod-curd-chilli', 'Curd Chilli Pickle', 'Sun-dried sour curd chillies pickled in oil', 'Chilli', 'Medium', 'Balanced', 169, '250 g', 4.5, 118, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'Chillies soaked in sour buttermilk and sun-dried, then lightly fried and pickled in aromatic oil.', 'Buttermilk soaked Chillies (70%), Salt, Rice Flour, Mustard Oil.', 'Keep in dry jar.', 'Contains Mustard.', 'Batch CCH-2026-01 · Lot LOT-GCH-2026-050', '[{"label":"250 g","grams":250,"price":119},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":319}]'::jsonb, true),
  ('prod-tomato', 'Andhra Tomato Pickle', 'Sun-dried ripe tomatoes with tamarind & garlic', 'Vegetable', 'Medium', 'Tangy', 169, '500 g', 4.7, 192, 'Sri Lakshmi Foods · Telangana', 'Jeedimetla, Hyderabad', '13624012000481', '/assets/aistudio/image_64ebf9c6.png', 'Vine-ripened country tomatoes slow-simmered with aged tamarind pulp and garlic tadka.', 'Country Tomato (64%), Groundnut Oil, Tamarind Pulp, Chilli Powder, Garlic, Salt.', 'Store in cool, dry place.', 'Contains Groundnut and Mustard.', 'Batch TOM-2026-04 · Lot LOT-RCP-2026-007', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":315}]'::jsonb, true),
  ('prod-carrot', 'Carrot Pickle', 'Crunchy winter carrots in spiced mustard oil', 'Vegetable', 'Medium', 'Balanced', 149, '500 g', 4.6, 104, 'Andhra Achar Co. · AP', 'Guntur, AP', '10123015000734', '/assets/aistudio/image_48c70f36.png', 'Tender red winter carrots sliced and pickled with mustard, fennel, and nigella.', 'Carrot (70%), Mustard Oil, Mustard Seed Powder, Fennel, Salt, Turmeric.', 'Keep sealed.', 'Contains Mustard.', 'Batch CAR-2026-01 · Lot LOT-VEG-2026-011', '[{"label":"250 g","grams":250,"price":89},{"label":"500 g","grams":500,"price":149},{"label":"1 kg","grams":1000,"price":279}]'::jsonb, true),
  ('prod-garlic', 'Garlic Pickle', 'Whole peeled garlic cloves in pungent oil', 'Vegetable', 'Spicy', 'Tangy', 199, '250 g', 4.9, 340, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', '/assets/aistudio/image_48c70f36.png', 'Hand-peeled farm garlic cloves soaked in fiery red chilli and cold-pressed sesame oil.', 'Garlic Cloves (75%), Sesame Oil, Chilli Powder, Tamarind Extract, Salt, Fenugreek.', 'Store in dry jar.', 'Contains Sesame.', 'Batch GAR-2026-02 · Lot LOT-VEG-2026-019', '[{"label":"250 g","grams":250,"price":119},{"label":"500 g","grams":500,"price":219},{"label":"1 kg","grams":1000,"price":399}]'::jsonb, true),
  ('prod-ginger', 'Ginger Pickle', 'Fresh ginger root minced with tamarind & chilli', 'Vegetable', 'Spicy', 'Tangy', 179, '250 g', 4.8, 225, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', '/assets/aistudio/image_48c70f36.png', 'Fresh young ginger roots finely chopped and cooked with jaggery, tamarind, and chilli.', 'Fresh Ginger (60%), Tamarind (18%), Jaggery, Chilli Powder, Groundnut Oil, Salt.', 'Keep in dry container.', 'Contains Groundnut.', 'Batch GIN-2026-01 · Lot LOT-VEG-2026-025', '[{"label":"250 g","grams":250,"price":105},{"label":"500 g","grams":500,"price":189},{"label":"1 kg","grams":1000,"price":350}]'::jsonb, true),
  ('prod-onion', 'Onion Pickle', 'Small shallots pickled in spiced vinegar & oil', 'Vegetable', 'Medium', 'Tangy', 159, '250 g', 4.5, 110, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Whole baby shallots pickled in spiced vinegar and cold-pressed oil.', 'Baby Shallots (70%), Vinegar, Chilli Powder, Mustard, Salt, Oil.', 'Refrigerate after opening.', 'Contains Mustard.', 'Batch ONI-2026-01 · Lot LOT-VEG-2026-030', '[{"label":"250 g","grams":250,"price":95},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":310}]'::jsonb, true),
  ('prod-cucumber', 'Cucumber Pickle', 'Crisp garden cucumbers with dill & mustard', 'Vegetable', 'Mild', 'Balanced', 139, '500 g', 4.4, 88, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Fresh garden cucumbers sliced and pickled with dill, mustard seeds, and vinegar.', 'Cucumber (72%), Vinegar, Mustard, Dill, Salt, Turmeric.', 'Store in refrigerator.', 'Contains Mustard.', 'Batch CUC-2026-01 · Lot LOT-VEG-2026-035', '[{"label":"250 g","grams":250,"price":79},{"label":"500 g","grams":500,"price":139},{"label":"1 kg","grams":1000,"price":259}]'::jsonb, true),
  ('prod-mixed-veg', 'Mixed Vegetable Pickle', 'Carrot, cauliflower, peas and turnip medley', 'Vegetable', 'Medium', 'Balanced', 179, '500 g', 4.7, 160, 'Andhra Achar Co. · AP', 'Guntur, AP', '10123015000734', '/assets/aistudio/image_48c70f36.png', 'A colorful blend of seasonal winter vegetables pickled in traditional mustard masalas.', 'Mixed Vegetables (Carrot, Cauliflower, Turnip) (70%), Mustard Oil, Spices, Salt.', 'Store in dry place.', 'Contains Mustard.', 'Batch MXV-2026-02 · Lot LOT-VEG-2026-042', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":179},{"label":"1 kg","grams":1000,"price":330}]'::jsonb, true),
  ('prod-beetroot', 'Beetroot Pickle', 'Earthy beetroot cubes with black pepper & spice', 'Vegetable', 'Mild', 'Balanced', 169, '500 g', 4.6, 95, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Nutritious ruby-red beetroot cubes infused with black pepper, mustard, and vinegar.', 'Beetroot (72%), Vinegar, Black Pepper, Mustard, Salt, Groundnut Oil.', 'Keep sealed.', 'Contains Groundnut and Mustard.', 'Batch BET-2026-01 · Lot LOT-VEG-2026-048', '[{"label":"250 g","grams":250,"price":95},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":310}]'::jsonb, true),
  ('prod-radish', 'Radish Pickle', 'Crunchy white radish slices in spiced mustard', 'Vegetable', 'Medium', 'Tangy', 149, '500 g', 4.5, 80, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Crisp white radish slices sun-cured and seasoned with crushed mustard and turmeric.', 'White Radish (74%), Mustard Seed Powder, Turmeric, Salt, Groundnut Oil.', 'Store in dry place.', 'Contains Groundnut and Mustard.', 'Batch RAD-2026-01 · Lot LOT-VEG-2026-055', '[{"label":"250 g","grams":250,"price":85},{"label":"500 g","grams":500,"price":149},{"label":"1 kg","grams":1000,"price":275}]'::jsonb, true),
  ('prod-cauliflower', 'Cauliflower Pickle', 'Tender cauliflower florets with traditional masalas', 'Vegetable', 'Medium', 'Balanced', 179, '500 g', 4.7, 115, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Fresh cauliflower florets lightly blanched and pickled in rich mustard and fennel masalas.', 'Cauliflower (70%), Mustard Oil, Fennel, Nigella, Chilli Powder, Salt.', 'Keep in dry jar.', 'Contains Mustard.', 'Batch CAU-2026-01 · Lot LOT-VEG-2026-060', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":179},{"label":"1 kg","grams":1000,"price":330}]'::jsonb, true),
  ('prod-gongura', 'Gongura Pickle', 'Red-stem sorrel leaves with garlic & spice tempering', 'Gongura', 'Spicy', 'Tangy', 149, '250 g', 4.9, 412, 'Godavari Kitchens · Andhra Pradesh', 'Rajahmundry, Andhra Pradesh', '10124008001192', '/assets/aistudio/image_64ebf9c6.png', 'Tangy red-stem gongura leaves slow-cooked and tempered with whole dried red chillies and garlic.', 'Red-stem Gongura Leaves (58%), Groundnut Oil, Guntur Red Chilli, Garlic, Mustard Seeds, Salt.', 'Refrigerate after opening.', 'Contains Groundnut and Mustard.', 'Batch GON-2026-02 · Lot LOT-GON-2026-009', '[{"label":"250 g","grams":250,"price":149},{"label":"500 g","grams":500,"price":279},{"label":"1 kg","grams":1000,"price":520}]'::jsonb, true),
  ('prod-gongura-garlic', 'Gongura Garlic Pickle', 'Tangy sorrel leaves spiked with double garlic', 'Gongura', 'Spicy', 'Tangy', 169, '250 g', 4.8, 230, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Classic gongura paste loaded with fried garlic cloves for deep savory flavor.', 'Gongura (50%), Garlic (20%), Sesame Oil, Chilli Powder, Fenugreek, Salt.', 'Store in dry place.', 'Contains Sesame.', 'Batch GGL-2026-01 · Lot LOT-GON-2026-015', '[{"label":"250 g","grams":250,"price":115},{"label":"500 g","grams":500,"price":209},{"label":"1 kg","grams":1000,"price":389}]'::jsonb, true),
  ('prod-gongura-mango', 'Gongura Mango Pickle', 'Fusion of sorrel leaves and raw mango', 'Gongura', 'Spicy', 'Tangy', 189, '250 g', 4.9, 190, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'The ultimate Andhra combination: tangy gongura leaves blended with diced raw mango.', 'Gongura (40%), Raw Mango (30%), Groundnut Oil, Chilli Powder, Mustard, Salt.', 'Keep in dry jar.', 'Contains Groundnut and Mustard.', 'Batch GMA-2026-01 · Lot LOT-GON-2026-020', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":229},{"label":"1 kg","grams":1000,"price":429}]'::jsonb, true),
  ('prod-curry-leaves', 'Curry Leaves Pickle', 'Fresh aromatic curry leaves health relish', 'Gongura', 'Medium', 'Balanced', 159, '250 g', 4.7, 145, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Tender curry leaves ground with tamarind, roasted lentils, and spices.', 'Curry Leaves (50%), Tamarind, Roasted Chana Dal, Chilli, Sesame Oil, Salt.', 'Store in dry place.', 'Contains Sesame.', 'Batch CLP-2026-01 · Lot LOT-GON-2026-028', '[{"label":"250 g","grams":250,"price":109},{"label":"500 g","grams":500,"price":189},{"label":"1 kg","grams":1000,"price":350}]'::jsonb, true),
  ('prod-coriander', 'Coriander Pickle', 'Fresh green coriander leaf spicy chutney pickle', 'Gongura', 'Medium', 'Tangy', 149, '250 g', 4.6, 120, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Fresh green coriander leaves ground with garlic, green chillies, and lemon juice.', 'Coriander Leaves (60%), Green Chilli, Garlic, Lemon Juice, Groundnut Oil, Salt.', 'Refrigerate after opening.', 'Contains Groundnut.', 'Batch COR-2026-01 · Lot LOT-GON-2026-035', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":319}]'::jsonb, true),
  ('prod-mint', 'Mint Pickle', 'Refreshing mint leaves with green chillies', 'Gongura', 'Spicy', 'Tangy', 149, '250 g', 4.7, 132, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Fresh pudina (mint) leaves pickled with tamarind, green chillies, and roasted cumin.', 'Mint Leaves (60%), Tamarind, Green Chilli, Cumin, Sesame Oil, Salt.', 'Store in dry place.', 'Contains Sesame.', 'Batch MNT-2026-01 · Lot LOT-GON-2026-040', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":319}]'::jsonb, true),
  ('prod-tamarind', 'Tamarind Pickle', 'Aged pulpy tamarind with jaggery and spices', 'Gongura', 'Medium', 'Tangy', 169, '500 g', 4.8, 154, 'Andhra Achar Co. · AP', 'Guntur, AP', '10123015000734', 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85', 'Aged tree tamarind pulp cooked with jaggery, mustard seeds, and dried red chillies.', 'Tamarind Pulp (65%), Jaggery (20%), Mustard, Fenugreek, Sesame Oil, Salt.', 'Store in airtight container.', 'Contains Sesame and Mustard.', 'Batch TAM-2026-01 · Lot LOT-GON-2026-048', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":169},{"label":"1 kg","grams":1000,"price":315}]'::jsonb, true),
  ('prod-drumstick', 'Drumstick Pickle', 'Tender drumstick pods in spiced sesame gravy', 'Gongura', 'Medium', 'Balanced', 199, '250 g', 4.6, 99, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Tender drumstick (Sahjan) pod sections marinated in tangy tamarind and sesame paste.', 'Drumstick Pods (60%), Tamarind, Sesame Paste, Chilli Powder, Turmeric, Salt.', 'Keep in dry jar.', 'Contains Sesame.', 'Batch DRM-2026-01 · Lot LOT-GON-2026-055', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":229},{"label":"1 kg","grams":1000,"price":429}]'::jsonb, true),
  ('prod-amla', 'Amla Heritage Pickle', 'Wild Indian gooseberry in spiced mustard oil', 'Fruit', 'Mild', 'Tangy', 185, '500 g', 4.8, 143, 'Telangana Traditional Foods · Telangana', 'Warangal, Telangana', '13622019000315', '/assets/aistudio/image_5351d9eb.png', 'Whole nutrient-rich Indian gooseberries steamed gently and steeped in mild warming spices.', 'Indian Gooseberry (65%), Groundnut Oil, Fennel, Kalonji, Turmeric, Rock Salt.', 'Keep away from moisture.', 'Contains Groundnut.', 'Batch AML-2026-01 · Lot LOT-AML-2026-005', '[{"label":"250 g","grams":250,"price":105},{"label":"500 g","grams":500,"price":185},{"label":"1 kg","grams":1000,"price":345}]'::jsonb, true),
  ('prod-jackfruit', 'Jackfruit Pickle', 'Tender raw jackfruit chunks in rich spices', 'Fruit', 'Spicy', 'Tangy', 219, '500 g', 4.7, 124, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', '/assets/aistudio/image_c866d74b.png', 'Tender raw jackfruit (Kathal) pieces marinated in thick mustard and chilli paste.', 'Raw Jackfruit (68%), Groundnut Oil, Mustard Powder, Chilli, Fenugreek, Salt.', 'Store in dry place.', 'Contains Groundnut and Mustard.', 'Batch JAC-2026-01 · Lot LOT-FRT-2026-012', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":219},{"label":"1 kg","grams":1000,"price":399}]'::jsonb, true),
  ('prod-gooseberry', 'Gooseberry Pickle', 'Classic salt-cured amla berries', 'Fruit', 'Medium', 'Tangy', 179, '500 g', 4.6, 92, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80', 'Traditional salt-cured amla berries infused with green chilli and lemon.', 'Amla Berries (75%), Rock Salt, Green Chilli, Lemon Juice, Turmeric.', 'Keep in dry container.', 'None.', 'Batch GSB-2026-01 · Lot LOT-FRT-2026-020', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":179},{"label":"1 kg","grams":1000,"price":330}]'::jsonb, true),
  ('prod-indian-olive', 'Indian Olive Pickle', 'Wild Indian olives (Jalpai) pickled in mustard', 'Fruit', 'Medium', 'Tangy', 209, '500 g', 4.7, 78, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85', 'Wild Indian olives (Jalpai) boiled and steeped in mustard oil and fennel seeds.', 'Indian Olive (70%), Mustard Oil, Mustard Powder, Fennel, Salt, Turmeric.', 'Store in cool dry place.', 'Contains Mustard.', 'Batch IOL-2026-01 · Lot LOT-FRT-2026-028', '[{"label":"250 g","grams":250,"price":119},{"label":"500 g","grams":500,"price":209},{"label":"1 kg","grams":1000,"price":389}]'::jsonb, true),
  ('prod-mixed-fruit', 'Mixed Fruit Pickle', 'Assorted orchard fruits in spiced jaggery syrup', 'Fruit', 'Mild', 'Balanced', 229, '500 g', 4.5, 66, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', '/assets/aistudio/image_64ebf9c6.png', 'A rich blend of seasonal orchard fruits preserved in aromatic spiced jaggery.', 'Mixed Fruits (Mango, Amla, Hog Plum) (60%), Jaggery, Spices, Salt.', 'Refrigerate after opening.', 'None.', 'Batch MXF-2026-01 · Lot LOT-FRT-2026-035', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":229},{"label":"1 kg","grams":1000,"price":420}]'::jsonb, true),
  ('prod-wood-apple', 'Wood Apple Pickle', 'Bael fruit pulp tempered with regional spices', 'Fruit', 'Medium', 'Tangy', 199, '250 g', 4.8, 84, 'Andhra Achar Co. · AP', 'Guntur, AP', '10123015000734', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Aromatic wood apple (Velaga Kaya) pulp blended with chillies, mustard, and sesame oil.', 'Wood Apple Pulp (65%), Sesame Oil, Chilli Powder, Mustard, Salt, Asafoetida.', 'Store in dry place.', 'Contains Sesame and Mustard.', 'Batch WAP-2026-01 · Lot LOT-FRT-2026-042', '[{"label":"250 g","grams":250,"price":119},{"label":"500 g","grams":500,"price":219},{"label":"1 kg","grams":1000,"price":399}]'::jsonb, true),
  ('prod-chicken', 'Chicken Pickle', 'Tender country chicken chunks in fiery gravy', 'Non-Veg', 'Extra spicy', 'Tangy', 349, '250 g', 4.9, 512, 'Andhra Non-Veg Achar Co. · AP', 'Vijayawada, AP', '10123015000734', '/assets/aistudio/image_8929600d.png', 'Tender country chicken bone-in chunks roasted and simmered in a fiery red gravy of Guntur chillies and garlic.', 'Chicken with Bone (65%), Cold-pressed Groundnut Oil, Ginger, Garlic, Guntur Chilli, Lemon, Salt.', 'Refrigerate after opening.', 'Contains Groundnut.', 'Batch CHK-2026-01 · Lot LOT-NV-2026-004', '[{"label":"250 g","grams":250,"price":349},{"label":"500 g","grams":500,"price":659},{"label":"1 kg","grams":1000,"price":1250}]'::jsonb, true),
  ('prod-gongura-chicken', 'Gongura Chicken Pickle', 'Country chicken combined with tangy gongura', 'Non-Veg', 'Extra spicy', 'Tangy', 369, '250 g', 4.9, 485, 'Godavari Non-Veg Kitchens · AP', 'Rajahmundry, AP', '10124008001192', '/assets/aistudio/image_8929600d.png', 'The legendary Andhra delicacy: tender chicken pieces steeped in rich, sour gongura sorrel leaf paste.', 'Chicken (55%), Gongura Leaves (25%), Groundnut Oil, Garlic, Chilli Powder, Salt.', 'Refrigerate after opening.', 'Contains Groundnut.', 'Batch GCK-2026-02 · Lot LOT-NV-2026-012', '[{"label":"250 g","grams":250,"price":369},{"label":"500 g","grams":500,"price":699},{"label":"1 kg","grams":1000,"price":1320}]'::jsonb, true),
  ('prod-boneless-chicken', 'Boneless Chicken Pickle', 'Juicy boneless chicken bites in spiced oil', 'Non-Veg', 'Spicy', 'Tangy', 379, '250 g', 4.8, 390, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Tender boneless chicken breast bites fried crisp and marinated in a rich aromatic Andhra masala.', 'Boneless Chicken (70%), Groundnut Oil, Ginger, Garlic, Red Chilli, Garam Masala, Salt.', 'Refrigerate after opening.', 'Contains Groundnut.', 'Batch BCHK-2026-01 · Lot LOT-NV-2026-020', '[{"label":"250 g","grams":250,"price":379},{"label":"500 g","grams":500,"price":719},{"label":"1 kg","grams":1000,"price":1390}]'::jsonb, true),
  ('prod-mutton', 'Mutton Pickle', 'Tender slow-cooked mutton pieces in rich masalas', 'Non-Veg', 'Extra spicy', 'Tangy', 429, '250 g', 4.9, 310, 'Andhra Non-Veg Achar Co. · AP', 'Guntur, AP', '10123015000734', '/assets/aistudio/image_c866d74b.png', 'Tender succulent mutton pieces slow-cooked with roasted peppercorns, garlic, and cold-pressed oil.', 'Mutton (65%), Groundnut Oil, Ginger, Garlic, Black Pepper, Red Chilli, Salt.', 'Refrigerate after opening.', 'Contains Groundnut.', 'Batch MUT-2026-01 · Lot LOT-NV-2026-030', '[{"label":"250 g","grams":250,"price":429},{"label":"500 g","grams":500,"price":819},{"label":"1 kg","grams":1000,"price":1590}]'::jsonb, true),
  ('prod-prawn', 'Prawn Pickle', 'Fresh sea prawns spiced with pepper & garlic', 'Non-Veg', 'Spicy', 'Tangy', 399, '250 g', 4.8, 275, 'Godavari Non-Veg Kitchens · AP', 'Rajahmundry, AP', '10124008001192', '/assets/aistudio/image_8929600d.png', 'Fresh coastal prawns fried to golden perfection and steeped in spicy garlic and tamarind gravy.', 'Sea Prawns (65%), Sesame Oil, Garlic, Chilli Powder, Tamarind, Salt, Turmeric.', 'Refrigerate after opening.', 'Contains Shellfish and Sesame.', 'Batch PRW-2026-01 · Lot LOT-NV-2026-040', '[{"label":"250 g","grams":250,"price":399},{"label":"500 g","grams":500,"price":759},{"label":"1 kg","grams":1000,"price":1450}]'::jsonb, true),
  ('prod-fish', 'Fish Pickle', 'Boneless river fish pieces in tangy red masala', 'Non-Veg', 'Spicy', 'Tangy', 359, '250 g', 4.6, 198, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Boneless river fish chunks crisp-fried and pickled in a tangy, spicy mustard-garlic masala.', 'Boneless Fish (65%), Groundnut Oil, Mustard, Garlic, Chilli, Tamarind, Salt.', 'Refrigerate after opening.', 'Contains Fish, Groundnut and Mustard.', 'Batch FSH-2026-01 · Lot LOT-NV-2026-048', '[{"label":"250 g","grams":250,"price":359},{"label":"500 g","grams":500,"price":679},{"label":"1 kg","grams":1000,"price":1290}]'::jsonb, true),
  ('prod-gongura-prawn', 'Gongura Prawn Pickle', 'Juicy prawns simmered with sorrel leaf paste', 'Non-Veg', 'Extra spicy', 'Tangy', 419, '250 g', 4.9, 220, 'Godavari Non-Veg Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Coastal prawns combined with the tart and savory richness of red-stem gongura leaves.', 'Prawns (55%), Gongura Leaves (25%), Sesame Oil, Garlic, Chilli Powder, Salt.', 'Refrigerate after opening.', 'Contains Shellfish and Sesame.', 'Batch GPR-2026-01 · Lot LOT-NV-2026-055', '[{"label":"250 g","grams":250,"price":419},{"label":"500 g","grams":500,"price":799},{"label":"1 kg","grams":1000,"price":1520}]'::jsonb, true),
  ('prod-usirikaya-niluva', 'Usirikaya Niluva Pickle', 'Traditional Andhra long-shelf amla pickle', 'Special', 'Medium', 'Tangy', 199, '500 g', 4.8, 180, 'Sri Lakshmi Foods · Telangana', 'Hyderabad, Telangana', '13624012000481', 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80', 'Authentic niluva (long-shelf) amla pickle prepared with high-grade rock salt and mustard oil.', 'Amla (70%), Mustard Powder, Fenugreek, Turmeric, Salt, Groundnut Oil.', 'Store in cool dry place.', 'Contains Groundnut and Mustard.', 'Batch USI-2026-01 · Lot LOT-SPC-2026-004', '[{"label":"250 g","grams":250,"price":115},{"label":"500 g","grams":500,"price":199},{"label":"1 kg","grams":1000,"price":375}]'::jsonb, true),
  ('prod-kakarakaya', 'Kakarakaya Pickle', 'Crispy bitter gourd slices in spiced tamarind', 'Special', 'Spicy', 'Tangy', 219, '250 g', 4.6, 140, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Crispy sun-dried bitter gourd (Karela) rings tempered in rich tamarind and jaggery gravy.', 'Bitter Gourd (60%), Tamarind, Jaggery, Chilli Powder, Sesame Oil, Salt.', 'Store in dry jar.', 'Contains Sesame.', 'Batch KAK-2026-01 · Lot LOT-SPC-2026-012', '[{"label":"250 g","grams":250,"price":129},{"label":"500 g","grams":500,"price":219},{"label":"1 kg","grams":1000,"price":399}]'::jsonb, true),
  ('prod-dosakaya', 'Dosakaya Pickle', 'Yellow cucumber (Dosakaya) mustard pickle', 'Special', 'Medium', 'Tangy', 189, '500 g', 4.7, 155, 'Telangana Traditional Foods', 'Warangal, Telangana', '13622019000315', 'https://images.unsplash.com/photo-1610135373417-910bd43a580d?auto=format&fit=crop&w=900&q=85', 'Tender yellow field cucumber chunks cured with ground mustard and fenugreek.', 'Yellow Cucumber (70%), Mustard Powder, Salt, Fenugreek, Sesame Oil, Turmeric.', 'Keep in dry container.', 'Contains Sesame and Mustard.', 'Batch DOS-2026-01 · Lot LOT-SPC-2026-020', '[{"label":"250 g","grams":250,"price":105},{"label":"500 g","grams":500,"price":189},{"label":"1 kg","grams":1000,"price":350}]'::jsonb, true),
  ('prod-pulihora-gongura', 'Pulihora Gongura Pickle', 'Temple style spiced gongura rice paste', 'Special', 'Spicy', 'Tangy', 179, '250 g', 4.8, 168, 'Godavari Kitchens · AP', 'Rajahmundry, AP', '10124008001192', 'https://images.unsplash.com/photo-1622758024330-5e65b6adbc65?auto=format&fit=crop&w=900&q=85', 'Special gongura paste pre-tempered with mustard, peanuts, and curry leaves for instant Pulihora rice.', 'Gongura (60%), Groundnut Oil, Peanuts, Mustard, Dry Chilli, Curry Leaves, Salt.', 'Store in dry place.', 'Contains Groundnut and Mustard.', 'Batch PUL-2026-01 · Lot LOT-SPC-2026-028', '[{"label":"250 g","grams":250,"price":99},{"label":"500 g","grams":500,"price":179},{"label":"1 kg","grams":1000,"price":330}]'::jsonb, true),
  ('prod-green-mango-thokku', 'Green Mango Thokku', 'Freshly ground green mango relish with jaggery', 'Special', 'Medium', 'Balanced', 209, '500 g', 4.9, 210, 'Amma’s Pantry · AP', 'Vijayawada, AP', '13624012000481', 'https://images.unsplash.com/photo-1601702538934-efffab67ab65?auto=format&fit=crop&w=900&q=85', 'Fresh green mango grated and cooked with touch of organic jaggery and chilli.', 'Green Mango (65%), Jaggery (15%), Sesame Oil, Chilli Powder, Salt, Fenugreek.', 'Store in cool dry place.', 'Contains Sesame.', 'Batch GMT-2026-01 · Lot LOT-SPC-2026-035', '[{"label":"250 g","grams":250,"price":119},{"label":"500 g","grams":500,"price":209},{"label":"1 kg","grams":1000,"price":389}]'::jsonb, true),
  ('prod-nalla-karam', 'Nalla Karam Pickle', 'Black roasted lentil & chilli pod condiment', 'Special', 'Extra spicy', 'Balanced', 159, '250 g', 4.8, 195, 'Andhra Achar Co. · AP', 'Guntur, AP', '10123015000734', 'https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=700&q=80', 'Traditional Andhra black karam powder made with roasted urad dal, garlic, and dark roasted chillies.', 'Roasted Urad Dal, Garlic, Roasted Red Chilli, Tamarind, Cumin, Salt, Sesame Oil.', 'Keep in dry airtight jar.', 'Contains Sesame.', 'Batch NKR-2026-01 · Lot LOT-SPC-2026-042', '[{"label":"250 g","grams":250,"price":89},{"label":"500 g","grams":500,"price":159},{"label":"1 kg","grams":1000,"price":299}]'::jsonb, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  subtitle = EXCLUDED.subtitle,
  category = EXCLUDED.category,
  spice_level = EXCLUDED.spice_level,
  tangy_level = EXCLUDED.tangy_level,
  price = EXCLUDED.price,
  weight_label = EXCLUDED.weight_label,
  rating = EXCLUDED.rating,
  reviews_count = EXCLUDED.reviews_count,
  maker = EXCLUDED.maker,
  origin = EXCLUDED.origin,
  fssai = EXCLUDED.fssai,
  image = EXCLUDED.image,
  description = EXCLUDED.description,
  ingredients = EXCLUDED.ingredients,
  storage = EXCLUDED.storage,
  allergens = EXCLUDED.allergens,
  traceability = EXCLUDED.traceability,
  sizes = EXCLUDED.sizes,
  is_available = EXCLUDED.is_available;
