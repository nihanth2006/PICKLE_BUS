-- Additive Taste Matcher schema and initial suggested profiles.
-- Run after schema.sql, complete_migration.sql, and manufacturer_onboarding_migration.sql.
ALTER TABLE public.customer_products
  ADD COLUMN IF NOT EXISTS taste_attributes JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.manufacturer_taste_attribute_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id TEXT NOT NULL REFERENCES public.customer_products(id) ON DELETE CASCADE,
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturer_profiles(id) ON DELETE CASCADE,
  taste_attributes JSONB NOT NULL CHECK (
    jsonb_typeof(taste_attributes) = 'object'
    AND taste_attributes->>'spiceLevel' IN ('Mild', 'Medium', 'Spicy', 'Extra spicy')
    AND taste_attributes->>'tanginess' IN ('Mild', 'Balanced', 'Sharp')
    AND taste_attributes->>'oilBase' IN ('Sesame', 'Groundnut', 'Mustard')
    AND jsonb_typeof(taste_attributes->'heroIngredients') = 'array'
    AND jsonb_array_length(taste_attributes->'heroIngredients') > 0
    AND jsonb_typeof(taste_attributes->'containsGarlic') = 'boolean'
  ),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  review_note TEXT NOT NULL DEFAULT ''
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_manufacturer_taste_one_pending_per_product
  ON public.manufacturer_taste_attribute_submissions (product_id, manufacturer_id)
  WHERE status = 'Pending';
CREATE INDEX IF NOT EXISTS idx_manufacturer_taste_pending
  ON public.manufacturer_taste_attribute_submissions (submitted_at)
  WHERE status = 'Pending';

ALTER TABLE public.manufacturer_taste_attribute_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Manufacturers read own taste submissions"
  ON public.manufacturer_taste_attribute_submissions;
CREATE POLICY "Manufacturers read own taste submissions"
  ON public.manufacturer_taste_attribute_submissions FOR SELECT TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin());

DROP POLICY IF EXISTS "Approved manufacturers submit taste attributes"
  ON public.manufacturer_taste_attribute_submissions;
CREATE POLICY "Approved manufacturers submit taste attributes"
  ON public.manufacturer_taste_attribute_submissions FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = manufacturer_id
    AND public.is_approved_manufacturer()
    AND status = 'Pending'
  );

DROP POLICY IF EXISTS "Admins review taste submissions"
  ON public.manufacturer_taste_attribute_submissions;
CREATE POLICY "Admins review taste submissions"
  ON public.manufacturer_taste_attribute_submissions FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE
  ON public.manufacturer_taste_attribute_submissions TO authenticated;

