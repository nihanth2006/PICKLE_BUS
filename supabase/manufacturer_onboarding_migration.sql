-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU – MANUFACTURER REGISTRATION & ONBOARDING
-- Safe, additive, idempotent SQL migration.
-- Preserves all 56 existing customer_products and existing customer/B2B data.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Manufacturer Profiles Table
CREATE TABLE IF NOT EXISTS public.manufacturer_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Step 1: Account & Verification
  full_name TEXT NOT NULL DEFAULT '',
  business_email TEXT NOT NULL DEFAULT '',
  mobile_number TEXT NOT NULL DEFAULT '',
  email_verified BOOLEAN NOT NULL DEFAULT false,
  mobile_verified BOOLEAN NOT NULL DEFAULT false,
  terms_accepted BOOLEAN NOT NULL DEFAULT false,
  terms_accepted_at TIMESTAMPTZ,

  -- Step 2: Business Information
  company_name TEXT NOT NULL DEFAULT '',
  business_type TEXT NOT NULL DEFAULT 'Sole Proprietorship' CHECK (
    business_type IN (
      'Individual',
      'Sole Proprietorship',
      'Partnership',
      'LLP',
      'Private Limited Company',
      'Other'
    )
  ),
  business_reg_number TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  pan_number TEXT NOT NULL DEFAULT '',
  year_of_establishment INTEGER,
  business_address TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  pin_code TEXT NOT NULL DEFAULT '',
  manufacturing_unit_address TEXT NOT NULL DEFAULT '',
  contact_person_name TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL DEFAULT '',
  alternate_mobile TEXT NOT NULL DEFAULT '',

  -- Step 3: Manufacturing Information
  pickle_types TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  production_capacity TEXT NOT NULL DEFAULT '',
  fssai_number TEXT NOT NULL DEFAULT '',
  fssai_expiry_date TEXT NOT NULL DEFAULT '',
  packaging_types TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  shelf_life_standards TEXT NOT NULL DEFAULT '',
  raw_material_sources TEXT NOT NULL DEFAULT '',
  hygiene_certifications TEXT NOT NULL DEFAULT '',

  -- Onboarding Progress, Status & Admin Governance
  current_step INTEGER NOT NULL DEFAULT 1 CHECK (current_step BETWEEN 1 AND 4),
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Pending', 'Under Review', 'Approved', 'Rejected', 'Suspended')
  ),
  rejection_reason TEXT NOT NULL DEFAULT '',
  requested_docs_note TEXT NOT NULL DEFAULT '',
  admin_notes TEXT NOT NULL DEFAULT '',
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  suspended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manufacturer_profiles_status
  ON public.manufacturer_profiles(status, submitted_at DESC);

