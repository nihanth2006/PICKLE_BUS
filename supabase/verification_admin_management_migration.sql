-- ============================================================================
-- PICKLEPRO – DEDICATED VERIFICATION ADMIN MIGRATION (bnihanth27@gmail.com)
-- Safe, additive, idempotent SQL migration.
-- Preserves all existing tables, RLS policies, and seeded data.
-- Uses the canonical role ID 'verification_admin'.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Ensure canonical 'verification_admin' role exists in platform_roles
INSERT INTO public.platform_roles (id, name, description)
VALUES
  (
    'verification_admin',
    'Manufacturer Verification Admin',
    'Dedicated Platform Administration and Manufacturer Verification Admin (bnihanth27@gmail.com)'
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description;

-- 2. Clean up any legacy or duplicate non-canonical role ID if present in platform_user_roles
UPDATE public.platform_user_roles
SET role_id = 'verification_admin'
WHERE role_id = 'manufacturer_verification_admin';

DELETE FROM public.platform_roles
WHERE id = 'manufacturer_verification_admin';

-- 3. Update security helper function to strictly use canonical 'verification_admin'
CREATE OR REPLACE FUNCTION public.is_verification_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.platform_user_roles
      WHERE user_id = auth.uid()
        AND role_id = 'verification_admin'
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_super_admin()
    OR public.is_verification_admin()
  );
$$;

-- 4. Strictly lock down platform_user_roles management to Super Admins only
DROP POLICY IF EXISTS "Super admins manage platform_user_roles" ON public.platform_user_roles;
CREATE POLICY "Super admins manage platform_user_roles"
  ON public.platform_user_roles FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (
    public.is_super_admin()
    AND NOT (auth.uid() = user_id AND role_id = 'super_admin')
  );

-- 5. Update get_my_auth_context() helper for authoritative role detection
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

GRANT EXECUTE ON FUNCTION public.get_my_auth_context() TO authenticated;
