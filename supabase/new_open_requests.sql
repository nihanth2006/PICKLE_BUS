-- ============================================================================
-- PICKLEPRO: OPEN REQUESTS & SUPPLIER INCOMING REQUESTS SCHEMA MIGRATION
-- ============================================================================
-- File: supabase/new_open_requests.sql
-- Purpose: Normalized tables for manufacturer open requests and supplier responses.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS manufacturer_open_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_user_id UUID NOT NULL,
  ingredient_name TEXT NOT NULL,
  ingredient_category TEXT NOT NULL,
  required_quantity NUMERIC NOT NULL,
  unit TEXT NOT NULL,
  quality_grade TEXT,
  specifications TEXT,
  preferred_supplier_type TEXT,
  delivery_location TEXT NOT NULL,
  required_delivery_date DATE NOT NULL,
  maximum_expected_price NUMERIC,
  additional_instructions TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  published_at TIMESTAMPTZ DEFAULT NOW(),
  fulfilled_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS manufacturer_open_request_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID REFERENCES manufacturer_open_requests(id) ON DELETE CASCADE,
  supplier_user_id UUID NOT NULL,
  offered_quantity NUMERIC,
  offered_price NUMERIC,
  offered_unit TEXT,
  availability_date DATE,
  supplier_message TEXT,
  status TEXT DEFAULT 'submitted',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS and permissions
ALTER TABLE manufacturer_open_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturer_open_request_responses ENABLE ROW LEVEL SECURITY;

GRANT ALL ON manufacturer_open_requests TO postgres, anon, authenticated, service_role;
GRANT ALL ON manufacturer_open_request_responses TO postgres, anon, authenticated, service_role;

DROP POLICY IF EXISTS "Enable all access to open requests for authenticated" ON manufacturer_open_requests;
CREATE POLICY "Enable all access to open requests for authenticated" ON manufacturer_open_requests FOR ALL USING (true);

DROP POLICY IF EXISTS "Enable all access to responses for authenticated" ON manufacturer_open_request_responses;
CREATE POLICY "Enable all access to responses for authenticated" ON manufacturer_open_request_responses FOR ALL USING (true);

COMMIT;