-- 2. Optional Bank & Payout Details (No PINs, OTPs, or banking passwords)
CREATE TABLE IF NOT EXISTS public.manufacturer_bank_details (
  manufacturer_id UUID PRIMARY KEY REFERENCES public.manufacturer_profiles(id) ON DELETE CASCADE,
  account_holder_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  ifsc_code TEXT NOT NULL DEFAULT '',
  branch_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Manufacturer Verification Documents
CREATE TABLE IF NOT EXISTS public.manufacturer_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturer_profiles(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (
    doc_type IN (
      'fssai_certificate',
      'business_registration',
      'gst_certificate',
      'pan_card',
      'owner_id_proof',
      'factory_photo',
      'product_image'
    )
  ),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  storage_bucket TEXT NOT NULL DEFAULT 'manufacturer-documents',
  storage_path TEXT NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'Uploaded' CHECK (
    verification_status IN ('Uploaded', 'Verified', 'Needs Resubmission')
  ),
  admin_note TEXT NOT NULL DEFAULT '',
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manufacturer_documents_owner
  ON public.manufacturer_documents(manufacturer_id, uploaded_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_manufacturer_doc_single_type
  ON public.manufacturer_documents(manufacturer_id, doc_type)
  WHERE doc_type <> 'product_image';

-- 4. Approved Manufacturer Product Catalog Management
CREATE TABLE IF NOT EXISTS public.manufacturer_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturer_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  packaging_sizes TEXT[] NOT NULL DEFAULT ARRAY['500 g']::TEXT[],
  shelf_life TEXT NOT NULL DEFAULT '12 months',
  selling_price INTEGER NOT NULL CHECK (selling_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  image_url TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manufacturer_products_owner
  ON public.manufacturer_products(manufacturer_id, created_at DESC);

-- 5. Manufacturer Onboarding Audit Trail
CREATE TABLE IF NOT EXISTS public.manufacturer_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturer_profiles(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('manufacturer', 'admin')),
  action TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_manufacturer_audit_logs_mfg
  ON public.manufacturer_audit_logs(manufacturer_id, created_at DESC);

-- 6. Timestamp Helper & SECURITY INVOKER Governance Trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_manufacturer_profiles ON public.manufacturer_profiles;
CREATE TRIGGER trg_touch_manufacturer_profiles
  BEFORE UPDATE ON public.manufacturer_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_touch_manufacturer_bank_details ON public.manufacturer_bank_details;
CREATE TRIGGER trg_touch_manufacturer_bank_details
  BEFORE UPDATE ON public.manufacturer_bank_details
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_touch_manufacturer_products ON public.manufacturer_products;
CREATE TRIGGER trg_touch_manufacturer_products
  BEFORE UPDATE ON public.manufacturer_products
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- CRITICAL: SECURITY INVOKER trigger (no SECURITY DEFINER) so client JWT context
-- is always evaluated accurately and non-admins cannot self-approve or spoof timestamps.
CREATE OR REPLACE FUNCTION public.guard_manufacturer_profile_status()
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

  IF is_client_caller AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status NOT IN ('Draft', 'Pending') THEN
        RAISE EXCEPTION 'Only an administrator may set manufacturer status to %', NEW.status
          USING ERRCODE = '42501';
      END IF;
      NEW.reviewed_at := NULL;
      NEW.reviewed_by := NULL;
      NEW.approved_at := NULL;
      NEW.suspended_at := NULL;
      NEW.admin_notes := '';
      NEW.rejection_reason := '';
      NEW.requested_docs_note := '';
      RETURN NEW;
    END IF;

    -- UPDATE checks for non-admin manufacturers
    IF OLD.status = 'Suspended' THEN
      RAISE EXCEPTION 'Suspended manufacturer accounts cannot be modified without administrator review'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.status = 'Approved' AND NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Only an administrator may change an approved manufacturer status'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status NOT IN ('Draft', 'Pending') THEN
      RAISE EXCEPTION 'Only an administrator may set manufacturer status to %', NEW.status
        USING ERRCODE = '42501';
    END IF;

    -- Preserve admin-owned review metadata
    NEW.reviewed_at := OLD.reviewed_at;
    NEW.reviewed_by := OLD.reviewed_by;
    NEW.approved_at := OLD.approved_at;
    NEW.suspended_at := OLD.suspended_at;
    NEW.admin_notes := OLD.admin_notes;
    NEW.rejection_reason := OLD.rejection_reason;
    NEW.requested_docs_note := OLD.requested_docs_note;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_manufacturer_profile_status ON public.manufacturer_profiles;
CREATE TRIGGER trg_guard_manufacturer_profile_status
  BEFORE INSERT OR UPDATE ON public.manufacturer_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_manufacturer_profile_status();

-- 7. Approved Manufacturer Helper & Updated B2B Access Gate
CREATE OR REPLACE FUNCTION public.is_approved_manufacturer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.manufacturer_profiles
    WHERE id = auth.uid() AND status = 'Approved'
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
      WHERE id = auth.uid() AND role IN ('supplier', 'admin')
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.customer_profiles
        WHERE id = auth.uid() AND role = 'manufacturer'
      )
      AND public.is_approved_manufacturer()
    )
  );
$$;

-- 8. Row Level Security Policies
ALTER TABLE public.manufacturer_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_bank_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_audit_logs ENABLE ROW LEVEL SECURITY;

-- manufacturer_profiles
DROP POLICY IF EXISTS "Manufacturers read own profile" ON public.manufacturer_profiles;
CREATE POLICY "Manufacturers read own profile"
  ON public.manufacturer_profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Manufacturers insert own profile" ON public.manufacturer_profiles;
CREATE POLICY "Manufacturers insert own profile"
  ON public.manufacturer_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Manufacturers update own profile" ON public.manufacturer_profiles;
CREATE POLICY "Manufacturers update own profile"
  ON public.manufacturer_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage all manufacturer profiles" ON public.manufacturer_profiles;
CREATE POLICY "Admins manage all manufacturer profiles"
  ON public.manufacturer_profiles FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- manufacturer_bank_details
DROP POLICY IF EXISTS "Manufacturers manage own bank details" ON public.manufacturer_bank_details;
CREATE POLICY "Manufacturers manage own bank details"
  ON public.manufacturer_bank_details FOR ALL TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin())
  WITH CHECK (auth.uid() = manufacturer_id OR public.is_admin());

