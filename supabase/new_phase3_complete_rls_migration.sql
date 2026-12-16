-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Complete Phase 3 Additive RLS & Governance SQL
-- Strictly Additive, Non-Destructive, Idempotent Migration (Stages 3.1 – 3.6)
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Preserves all 97 existing tables, 56 pickle products, recipes, orders, and
-- payment records. Zero DROP TABLE / TRUNCATE / DELETE statements.
-- ============================================================================

-- 1. Supplier Self-Approval Governance Trigger (Stage 3.2)
-- Prevents authenticated suppliers from self-setting verified=true or
-- verification_status='Approved' without administrator/service-role authority.
CREATE OR REPLACE FUNCTION public.new_guard_supplier_profile_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_client_caller BOOLEAN;
  is_admin_caller BOOLEAN := false;
  v_new_json JSONB := to_jsonb(NEW);
  v_old_json JSONB := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  v_new_ver_status TEXT := lower(trim(COALESCE(v_new_json->>'verification_status', '')));
  v_old_ver_status TEXT := lower(trim(COALESCE(v_old_json->>'verification_status', '')));
  v_new_status TEXT := lower(trim(COALESCE(v_new_json->>'status', '')));
  v_old_status TEXT := lower(trim(COALESCE(v_old_json->>'status', '')));
BEGIN
  is_client_caller :=
    current_user NOT IN ('postgres', 'supabase_admin', 'service_role')
    OR COALESCE(auth.role(), '') IN ('authenticated', 'anon');

  IF is_client_caller THEN
    BEGIN
      is_admin_caller := public.is_admin();
    EXCEPTION WHEN undefined_function THEN
      is_admin_caller := false;
    END;

    IF NOT is_admin_caller THEN
      IF TG_OP = 'INSERT' THEN
        IF (v_new_json ? 'verified' AND COALESCE((v_new_json->>'verified')::boolean, false) = true)
           OR v_new_ver_status IN ('verified', 'approved')
           OR v_new_status IN ('verified', 'approved') THEN
          RAISE EXCEPTION 'Only an administrator may approve supplier verification'
            USING ERRCODE = '42501';
        END IF;
      ELSIF TG_OP = 'UPDATE' THEN
        IF ((v_new_json ? 'verified')
            AND COALESCE((v_new_json->>'verified')::boolean, false) IS DISTINCT FROM COALESCE((v_old_json->>'verified')::boolean, false)
            AND COALESCE((v_new_json->>'verified')::boolean, false) = true)
           OR (v_new_ver_status IS DISTINCT FROM v_old_ver_status AND v_new_ver_status IN ('verified', 'approved'))
           OR (v_new_status IS DISTINCT FROM v_old_status AND v_new_status IN ('verified', 'approved')) THEN
          RAISE EXCEPTION 'Suppliers cannot self-approve their own verification status'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'supplier_profiles'
  ) THEN
    DROP TRIGGER IF EXISTS trg_new_guard_supplier_profile_verification ON public.supplier_profiles;
    CREATE TRIGGER trg_new_guard_supplier_profile_verification
      BEFORE INSERT OR UPDATE ON public.supplier_profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.new_guard_supplier_profile_verification();
  END IF;
END $$;

-- 2. Participant-Scoped Business Chat, Quotations & B2B Payment Request RLS (Stage 3.6)
-- NOTE: manufacturer_user_id and supplier_user_id on these tables are TEXT columns,
-- so comparisons explicitly cast auth.uid()::text to prevent PostgreSQL text=uuid errors.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_business_conversations' AND column_name = 'manufacturer_user_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_business_conversations' AND column_name = 'supplier_user_id'
  ) THEN
    ALTER TABLE public.new_business_conversations ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_business_conversations FROM anon;

    DROP POLICY IF EXISTS new_phase3_business_conv_participant_select ON public.new_business_conversations;
    CREATE POLICY new_phase3_business_conv_participant_select ON public.new_business_conversations
      FOR SELECT TO authenticated
      USING (manufacturer_user_id::text = auth.uid()::text OR supplier_user_id::text = auth.uid()::text);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_business_messages' AND column_name = 'conversation_id'
  ) THEN
    ALTER TABLE public.new_business_messages ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_business_messages FROM anon;

    DROP POLICY IF EXISTS new_phase3_business_msg_participant_select ON public.new_business_messages;
    CREATE POLICY new_phase3_business_msg_participant_select ON public.new_business_messages
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.new_business_conversations c
          WHERE c.id = new_business_messages.conversation_id
            AND (c.manufacturer_user_id::text = auth.uid()::text OR c.supplier_user_id::text = auth.uid()::text)
        )
      );
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_business_chat_quotations' AND column_name = 'manufacturer_user_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_business_chat_quotations' AND column_name = 'supplier_user_id'
  ) THEN
    ALTER TABLE public.new_business_chat_quotations ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_business_chat_quotations FROM anon;

    DROP POLICY IF EXISTS new_phase3_business_quot_participant_select ON public.new_business_chat_quotations;
    CREATE POLICY new_phase3_business_quot_participant_select ON public.new_business_chat_quotations
      FOR SELECT TO authenticated
      USING (manufacturer_user_id::text = auth.uid()::text OR supplier_user_id::text = auth.uid()::text);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_supplier_payment_requests' AND column_name = 'manufacturer_user_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_supplier_payment_requests' AND column_name = 'supplier_user_id'
  ) THEN
    ALTER TABLE public.new_supplier_payment_requests ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_supplier_payment_requests FROM anon;

    DROP POLICY IF EXISTS new_phase3_supplier_payreq_participant_select ON public.new_supplier_payment_requests;
    CREATE POLICY new_phase3_supplier_payreq_participant_select ON public.new_supplier_payment_requests
      FOR SELECT TO authenticated
      USING (manufacturer_user_id::text = auth.uid()::text OR supplier_user_id::text = auth.uid()::text);
  END IF;
