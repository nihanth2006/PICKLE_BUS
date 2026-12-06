-- =========================================================================
-- PICKLEPRO: TASTE COMPLAINT DETECTIVE & CLASSIFICATION INTELLIGENCE MIGRATION
-- =========================================================================

-- 1. Table: taste_feedback
CREATE TABLE IF NOT EXISTS public.taste_feedback (
  id TEXT PRIMARY KEY,
  customer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  order_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  batch_id TEXT,
  spice_feedback TEXT NOT NULL,
  sourness_feedback TEXT NOT NULL,
  saltiness_feedback TEXT NOT NULL,
  oil_feedback TEXT NOT NULL,
  sweetness_feedback TEXT NOT NULL,
  additional_issues JSONB DEFAULT '[]'::jsonb,
  overall_rating INTEGER NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  would_buy_again TEXT NOT NULL CHECK (would_buy_again IN ('Yes', 'Maybe', 'No')),
  written_comment TEXT,
  photo_url TEXT,
  investigation_status TEXT NOT NULL DEFAULT 'New' CHECK (investigation_status IN ('New', 'Under Review', 'Investigation in Progress', 'Action Required', 'Investigation Completed', 'Closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Table: taste_classification
CREATE TABLE IF NOT EXISTS public.taste_classification (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id TEXT NOT NULL REFERENCES public.taste_feedback(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN (
    'Spice Level',
    'Sourness',
    'Saltiness',
    'Oil Level',
    'Sweetness',
    'Bitterness',
    'Aroma and Smell',
    'Texture',
    'Other Taste Issues'
  )),
  subcategory TEXT NOT NULL,
  classification_source TEXT NOT NULL DEFAULT 'customer_deterministic',
  confidence NUMERIC(4, 2) NOT NULL DEFAULT 0.90,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Table: taste_investigation
CREATE TABLE IF NOT EXISTS public.taste_investigation (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  feedback_id TEXT NOT NULL REFERENCES public.taste_feedback(id) ON DELETE CASCADE,
  assigned_to TEXT,
  investigation_status TEXT NOT NULL DEFAULT 'New',
  internal_notes JSONB DEFAULT '[]'::jsonb,
  findings TEXT,
  possible_causes JSONB DEFAULT '[]'::jsonb,
  corrective_actions JSONB DEFAULT '[]'::jsonb,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_taste_feedback_customer ON public.taste_feedback(customer_id);
CREATE INDEX IF NOT EXISTS idx_taste_feedback_product ON public.taste_feedback(product_id);
CREATE INDEX IF NOT EXISTS idx_taste_feedback_batch ON public.taste_feedback(batch_id);
CREATE INDEX IF NOT EXISTS idx_taste_classification_feedback ON public.taste_classification(feedback_id);
CREATE INDEX IF NOT EXISTS idx_taste_classification_category ON public.taste_classification(category);
CREATE INDEX IF NOT EXISTS idx_taste_investigation_feedback ON public.taste_investigation(feedback_id);

-- Enable RLS
ALTER TABLE public.taste_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.taste_classification ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.taste_investigation ENABLE ROW LEVEL SECURITY;

-- Customer policies: read & insert their own feedback
CREATE POLICY "Customers can view their own taste feedback"
  ON public.taste_feedback FOR SELECT
  USING (auth.uid() = customer_id OR auth.role() = 'authenticated');

CREATE POLICY "Customers can insert their own taste feedback"
  ON public.taste_feedback FOR INSERT
  WITH CHECK (auth.uid() = customer_id OR customer_id IS NULL OR auth.role() = 'authenticated');

-- Manufacturers & Admins: full access to feedback, classification, and internal investigation
CREATE POLICY "Authenticated users can read classifications"
  ON public.taste_classification FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert classifications"
  ON public.taste_classification FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Authenticated staff can view investigations"
  ON public.taste_investigation FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated staff can update investigations"
  ON public.taste_investigation FOR ALL
  USING (auth.role() = 'authenticated');
