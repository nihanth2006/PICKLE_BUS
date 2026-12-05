-- ============================================================================
-- PICKLEPRO – MANUFACTURER VERIFICATION ADMIN ROLE & PERMISSIONS MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Preserves all existing tables, RLS policies, and the 56 customer products.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Platform Roles & User Role Assignments
CREATE TABLE IF NOT EXISTS public.platform_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.platform_roles (id, name, description)
VALUES
  ('super_admin', 'Super Admin', 'Full platform access, role management, and override governance'),
  ('verification_admin', 'Manufacturer Verification Admin', 'Inspects KYC/FSSAI records, reviews documents, and approves manufacturers'),
  ('manufacturer', 'Manufacturer', 'Pickle production workspace (requires approval)'),
  ('supplier', 'Supplier', 'FPO ingredient supply workspace'),
  ('customer', 'Customer', 'Pantry consumer shopping account')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.platform_user_roles (
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES public.platform_roles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_platform_user_roles_role
  ON public.platform_user_roles(role_id);

-- Backfill platform_user_roles from admin_users & customer_profiles
INSERT INTO public.platform_user_roles (user_id, role_id)
SELECT user_id, 'super_admin'
FROM public.admin_users
ON CONFLICT (user_id, role_id) DO NOTHING;

INSERT INTO public.platform_user_roles (user_id, role_id)
SELECT id, role
FROM public.customer_profiles
WHERE role IN ('customer', 'supplier', 'manufacturer', 'admin')
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 2. Enhanced Manufacturer Verification Review Logs
CREATE TABLE IF NOT EXISTS public.manufacturer_verification_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturer_profiles(id) ON DELETE CASCADE,
  reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (
    action IN ('REVIEW_STARTED', 'APPROVE', 'REJECT', 'REQUEST_DOCS', 'SUSPEND', 'REACTIVATE', 'DOC_VERIFIED', 'DOC_REJECTED')
  ),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mfg_verification_reviews_target
  ON public.manufacturer_verification_reviews(manufacturer_id, created_at DESC);

-- 3. Security Helper Functions
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.platform_user_roles WHERE user_id = auth.uid() AND role_id = 'super_admin')
    OR EXISTS (SELECT 1 FROM public.customer_profiles WHERE id = auth.uid() AND role = 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_verification_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_super_admin()
    OR EXISTS (SELECT 1 FROM public.platform_user_roles WHERE user_id = auth.uid() AND role_id = 'verification_admin')
  );
$$;

-- Override is_admin() so verification admins have inspection access without full super-admin privileges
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

-- 4. Enable RLS & Policies for Role & Review Tables
ALTER TABLE public.platform_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manufacturer_verification_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read platform_roles" ON public.platform_roles;
CREATE POLICY "Public read platform_roles"
  ON public.platform_roles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users read own roles or admin read all" ON public.platform_user_roles;
CREATE POLICY "Users read own roles or admin read all"
  ON public.platform_user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin() OR public.is_verification_admin());

DROP POLICY IF EXISTS "Super admins manage platform_user_roles" ON public.platform_user_roles;
CREATE POLICY "Super admins manage platform_user_roles"
  ON public.platform_user_roles FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (
    public.is_super_admin()
    -- Security rule: Verification Admin cannot grant themselves Super Admin
    AND NOT (auth.uid() = user_id AND role_id = 'super_admin')
  );

DROP POLICY IF EXISTS "Verification admins manage manufacturer_verification_reviews" ON public.manufacturer_verification_reviews;
CREATE POLICY "Verification admins manage manufacturer_verification_reviews"
  ON public.manufacturer_verification_reviews FOR ALL TO authenticated
  USING (public.is_verification_admin())
  WITH CHECK (public.is_verification_admin());

-- Also allow manufacturers to read their own reviews
DROP POLICY IF EXISTS "Manufacturers read own verification reviews" ON public.manufacturer_verification_reviews;
CREATE POLICY "Manufacturers read own verification reviews"
  ON public.manufacturer_verification_reviews FOR SELECT TO authenticated
  USING (manufacturer_id = auth.uid() OR public.is_verification_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.platform_roles,
  public.platform_user_roles,
  public.manufacturer_verification_reviews
TO authenticated;
