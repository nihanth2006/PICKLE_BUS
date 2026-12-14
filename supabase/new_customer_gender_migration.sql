-- ============================================================================
-- PICKLEPRO / MA INTI PACHALLU – CUSTOMER GENDER MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Adds gender column ('Male' | 'Female') to public.customer_profiles and syncs
-- it from auth.users signup metadata in public.handle_new_customer_user().
-- ============================================================================

BEGIN;

ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS gender TEXT NULL;

ALTER TABLE public.customer_profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL;

ALTER TABLE public.customer_profiles
  DROP CONSTRAINT IF EXISTS customer_profiles_gender_check;

ALTER TABLE public.customer_profiles
  ADD CONSTRAINT customer_profiles_gender_check
  CHECK (gender IS NULL OR gender IN ('Male', 'Female'));

CREATE OR REPLACE FUNCTION public.handle_new_customer_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gender TEXT;
  v_avatar_url TEXT;
BEGIN
  v_gender := CASE
    WHEN lower(trim(COALESCE(NEW.raw_user_meta_data->>'gender', ''))) = 'male' THEN 'Male'
    WHEN lower(trim(COALESCE(NEW.raw_user_meta_data->>'gender', ''))) = 'female' THEN 'Female'
    ELSE NULL
  END;

  v_avatar_url := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')), '');

  INSERT INTO public.customer_profiles (id, full_name, email, mobile, gender, avatar_url, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, ''),
    NEW.raw_user_meta_data->>'mobile',
    v_gender,
    v_avatar_url,
    'customer'
  )
  ON CONFLICT (id) DO UPDATE
    SET gender = COALESCE(public.customer_profiles.gender, EXCLUDED.gender),
        avatar_url = COALESCE(public.customer_profiles.avatar_url, EXCLUDED.avatar_url);

  INSERT INTO public.platform_user_roles (user_id, role_id)
  VALUES (NEW.id, 'customer')
  ON CONFLICT (user_id, role_id) DO NOTHING;

  RETURN NEW;
END;
$$;

COMMIT;