CREATE OR REPLACE FUNCTION public.review_taste_attribute_submission(
  p_submission_id UUID,
  p_approve BOOLEAN,
  p_note TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  submission public.manufacturer_taste_attribute_submissions%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO submission
  FROM public.manufacturer_taste_attribute_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Taste attribute submission not found';
  END IF;
  IF submission.status <> 'Pending' THEN
    RAISE EXCEPTION 'Taste attribute submission has already been reviewed';
  END IF;

  IF p_approve THEN
    UPDATE public.customer_products
    SET taste_attributes = submission.taste_attributes ||
      jsonb_build_object('verificationStatus', 'verified', 'verifiedAt', NOW())
    WHERE id = submission.product_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Catalog product not found';
    END IF;
  END IF;

  UPDATE public.manufacturer_taste_attribute_submissions
  SET status = CASE WHEN p_approve THEN 'Approved' ELSE 'Rejected' END,
      reviewed_at = NOW(),
      reviewed_by = auth.uid(),
      review_note = COALESCE(p_note, '')
  WHERE id = p_submission_id;
END;
$$;

REVOKE ALL ON FUNCTION public.review_taste_attribute_submission(UUID, BOOLEAN, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_taste_attribute_submission(UUID, BOOLEAN, TEXT)
  TO authenticated;

WITH profiles(name, spice, tanginess, oil, ingredients, garlic) AS (
  VALUES
    ('Amla Heritage Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['amla']::TEXT[], TRUE),
    ('Andhra Avakaya', 'Extra spicy', 'Balanced', 'Sesame', ARRAY['mango']::TEXT[], TRUE),
    ('Beetroot Pickle', 'Mild', 'Balanced', 'Groundnut', ARRAY['beetroot']::TEXT[], TRUE),
    ('Boneless Chicken Pickle', 'Spicy', 'Balanced', 'Groundnut', ARRAY['chicken']::TEXT[], TRUE),
    ('Carrot Pickle', 'Mild', 'Mild', 'Sesame', ARRAY['carrot']::TEXT[], TRUE),
    ('Cauliflower Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['cauliflower']::TEXT[], TRUE),
    ('Chicken Pickle', 'Spicy', 'Balanced', 'Groundnut', ARRAY['chicken']::TEXT[], TRUE),
    ('Green Chilli Pickle', 'Extra spicy', 'Sharp', 'Sesame', ARRAY['green chilli']::TEXT[], TRUE),
    ('Citron Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['citron']::TEXT[], TRUE),
    ('Coriander Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['coriander']::TEXT[], TRUE),
    ('Cucumber Pickle', 'Mild', 'Mild', 'Sesame', ARRAY['cucumber']::TEXT[], TRUE),
    ('Curd Chilli Pickle', 'Medium', 'Balanced', 'Groundnut', ARRAY['chilli']::TEXT[], FALSE),
    ('Curry Leaves Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['curry leaves']::TEXT[], TRUE),
    ('Cut Mango Pickle', 'Spicy', 'Balanced', 'Sesame', ARRAY['mango']::TEXT[], TRUE),
    ('Dosakaya Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['dosakaya']::TEXT[], TRUE),
    ('Drumstick Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['drumstick']::TEXT[], TRUE),
    ('Fish Pickle', 'Spicy', 'Sharp', 'Groundnut', ARRAY['fish']::TEXT[], TRUE),
    ('Garlic Pickle', 'Spicy', 'Sharp', 'Sesame', ARRAY['garlic']::TEXT[], TRUE),
    ('Garlic Mango Pickle', 'Spicy', 'Balanced', 'Sesame', ARRAY['mango', 'garlic']::TEXT[], TRUE),
    ('Ginger Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['ginger']::TEXT[], TRUE),
    ('Gongura Pickle', 'Spicy', 'Sharp', 'Sesame', ARRAY['gongura']::TEXT[], TRUE),
    ('Gongura Chicken Pickle', 'Spicy', 'Sharp', 'Groundnut', ARRAY['gongura', 'chicken']::TEXT[], TRUE),
    ('Gongura Garlic Pickle', 'Spicy', 'Sharp', 'Sesame', ARRAY['gongura', 'garlic']::TEXT[], TRUE),
    ('Gongura Mango Pickle', 'Spicy', 'Balanced', 'Sesame', ARRAY['gongura', 'mango']::TEXT[], TRUE),
    ('Gongura Prawn Pickle', 'Spicy', 'Sharp', 'Groundnut', ARRAY['gongura', 'prawn']::TEXT[], TRUE),
    ('Gooseberry Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['amla', 'gooseberry']::TEXT[], TRUE),
    ('Green Mango Thokku', 'Medium', 'Sharp', 'Sesame', ARRAY['mango']::TEXT[], TRUE),
    ('Indian Olive Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['indian olive']::TEXT[], TRUE),
    ('Jackfruit Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['jackfruit']::TEXT[], TRUE),
    ('Kakarakaya Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['bitter gourd']::TEXT[], TRUE),
    ('Classic Lemon Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['lemon']::TEXT[], TRUE),
    ('Lime Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['lime']::TEXT[], TRUE),
    ('Magaya Pickle', 'Spicy', 'Balanced', 'Sesame', ARRAY['mango']::TEXT[], TRUE),
    ('Mango Ginger Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['mango', 'ginger']::TEXT[], TRUE),
    ('Mango Thokku', 'Medium', 'Sharp', 'Sesame', ARRAY['mango']::TEXT[], TRUE),
    ('Mint Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['mint']::TEXT[], TRUE),
    ('Mixed Fruit Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['mixed fruit']::TEXT[], TRUE),
    ('Mixed Vegetable Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['mixed vegetables']::TEXT[], TRUE),
    ('Mutton Pickle', 'Spicy', 'Balanced', 'Groundnut', ARRAY['mutton']::TEXT[], TRUE),
    ('Nalla Karam Pickle', 'Extra spicy', 'Balanced', 'Sesame', ARRAY['red chilli']::TEXT[], TRUE),
    ('Onion Pickle', 'Medium', 'Balanced', 'Sesame', ARRAY['onion']::TEXT[], TRUE),
    ('Orange Peel Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['orange peel']::TEXT[], TRUE),
    ('Pandu Mirchi Pickle', 'Extra spicy', 'Balanced', 'Sesame', ARRAY['red chilli']::TEXT[], TRUE),
    ('Prawn Pickle', 'Spicy', 'Sharp', 'Groundnut', ARRAY['prawn']::TEXT[], TRUE),
    ('Pulihora Gongura Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['gongura']::TEXT[], TRUE),
    ('Radish Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['radish']::TEXT[], TRUE),
    ('Red Chilli Pickle', 'Extra spicy', 'Balanced', 'Sesame', ARRAY['red chilli']::TEXT[], TRUE),
    ('Ripe Mango Pickle', 'Medium', 'Mild', 'Sesame', ARRAY['ripe mango']::TEXT[], TRUE),
    ('Spicy Lemon Pickle', 'Extra spicy', 'Sharp', 'Sesame', ARRAY['lemon']::TEXT[], TRUE),
    ('Stuffed Chilli Pickle', 'Extra spicy', 'Balanced', 'Mustard', ARRAY['green chilli']::TEXT[], TRUE),
    ('Sweet Lemon Pickle', 'Mild', 'Mild', 'Sesame', ARRAY['lemon']::TEXT[], FALSE),
    ('Sweet Mango Pickle', 'Mild', 'Mild', 'Sesame', ARRAY['mango']::TEXT[], FALSE),
    ('Tamarind Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['tamarind']::TEXT[], TRUE),
    ('Andhra Tomato Pickle', 'Spicy', 'Balanced', 'Sesame', ARRAY['tomato']::TEXT[], TRUE),
    ('Usirikaya Niluva Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['amla']::TEXT[], TRUE),
    ('Wood Apple Pickle', 'Medium', 'Sharp', 'Sesame', ARRAY['wood apple']::TEXT[], TRUE)
)
UPDATE public.customer_products AS product
SET taste_attributes = jsonb_build_object(
  'spiceLevel', profiles.spice,
  'tanginess', profiles.tanginess,
  'oilBase', profiles.oil,
  'heroIngredients', profiles.ingredients,
  'containsGarlic', profiles.garlic,
  'verificationStatus', 'suggested'
)
FROM profiles
WHERE product.name = profiles.name
  AND product.taste_attributes = '{}'::jsonb;

DO $$
DECLARE
  valid_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO valid_count
  FROM public.customer_products
  WHERE taste_attributes->>'verificationStatus' IN ('suggested', 'verified')
    AND taste_attributes->>'spiceLevel' IN ('Mild', 'Medium', 'Spicy', 'Extra spicy')
    AND taste_attributes->>'tanginess' IN ('Mild', 'Balanced', 'Sharp')
    AND taste_attributes->>'oilBase' IN ('Sesame', 'Groundnut', 'Mustard')
    AND jsonb_typeof(taste_attributes->'heroIngredients') = 'array'
    AND jsonb_typeof(taste_attributes->'containsGarlic') = 'boolean';
  IF valid_count < 56 THEN
    RAISE EXCEPTION 'Expected 56 complete product taste profiles, found %', valid_count;
  END IF;
END;
$$;