-- manufacturer_documents
DROP POLICY IF EXISTS "Manufacturers read own documents" ON public.manufacturer_documents;
CREATE POLICY "Manufacturers read own documents"
  ON public.manufacturer_documents FOR SELECT TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin());

DROP POLICY IF EXISTS "Manufacturers insert own documents" ON public.manufacturer_documents;
CREATE POLICY "Manufacturers insert own documents"
  ON public.manufacturer_documents FOR INSERT TO authenticated
  WITH CHECK (
    (auth.uid() = manufacturer_id AND verification_status = 'Uploaded')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Manufacturers update own documents" ON public.manufacturer_documents;
CREATE POLICY "Manufacturers update own documents"
  ON public.manufacturer_documents FOR UPDATE TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin())
  WITH CHECK (
    (auth.uid() = manufacturer_id AND verification_status = 'Uploaded')
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Manufacturers delete own documents" ON public.manufacturer_documents;
CREATE POLICY "Manufacturers delete own documents"
  ON public.manufacturer_documents FOR DELETE TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin());

-- manufacturer_products (operational: strictly requires Approved manufacturer or Admin)
DROP POLICY IF EXISTS "Manufacturers read own products" ON public.manufacturer_products;
CREATE POLICY "Manufacturers read own products"
  ON public.manufacturer_products FOR SELECT TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin());

DROP POLICY IF EXISTS "Approved manufacturers write own products" ON public.manufacturer_products;
CREATE POLICY "Approved manufacturers write own products"
  ON public.manufacturer_products FOR INSERT TO authenticated
  WITH CHECK (
    (auth.uid() = manufacturer_id AND public.is_approved_manufacturer())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Approved manufacturers update own products" ON public.manufacturer_products;
CREATE POLICY "Approved manufacturers update own products"
  ON public.manufacturer_products FOR UPDATE TO authenticated
  USING (
    (auth.uid() = manufacturer_id AND public.is_approved_manufacturer())
    OR public.is_admin()
  )
  WITH CHECK (
    (auth.uid() = manufacturer_id AND public.is_approved_manufacturer())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Approved manufacturers delete own products" ON public.manufacturer_products;
CREATE POLICY "Approved manufacturers delete own products"
  ON public.manufacturer_products FOR DELETE TO authenticated
  USING (
    (auth.uid() = manufacturer_id AND public.is_approved_manufacturer())
    OR public.is_admin()
  );

-- manufacturer_audit_logs
DROP POLICY IF EXISTS "Manufacturers read own onboarding audit logs" ON public.manufacturer_audit_logs;
CREATE POLICY "Manufacturers read own onboarding audit logs"
  ON public.manufacturer_audit_logs FOR SELECT TO authenticated
  USING (auth.uid() = manufacturer_id OR public.is_admin());

DROP POLICY IF EXISTS "Manufacturers append own onboarding audit logs" ON public.manufacturer_audit_logs;
CREATE POLICY "Manufacturers append own onboarding audit logs"
  ON public.manufacturer_audit_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (
      auth.uid() = manufacturer_id
      AND actor_user_id = auth.uid()
      AND actor_role = 'manufacturer'
    )
  );

DROP POLICY IF EXISTS "Admins manage all manufacturer audit logs" ON public.manufacturer_audit_logs;
CREATE POLICY "Admins manage all manufacturer audit logs"
  ON public.manufacturer_audit_logs FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Grants
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.manufacturer_profiles,
  public.manufacturer_bank_details,
  public.manufacturer_documents,
  public.manufacturer_products,
  public.manufacturer_audit_logs
TO authenticated;

-- 9. Private Supabase Storage Bucket: manufacturer-documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'manufacturer-documents',
  'manufacturer-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Manufacturers read own verification docs storage" ON storage.objects;
CREATE POLICY "Manufacturers read own verification docs storage"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'manufacturer-documents' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Manufacturers upload own verification docs storage" ON storage.objects;
CREATE POLICY "Manufacturers upload own verification docs storage"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'manufacturer-documents' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Manufacturers update own verification docs storage" ON storage.objects;
CREATE POLICY "Manufacturers update own verification docs storage"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'manufacturer-documents' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'manufacturer-documents' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Manufacturers delete own verification docs storage" ON storage.objects;
CREATE POLICY "Manufacturers delete own verification docs storage"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'manufacturer-documents' AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );
