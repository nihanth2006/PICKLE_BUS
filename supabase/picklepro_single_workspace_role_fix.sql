-- ============================================================================
-- PICKLEPRO – SINGLE WORKSPACE ROLE FIX MIGRATION
-- Ensures supplier and manufacturer accounts do not retain default customer role access.
-- ============================================================================

-- 0. Ensure prevent_non_admin_role_change allows SECURITY DEFINER onboarding RPCs
--    while still blocking direct client-side role escalation on customer_profiles.
CREATE OR REPLACE FUNCTION public.prevent_non_admin_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
  allow_rpc_transition BOOLEAN;
BEGIN
  allow_rpc_transition := COALESCE(current_setting('app.allow_role_transition', true), '') = 'true';
  is_client_caller :=
    NOT allow_rpc_transition
    AND current_user NOT IN ('postgres', 'supabase_admin', 'service_role');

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

-- 1. Update register_supplier_onboarding to assign only 'supplier' and remove 'customer'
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

  -- Ensure supplier gets supplier role and remove default customer role
  DELETE FROM public.platform_user_roles WHERE user_id = v_uid AND role_id = 'customer';

  INSERT INTO public.platform_user_roles (user_id, role_id)
  VALUES (v_uid, 'supplier')
  ON CONFLICT (user_id, role_id) DO NOTHING;

  PERFORM set_config('app.allow_role_transition', 'true', true);

  UPDATE public.customer_profiles
  SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'supplier' END,
      full_name = COALESCE(NULLIF(trim(p_contact_person), ''), full_name),
      mobile = COALESCE(NULLIF(trim(p_mobile), ''), mobile),
      updated_at = now()
  WHERE id = v_uid;

  RETURN v_row;
END;
$$;

-- 2. Update register_manufacturer_role to assign only 'manufacturer' and remove 'customer'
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

  -- Remove default customer role from platform_user_roles when assigning manufacturer
  DELETE FROM public.platform_user_roles WHERE user_id = v_uid AND role_id = 'customer';

  INSERT INTO public.platform_user_roles (user_id, role_id)
  VALUES (v_uid, 'manufacturer')
  ON CONFLICT (user_id, role_id) DO NOTHING;

  PERFORM set_config('app.allow_role_transition', 'true', true);

  UPDATE public.customer_profiles
  SET role = CASE WHEN role = 'admin' THEN 'admin' ELSE 'manufacturer' END,
      updated_at = now()
  WHERE id = v_uid;
END;
$$;

-- 3. Cleanup existing supplier and manufacturer accounts that retained 'customer' role
DELETE FROM public.platform_user_roles pur
WHERE pur.role_id = 'customer'
  AND (
    EXISTS (SELECT 1 FROM public.supplier_profiles sp WHERE sp.id = pur.user_id)
    OR EXISTS (SELECT 1 FROM public.manufacturer_profiles mp WHERE mp.id = pur.user_id)
  );

INSERT INTO public.platform_user_roles (user_id, role_id)
SELECT sp.id, 'supplier'
FROM public.supplier_profiles sp
WHERE NOT EXISTS (
  SELECT 1 FROM public.platform_user_roles pur
  WHERE pur.user_id = sp.id AND pur.role_id = 'supplier'
)
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO public.platform_user_roles (user_id, role_id)
SELECT mp.id, 'manufacturer'
FROM public.manufacturer_profiles mp
WHERE NOT EXISTS (
  SELECT 1 FROM public.platform_user_roles pur
  WHERE pur.user_id = mp.id AND pur.role_id = 'manufacturer'
)
ON CONFLICT (user_id, role_id) DO NOTHING;

UPDATE public.customer_profiles cp
SET role = 'manufacturer', updated_at = now()
WHERE cp.role = 'customer'
  AND EXISTS (SELECT 1 FROM public.manufacturer_profiles mp WHERE mp.id = cp.id)
  AND NOT EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = cp.id);

UPDATE public.customer_profiles cp
SET role = 'supplier', updated_at = now()
WHERE cp.role = 'customer'
  AND EXISTS (SELECT 1 FROM public.supplier_profiles sp WHERE sp.id = cp.id)
  AND NOT EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = cp.id);

-- 4. Authoritative get_my_auth_context RPC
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
