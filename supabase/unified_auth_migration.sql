-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU – UNIFIED ROLE-BASED AUTHENTICATION MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Preserves all existing tables, RLS policies, and seeded catalog data.
-- Run this script in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Harden auth signup trigger: NEVER trust client-supplied signup metadata role.
-- Every new Supabase Auth user defaults strictly to 'customer'.
CREATE OR REPLACE FUNCTION public.handle_new_customer_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.customer_profiles (id, full_name, email, mobile, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data->>'mobile',
    'customer'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.platform_user_roles (user_id, role_id)
  VALUES (NEW.id, 'customer')
  ON CONFLICT (user_id, role_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. Harden customer_profiles role guard: non-admins may not self-escalate role directly.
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
    IF NEW.role <> 'customer' AND is_client_caller AND NOT public.is_super_admin() THEN
      NEW.role := 'customer';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF is_client_caller AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Only an administrator or verified onboarding flow may change profile role'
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

-- 3. Supplier Profiles Table (additive / idempotent)
CREATE TABLE IF NOT EXISTS public.supplier_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  org_name TEXT NOT NULL DEFAULT '',
  supplier_type TEXT NOT NULL DEFAULT 'Farmer Producer Organization',
  contact_person TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  mobile TEXT NOT NULL DEFAULT '',
  aadhaar_last4 TEXT NOT NULL DEFAULT '',
  aadhaar_verified BOOLEAN NOT NULL DEFAULT false,
  account_holder_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  account_number TEXT NOT NULL DEFAULT '',
  ifsc_code TEXT NOT NULL DEFAULT '',
  branch_name TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    verification_status IN ('Pending', 'Under Review', 'Verified', 'Rejected')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.supplier_profiles
  ADD COLUMN IF NOT EXISTS org_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS supplier_type TEXT NOT NULL DEFAULT 'Farmer Producer Organization',
  ADD COLUMN IF NOT EXISTS contact_person TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS mobile TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS aadhaar_last4 TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS aadhaar_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS account_holder_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS account_number TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ifsc_code TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS branch_name TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'Pending';

ALTER TABLE public.supplier_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Suppliers read own profile or admin" ON public.supplier_profiles;
CREATE POLICY "Suppliers read own profile or admin"
  ON public.supplier_profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Suppliers insert own profile" ON public.supplier_profiles;
CREATE POLICY "Suppliers insert own profile"
  ON public.supplier_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Suppliers update own profile or admin" ON public.supplier_profiles;
CREATE POLICY "Suppliers update own profile or admin"
  ON public.supplier_profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

GRANT SELECT, INSERT, UPDATE ON public.supplier_profiles TO authenticated;

-- 4. Database-side validated registration RPCs (never grant admin roles)
CREATE OR REPLACE FUNCTION public.register_supplier_onboarding(
  p_org_name TEXT,
  p_supplier_type TEXT,
  p_contact_person TEXT,
  p_email TEXT,
  p_mobile TEXT,
  p_aadhaar_last4 TEXT,
  p_aadhaar_verified BOOLEAN,
  p_account_holder_name TEXT,
  p_bank_name TEXT,
  p_account_number TEXT,
  p_ifsc_code TEXT,
  p_branch_name TEXT
)
RETURNS public.supplier_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_row public.supplier_profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  IF length(trim(COALESCE(p_org_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Organization name is required' USING ERRCODE = '22023';
  END IF;
  IF NOT (COALESCE(p_aadhaar_last4, '') ~ '^\d{4}$') THEN
    RAISE EXCEPTION 'Valid Aadhaar verification digits are required' USING ERRCODE = '22023';
  END IF;
  IF NOT (COALESCE(p_account_number, '') ~ '^\d{9,18}$') THEN
    RAISE EXCEPTION 'Valid bank account number is required' USING ERRCODE = '22023';
  END IF;
  IF NOT (upper(trim(COALESCE(p_ifsc_code, ''))) ~ '^[A-Z]{4}0[A-Z0-9]{6}$') THEN
    RAISE EXCEPTION 'Valid IFSC code is required' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.supplier_profiles (
    id,
    org_name,
    supplier_type,
    contact_person,
    email,
    mobile,
    aadhaar_last4,
    aadhaar_verified,
    account_holder_name,
    bank_name,
    account_number,
    ifsc_code,
    branch_name,
    verification_status
  )
  VALUES (
    v_uid,
    trim(p_org_name),
    COALESCE(NULLIF(trim(p_supplier_type), ''), 'Farmer Producer Organization'),
    trim(p_contact_person),
    trim(p_email),
    trim(p_mobile),
    p_aadhaar_last4,
    COALESCE(p_aadhaar_verified, false),
    trim(p_account_holder_name),
    trim(p_bank_name),
    trim(p_account_number),
    upper(trim(p_ifsc_code)),
    trim(p_branch_name),
    'Pending'
  )
  ON CONFLICT (id) DO UPDATE SET
    org_name = EXCLUDED.org_name,
    supplier_type = EXCLUDED.supplier_type,
    contact_person = EXCLUDED.contact_person,
    email = EXCLUDED.email,
    mobile = EXCLUDED.mobile,
    aadhaar_last4 = EXCLUDED.aadhaar_last4,
    aadhaar_verified = EXCLUDED.aadhaar_verified,
    account_holder_name = EXCLUDED.account_holder_name,
    bank_name = EXCLUDED.bank_name,
    account_number = EXCLUDED.account_number,
    ifsc_code = EXCLUDED.ifsc_code,
    branch_name = EXCLUDED.branch_name,
    updated_at = now()
  RETURNING * INTO v_row;

  INSERT INTO public.platform_user_roles (user_id, role_id)
  VALUES (v_uid, 'supplier')
  ON CONFLICT (user_id, role_id) DO NOTHING;

  UPDATE public.customer_profiles
  SET role = 'supplier',
      full_name = COALESCE(NULLIF(trim(p_contact_person), ''), full_name),
      mobile = COALESCE(NULLIF(trim(p_mobile), ''), mobile),
      updated_at = now()
  WHERE id = v_uid AND role = 'customer';

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.register_manufacturer_role()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated session required' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.manufacturer_profiles WHERE id = v_uid) THEN
    RAISE EXCEPTION 'Manufacturer profile record must exist first' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.platform_user_roles (user_id, role_id)
  VALUES (v_uid, 'manufacturer')
  ON CONFLICT (user_id, role_id) DO NOTHING;

  UPDATE public.customer_profiles
  SET role = 'manufacturer',
      updated_at = now()
  WHERE id = v_uid AND role = 'customer';
END;
$$;

-- 5. Authoritative role & approval lookup helper for authenticated login routing
CREATE OR REPLACE FUNCTION public.get_my_auth_context()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'roles',
    COALESCE(
      (
        SELECT jsonb_agg(DISTINCT role_id)
        FROM public.platform_user_roles
        WHERE user_id = auth.uid()
      ),
      '[]'::jsonb
    ),
    'is_super_admin', public.is_super_admin(),
    'is_verification_admin', public.is_verification_admin(),
    'manufacturer_status',
    (
      SELECT status
      FROM public.manufacturer_profiles
      WHERE id = auth.uid()
      LIMIT 1
    )
  );
$$;

GRANT EXECUTE ON FUNCTION public.register_supplier_onboarding(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, TEXT, TEXT
) TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_manufacturer_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_auth_context() TO authenticated;