END $$;

-- 3. Supplier Hub Ownership Isolation (Stage 3.2)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_supplier_godowns' AND column_name = 'supplier_user_id'
  ) THEN
    ALTER TABLE public.new_supplier_godowns ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_supplier_godowns FROM anon;

    DROP POLICY IF EXISTS new_phase3_supplier_godowns_owner_all ON public.new_supplier_godowns;
    CREATE POLICY new_phase3_supplier_godowns_owner_all ON public.new_supplier_godowns
      FOR ALL TO authenticated
      USING (supplier_user_id = auth.uid())
      WITH CHECK (supplier_user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_supplier_ingredients' AND column_name = 'supplier_user_id'
  ) THEN
    ALTER TABLE public.new_supplier_ingredients ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_supplier_ingredients FROM anon;

    DROP POLICY IF EXISTS new_phase3_supplier_ingredients_owner_write ON public.new_supplier_ingredients;
    CREATE POLICY new_phase3_supplier_ingredients_owner_write ON public.new_supplier_ingredients
      FOR ALL TO authenticated
      USING (supplier_user_id = auth.uid())
      WITH CHECK (supplier_user_id = auth.uid());

    DROP POLICY IF EXISTS new_phase3_supplier_ingredients_active_select ON public.new_supplier_ingredients;
    CREATE POLICY new_phase3_supplier_ingredients_active_select ON public.new_supplier_ingredients
      FOR SELECT TO authenticated
      USING (is_active = true OR supplier_user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_manufacturer_requirements' AND column_name = 'manufacturer_user_id'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_manufacturer_requirements' AND column_name = 'supplier_user_id'
  ) THEN
    ALTER TABLE public.new_manufacturer_requirements ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_manufacturer_requirements FROM anon;

    DROP POLICY IF EXISTS new_phase3_mfg_requirements_participant_select ON public.new_manufacturer_requirements;
    CREATE POLICY new_phase3_mfg_requirements_participant_select ON public.new_manufacturer_requirements
      FOR SELECT TO authenticated
      USING (manufacturer_user_id = auth.uid() OR supplier_user_id = auth.uid());
  END IF;
END $$;

-- 4. Preservation & Delivery History Participant Isolation (Stages 3.3 & 3.6)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_preservation_records' AND column_name = 'manufacturer_id'
  ) THEN
    ALTER TABLE public.new_preservation_records ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_preservation_records FROM anon;

    DROP POLICY IF EXISTS new_phase3_preservation_owner_select ON public.new_preservation_records;
    CREATE POLICY new_phase3_preservation_owner_select ON public.new_preservation_records
      FOR SELECT TO authenticated
      USING (manufacturer_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'new_delivery_status_history' AND column_name = 'shipment_id'
  ) THEN
    ALTER TABLE public.new_delivery_status_history ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_delivery_status_history FROM anon;

    DROP POLICY IF EXISTS new_phase3_delivery_history_participant_select ON public.new_delivery_status_history;
    CREATE POLICY new_phase3_delivery_history_participant_select ON public.new_delivery_status_history
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.new_delivery_shipments s
          WHERE s.id = new_delivery_status_history.shipment_id
            AND (s.supplier_user_id = auth.uid() OR s.manufacturer_user_id = auth.uid())
        )
      );
  END IF;
END $$;
