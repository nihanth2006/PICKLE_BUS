-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4B Complete Row Level Security Hardening
-- Strictly Additive / Policy-Hardening, Non-Destructive, Idempotent SQL
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- CRITICAL POSTGRESQL RULE ADDRESSED:
--   Permissive RLS policies combine via OR logic. Adding a restrictive-looking
--   policy does NOT block an older `USING (true)` / `FOR ALL` policy.
--   Therefore this migration explicitly drops every legacy overpermissive policy
--   by exact name, revokes unintended `anon` / client write grants, enables RLS
--   across every active table, and installs strict owner/participant/role rules.
--
-- Non-destructive guarantees:
--   - Zero DROP TABLE / TRUNCATE / DELETE / DROP COLUMN / ON DELETE CASCADE.
--   - Preserves all 56 pickle products, 168 product images, 8 categories,
--     recipes & versions, orders, invoices, profiles, documents, and payments.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. REVOKE DANGEROUS ANON / CLIENT WRITE GRANTS ACROSS OPERATIONAL TABLES
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  anon_write_tables TEXT[] := ARRAY[
    'customer_products',
    'product_images',
    'categories',
    'customer_profiles',
    'customer_addresses',
    'customer_wishlist',
    'customer_cart_items',
    'customer_orders',
    'order_items',
    'customer_returns',
    'customer_complaints',
    'new_order_invoices',
    'new_order_stock_reservations',
    'new_customer_stock_notifications',
    'notifications',
    'supplier_profiles',
    'new_supplier_godowns',
    'new_supplier_ingredients',
    'new_ingredient_stock_logs',
    'new_manufacturer_requirements',
    'purchase_orders',
    'new_supplier_payment_requests',
    'new_supplier_payment_history',
    'manufacturer_profiles',
    'manufacturer_documents',
    'manufacturer_bank_details',
    'manufacturer_audit_logs',
    'manufacturer_recipes',
    'manufacturer_recipe_versions',
    'manufacturer_batch_recipe_snapshots',
    'new_production_batches',
    'new_preservation_records',
    'new_batch_allocations',
    'finished_inventory_lots',
    'production_batches',
    'manufacturer_inventory_lots',
    'new_raw_material_ledger',
    'new_material_receipts',
    'notebook_digitizations',
    'new_notebook_pdf_sessions',
    'manufacturer_open_requests',
    'manufacturer_open_request_responses',
    'new_business_conversations',
    'new_business_messages',
    'new_business_chat_quotations',
    'new_delivery_shipments',
    'new_delivery_status_history',
    'taste_feedback',
    'taste_classification',
    'taste_investigation',
    'manufacturer_taste_attribute_submissions',
    'manufacturer_complaints',
    'admin_users',
    'platform_roles',
    'platform_user_roles',
    'audit_logs',
    'wholesale_shops',
    'repackaging_jobs',
    'wholesale_offers',
    'wholesale_orders'
  ];
BEGIN
  FOREACH tbl IN ARRAY anon_write_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM anon;', tbl);
    END IF;
  END LOOP;
END $$;

-- Protect public storefront catalog tables from ANY client-side price/stock mutation
DO $$
DECLARE
  tbl TEXT;
  catalog_tables TEXT[] := ARRAY['customer_products', 'product_images', 'categories'];
BEGIN
  FOREACH tbl IN ARRAY catalog_tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM authenticated;', tbl);
    END IF;
  END LOOP;
END $$;

-- Revoke anon SELECT on private operational tables that previously had GRANT ALL TO anon
DO $$
DECLARE
  tbl TEXT;
  private_no_anon_select TEXT[] := ARRAY[
    'new_production_batches',
    'new_business_conversations',
    'new_business_messages',
    'new_business_chat_quotations',
    'manufacturer_open_requests',
    'manufacturer_open_request_responses',
    'manufacturer_recipes',
    'manufacturer_recipe_versions',
    'manufacturer_batch_recipe_snapshots',
    'new_preservation_records',
    'new_supplier_payment_requests',
    'new_supplier_payment_history',
    'customer_orders',
    'order_items',
    'new_order_invoices',
    'supplier_profiles',
    'manufacturer_profiles',
    'manufacturer_documents',
    'manufacturer_bank_details',
    'platform_user_roles',
    'admin_users',
    'audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY private_no_anon_select LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = tbl
    ) THEN
      EXECUTE format('REVOKE SELECT ON TABLE public.%I FROM anon;', tbl);
    END IF;
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 2. CUSTOMER ROLE RLS HARDENING (PREVENT ORDER / PAYMENT / PRICE TAMPERING)
-- ----------------------------------------------------------------------------

-- 2a. customer_orders: Remove legacy `FOR ALL` policy that let customers mutate payment_status/totals/delete orders
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_orders') THEN
    DROP POLICY IF EXISTS "Customers manage own orders" ON public.customer_orders;
    DROP POLICY IF EXISTS new_stage31_customer_orders_owner_select ON public.customer_orders;
    DROP POLICY IF EXISTS new_p4b_customer_orders_select ON public.customer_orders;

    -- Revoke direct client table writes; all order creation/cancellation/payment updates run via verified Edge Functions
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.customer_orders FROM authenticated;
    GRANT SELECT ON TABLE public.customer_orders TO authenticated;

    CREATE POLICY new_p4b_customer_orders_select ON public.customer_orders
      FOR SELECT TO authenticated
      USING (
        user_id = auth.uid()
        OR manufacturer_id = auth.uid()
        OR public.is_admin()
      );
  END IF;
END $$;

-- 2b. order_items: Read-only for order owner, assigned manufacturer, or admin
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='order_items') THEN
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.order_items FROM authenticated;
    GRANT SELECT ON TABLE public.order_items TO authenticated;

    DROP POLICY IF EXISTS new_p4b_order_items_select ON public.order_items;
    CREATE POLICY new_p4b_order_items_select ON public.order_items
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR manufacturer_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = order_items.order_id::text
            AND (co.user_id = auth.uid() OR co.manufacturer_id = auth.uid())
        )
      );
  END IF;
END $$;

-- 2c. customer_returns: Replace `FOR ALL` with strict SELECT + INSERT (no customer self-approval or deletion)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_returns') THEN
    DROP POLICY IF EXISTS "Customers manage own returns" ON public.customer_returns;
    DROP POLICY IF EXISTS new_p4b_customer_returns_select ON public.customer_returns;
    DROP POLICY IF EXISTS new_p4b_customer_returns_insert ON public.customer_returns;
    DROP POLICY IF EXISTS new_p4b_customer_returns_admin_update ON public.customer_returns;

    REVOKE DELETE ON TABLE public.customer_returns FROM authenticated;

    CREATE POLICY new_p4b_customer_returns_select ON public.customer_returns
      FOR SELECT TO authenticated
      USING (
        user_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = customer_returns.order_id::text
            AND co.manufacturer_id = auth.uid()
        )
      );

    CREATE POLICY new_p4b_customer_returns_insert ON public.customer_returns
      FOR INSERT TO authenticated
      WITH CHECK (
        user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = customer_returns.order_id::text
            AND co.user_id = auth.uid()
        )
      );

    CREATE POLICY new_p4b_customer_returns_admin_update ON public.customer_returns
      FOR UPDATE TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- 2d. customer_complaints: Replace `FOR ALL` with SELECT + INSERT for owner, UPDATE for admin (no deletion)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_complaints') THEN
    DROP POLICY IF EXISTS "Customers manage own complaints" ON public.customer_complaints;
    DROP POLICY IF EXISTS new_p4b_customer_complaints_select ON public.customer_complaints;
    DROP POLICY IF EXISTS new_p4b_customer_complaints_insert ON public.customer_complaints;
    DROP POLICY IF EXISTS new_p4b_customer_complaints_admin_update ON public.customer_complaints;

    REVOKE DELETE ON TABLE public.customer_complaints FROM authenticated;

    CREATE POLICY new_p4b_customer_complaints_select ON public.customer_complaints
      FOR SELECT TO authenticated
      USING (user_id = auth.uid() OR public.is_admin());

    CREATE POLICY new_p4b_customer_complaints_insert ON public.customer_complaints
      FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());

    CREATE POLICY new_p4b_customer_complaints_admin_update ON public.customer_complaints
      FOR UPDATE TO authenticated
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;

-- 2e. customer_addresses, customer_cart_items, customer_wishlist, customer_profiles: Explicit TO authenticated
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_addresses') THEN
    DROP POLICY IF EXISTS "Customers manage own addresses" ON public.customer_addresses;
    DROP POLICY IF EXISTS new_p4b_customer_addresses_owner ON public.customer_addresses;
    CREATE POLICY new_p4b_customer_addresses_owner ON public.customer_addresses
      FOR ALL TO authenticated
      USING (user_id = auth.uid() OR public.is_admin())
      WITH CHECK (user_id = auth.uid() OR public.is_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_cart_items') THEN
    DROP POLICY IF EXISTS "Customers manage own cart" ON public.customer_cart_items;
    DROP POLICY IF EXISTS new_p4b_customer_cart_owner ON public.customer_cart_items;
    CREATE POLICY new_p4b_customer_cart_owner ON public.customer_cart_items
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_wishlist') THEN
    DROP POLICY IF EXISTS "Customers manage own wishlist" ON public.customer_wishlist;
    DROP POLICY IF EXISTS new_p4b_customer_wishlist_owner ON public.customer_wishlist;
    CREATE POLICY new_p4b_customer_wishlist_owner ON public.customer_wishlist
      FOR ALL TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

-- 2f. new_order_invoices & new_order_stock_reservations: Strictly SELECT for authorized parties, server writes only
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_order_invoices') THEN
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_order_invoices FROM authenticated;
    GRANT SELECT ON TABLE public.new_order_invoices TO authenticated;
    DROP POLICY IF EXISTS new_p4b_order_invoices_select ON public.new_order_invoices;
    CREATE POLICY new_p4b_order_invoices_select ON public.new_order_invoices
      FOR SELECT TO authenticated
      USING (
        customer_user_id = auth.uid()
        OR manufacturer_user_id = auth.uid()
        OR public.is_admin()
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_order_stock_reservations') THEN
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_order_stock_reservations FROM authenticated;
    GRANT SELECT ON TABLE public.new_order_stock_reservations TO authenticated;
    DROP POLICY IF EXISTS new_p4b_stock_reservations_select ON public.new_order_stock_reservations;
    CREATE POLICY new_p4b_stock_reservations_select ON public.new_order_stock_reservations
      FOR SELECT TO authenticated
      USING (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.customer_orders co
          WHERE co.id::text = new_order_stock_reservations.order_id::text
            AND (co.user_id = auth.uid() OR co.manufacturer_id = auth.uid())
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. SUPPLIER ROLE & B2B PAYMENT RLS HARDENING
-- ----------------------------------------------------------------------------

-- 3a. supplier_profiles: Drop broad `USING (true)` that exposed bank/Aadhaar PII to unrelated users
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='supplier_profiles') THEN
    DROP POLICY IF EXISTS "Authenticated B2B users can view supplier profiles" ON public.supplier_profiles;
    DROP POLICY IF EXISTS new_p4b_supplier_profiles_select ON public.supplier_profiles;
    REVOKE DELETE ON TABLE public.supplier_profiles FROM authenticated;

    CREATE POLICY new_p4b_supplier_profiles_select ON public.supplier_profiles
      FOR SELECT TO authenticated
      USING (id = auth.uid() OR public.is_admin());
  END IF;
END $$;

-- 3b. B2B payment tables: Strictly SELECT-only for participants & Super Admin; NEVER client-writable
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_supplier_payment_requests') THEN
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_supplier_payment_requests FROM authenticated;
    GRANT SELECT ON TABLE public.new_supplier_payment_requests TO authenticated;

    DROP POLICY IF EXISTS new_phase3_supplier_payreq_participant_select ON public.new_supplier_payment_requests;
    DROP POLICY IF EXISTS new_p4b_supplier_payreq_select ON public.new_supplier_payment_requests;
    CREATE POLICY new_p4b_supplier_payreq_select ON public.new_supplier_payment_requests
      FOR SELECT TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_supplier_payment_history') THEN
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.new_supplier_payment_history FROM authenticated;
    GRANT SELECT ON TABLE public.new_supplier_payment_history TO authenticated;

    DROP POLICY IF EXISTS new_p4b_supplier_payhist_select ON public.new_supplier_payment_history;
    CREATE POLICY new_p4b_supplier_payhist_select ON public.new_supplier_payment_history
      FOR SELECT TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. MANUFACTURER ROLE (RETAINED FEATURES ONLY) RLS HARDENING
-- ----------------------------------------------------------------------------

-- 4a. new_production_batches: Close live 17-row anon leak & enforce approved manufacturer / admin isolation
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_production_batches') THEN
    DROP POLICY IF EXISTS "Enable insert for all users" ON public.new_production_batches;
    DROP POLICY IF EXISTS "Enable select for all users" ON public.new_production_batches;
    DROP POLICY IF EXISTS new_production_batches_owner_all ON public.new_production_batches;
    DROP POLICY IF EXISTS new_p4b_production_batches_select ON public.new_production_batches;
    DROP POLICY IF EXISTS new_p4b_production_batches_insert ON public.new_production_batches;
    DROP POLICY IF EXISTS new_p4b_production_batches_update ON public.new_production_batches;

    REVOKE DELETE ON TABLE public.new_production_batches FROM authenticated;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name='new_production_batches' AND column_name='owner_id'
    ) THEN
      CREATE POLICY new_p4b_production_batches_select ON public.new_production_batches
        FOR SELECT TO authenticated
        USING (
          public.is_admin()
          OR (public.is_approved_manufacturer() AND (owner_id = auth.uid() OR owner_id IS NULL))
        );

      CREATE POLICY new_p4b_production_batches_insert ON public.new_production_batches
        FOR INSERT TO authenticated
        WITH CHECK (
          public.is_super_admin()
          OR (public.is_approved_manufacturer() AND (owner_id = auth.uid() OR owner_id IS NULL))
        );

      CREATE POLICY new_p4b_production_batches_update ON public.new_production_batches
        FOR UPDATE TO authenticated
        USING (
          public.is_super_admin()
          OR (public.is_approved_manufacturer() AND (owner_id = auth.uid() OR owner_id IS NULL))
        )
        WITH CHECK (
          public.is_super_admin()
          OR (public.is_approved_manufacturer() AND (owner_id = auth.uid() OR owner_id IS NULL))
        );
    ELSE
      CREATE POLICY new_p4b_production_batches_select ON public.new_production_batches
        FOR SELECT TO authenticated
        USING (public.is_admin() OR public.is_approved_manufacturer());

      CREATE POLICY new_p4b_production_batches_insert ON public.new_production_batches
        FOR INSERT TO authenticated
        WITH CHECK (public.is_super_admin() OR public.is_approved_manufacturer());

      CREATE POLICY new_p4b_production_batches_update ON public.new_production_batches
        FOR UPDATE TO authenticated
        USING (public.is_super_admin() OR public.is_approved_manufacturer())
        WITH CHECK (public.is_super_admin() OR public.is_approved_manufacturer());
    END IF;
  END IF;
END $$;

-- 4b. Recipe Management (56 pickles), Recipe Versioning & Batch Verification Snapshots
-- Drops all 6 overpermissive `USING (true)` policies; restricts strictly to approved manufacturers & admins.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_recipes') THEN
    DROP POLICY IF EXISTS "Allow read access to manufacturer recipes" ON public.manufacturer_recipes;
    DROP POLICY IF EXISTS "Allow all access to manufacturer recipes for authenticated" ON public.manufacturer_recipes;
    DROP POLICY IF EXISTS new_p4b_mfg_recipes_select ON public.manufacturer_recipes;
    DROP POLICY IF EXISTS new_p4b_mfg_recipes_write ON public.manufacturer_recipes;
    DROP POLICY IF EXISTS new_p4b_mfg_recipes_update ON public.manufacturer_recipes;

    REVOKE DELETE ON TABLE public.manufacturer_recipes FROM authenticated;

    CREATE POLICY new_p4b_mfg_recipes_select ON public.manufacturer_recipes
      FOR SELECT TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin());

    CREATE POLICY new_p4b_mfg_recipes_write ON public.manufacturer_recipes
      FOR INSERT TO authenticated
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());

    CREATE POLICY new_p4b_mfg_recipes_update ON public.manufacturer_recipes
      FOR UPDATE TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_super_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_recipe_versions') THEN
    DROP POLICY IF EXISTS "Allow read access to recipe versions" ON public.manufacturer_recipe_versions;
    DROP POLICY IF EXISTS "Allow all access to recipe versions for authenticated" ON public.manufacturer_recipe_versions;
    DROP POLICY IF EXISTS new_p4b_mfg_recipe_versions_select ON public.manufacturer_recipe_versions;
    DROP POLICY IF EXISTS new_p4b_mfg_recipe_versions_insert ON public.manufacturer_recipe_versions;
    DROP POLICY IF EXISTS new_p4b_mfg_recipe_versions_update ON public.manufacturer_recipe_versions;

    REVOKE DELETE ON TABLE public.manufacturer_recipe_versions FROM authenticated;

    CREATE POLICY new_p4b_mfg_recipe_versions_select ON public.manufacturer_recipe_versions
      FOR SELECT TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin());

    CREATE POLICY new_p4b_mfg_recipe_versions_insert ON public.manufacturer_recipe_versions
      FOR INSERT TO authenticated
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());

    CREATE POLICY new_p4b_mfg_recipe_versions_update ON public.manufacturer_recipe_versions
      FOR UPDATE TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_super_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_batch_recipe_snapshots') THEN
    DROP POLICY IF EXISTS "Allow read access to batch snapshots" ON public.manufacturer_batch_recipe_snapshots;
    DROP POLICY IF EXISTS "Allow all access to batch snapshots for authenticated" ON public.manufacturer_batch_recipe_snapshots;
    DROP POLICY IF EXISTS new_p4b_batch_snapshots_select ON public.manufacturer_batch_recipe_snapshots;
    DROP POLICY IF EXISTS new_p4b_batch_snapshots_insert ON public.manufacturer_batch_recipe_snapshots;

    -- Batch recipe verification snapshots are immutable audit records (INSERT + SELECT only, no UPDATE/DELETE)
    REVOKE UPDATE, DELETE ON TABLE public.manufacturer_batch_recipe_snapshots FROM authenticated;

    CREATE POLICY new_p4b_batch_snapshots_select ON public.manufacturer_batch_recipe_snapshots
      FOR SELECT TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin());

    CREATE POLICY new_p4b_batch_snapshots_insert ON public.manufacturer_batch_recipe_snapshots
      FOR INSERT TO authenticated
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;
END $$;

-- 4c. Preservation, Legacy Batches & Inventory Lots: Drop `USING (true)` policies disguised as owner policies
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_preservation_records') THEN
    DROP POLICY IF EXISTS "Manufacturer manage own preservation records" ON public.new_preservation_records;
    DROP POLICY IF EXISTS new_phase3_preservation_owner_select ON public.new_preservation_records;
    DROP POLICY IF EXISTS new_p4b_preservation_owner_select ON public.new_preservation_records;
    DROP POLICY IF EXISTS new_p4b_preservation_owner_write ON public.new_preservation_records;
    DROP POLICY IF EXISTS new_p4b_preservation_owner_update ON public.new_preservation_records;

    REVOKE DELETE ON TABLE public.new_preservation_records FROM authenticated;

    CREATE POLICY new_p4b_preservation_owner_select ON public.new_preservation_records
      FOR SELECT TO authenticated
      USING (manufacturer_id = auth.uid() OR public.is_admin());

    CREATE POLICY new_p4b_preservation_owner_write ON public.new_preservation_records
      FOR INSERT TO authenticated
      WITH CHECK (manufacturer_id = auth.uid() AND public.is_approved_manufacturer());

    CREATE POLICY new_p4b_preservation_owner_update ON public.new_preservation_records
      FOR UPDATE TO authenticated
      USING (manufacturer_id = auth.uid() AND public.is_approved_manufacturer())
      WITH CHECK (manufacturer_id = auth.uid() AND public.is_approved_manufacturer());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='production_batches') THEN
    DROP POLICY IF EXISTS "Manufacturer manage own production batches" ON public.production_batches;
    DROP POLICY IF EXISTS new_p4b_legacy_prod_batches_owner ON public.production_batches;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='production_batches' AND column_name='owner_id') THEN
      CREATE POLICY new_p4b_legacy_prod_batches_owner ON public.production_batches
        FOR ALL TO authenticated
        USING (owner_id = auth.uid() OR public.is_admin())
        WITH CHECK (owner_id = auth.uid() OR public.is_super_admin());
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_inventory_lots') THEN
    DROP POLICY IF EXISTS "Manufacturer manage own inventory lots" ON public.manufacturer_inventory_lots;
    DROP POLICY IF EXISTS new_p4b_mfg_inv_lots_owner ON public.manufacturer_inventory_lots;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='manufacturer_inventory_lots' AND column_name='owner_id') THEN
      CREATE POLICY new_p4b_mfg_inv_lots_owner ON public.manufacturer_inventory_lots
        FOR ALL TO authenticated
        USING (owner_id = auth.uid() OR public.is_admin())
        WITH CHECK (owner_id = auth.uid() OR public.is_super_admin());
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_raw_material_ledger') THEN
    DROP POLICY IF EXISTS "Manufacturer manage own raw ledger" ON public.new_raw_material_ledger;
    DROP POLICY IF EXISTS new_p4b_raw_ledger_owner ON public.new_raw_material_ledger;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='new_raw_material_ledger' AND column_name='owner_id') THEN
      CREATE POLICY new_p4b_raw_ledger_owner ON public.new_raw_material_ledger
        FOR ALL TO authenticated
        USING (owner_id = auth.uid() OR public.is_admin())
        WITH CHECK (owner_id = auth.uid() OR public.is_super_admin());
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='finished_inventory_lots') THEN
    DROP POLICY IF EXISTS "Manufacturer manage own finished lots" ON public.finished_inventory_lots;
    DROP POLICY IF EXISTS new_p4b_finished_lots_owner ON public.finished_inventory_lots;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='finished_inventory_lots' AND column_name='owner_id') THEN
      CREATE POLICY new_p4b_finished_lots_owner ON public.finished_inventory_lots
        FOR ALL TO authenticated
        USING (owner_id = auth.uid() OR public.is_admin())
        WITH CHECK (owner_id = auth.uid() OR public.is_super_admin());
    END IF;
  END IF;
END $$;

-- 4d. Approved Open Requests & Supplier Responses: Drop `USING (true)` policies
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_open_requests') THEN
    DROP POLICY IF EXISTS "Enable all access to open requests for authenticated" ON public.manufacturer_open_requests;
    DROP POLICY IF EXISTS new_open_requests_auth_select ON public.manufacturer_open_requests;
    DROP POLICY IF EXISTS new_open_requests_owner_write ON public.manufacturer_open_requests;
    DROP POLICY IF EXISTS new_p4b_open_requests_b2b_select ON public.manufacturer_open_requests;
    DROP POLICY IF EXISTS new_p4b_open_requests_owner_insert ON public.manufacturer_open_requests;
    DROP POLICY IF EXISTS new_p4b_open_requests_owner_update ON public.manufacturer_open_requests;

    REVOKE DELETE ON TABLE public.manufacturer_open_requests FROM authenticated;

    CREATE POLICY new_p4b_open_requests_b2b_select ON public.manufacturer_open_requests
      FOR SELECT TO authenticated
      USING (
        manufacturer_user_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (SELECT 1 FROM public.supplier_profiles sp WHERE sp.id = auth.uid())
      );

    CREATE POLICY new_p4b_open_requests_owner_insert ON public.manufacturer_open_requests
      FOR INSERT TO authenticated
      WITH CHECK (
        manufacturer_user_id = auth.uid()
        AND public.is_approved_manufacturer()
      );

    CREATE POLICY new_p4b_open_requests_owner_update ON public.manufacturer_open_requests
      FOR UPDATE TO authenticated
      USING (manufacturer_user_id = auth.uid() OR public.is_super_admin())
      WITH CHECK (manufacturer_user_id = auth.uid() OR public.is_super_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_open_request_responses') THEN
    DROP POLICY IF EXISTS "Enable all access to responses for authenticated" ON public.manufacturer_open_request_responses;
    DROP POLICY IF EXISTS new_open_req_responses_auth_select ON public.manufacturer_open_request_responses;
    DROP POLICY IF EXISTS new_open_req_responses_supplier_write ON public.manufacturer_open_request_responses;
    DROP POLICY IF EXISTS new_p4b_open_req_responses_select ON public.manufacturer_open_request_responses;
    DROP POLICY IF EXISTS new_p4b_open_req_responses_insert ON public.manufacturer_open_request_responses;
    DROP POLICY IF EXISTS new_p4b_open_req_responses_update ON public.manufacturer_open_request_responses;

    REVOKE DELETE ON TABLE public.manufacturer_open_request_responses FROM authenticated;

    CREATE POLICY new_p4b_open_req_responses_select ON public.manufacturer_open_request_responses
      FOR SELECT TO authenticated
      USING (
        supplier_user_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.manufacturer_open_requests mor
          WHERE mor.id = manufacturer_open_request_responses.request_id
            AND mor.manufacturer_user_id = auth.uid()
        )
      );

    CREATE POLICY new_p4b_open_req_responses_insert ON public.manufacturer_open_request_responses
      FOR INSERT TO authenticated
      WITH CHECK (
        supplier_user_id = auth.uid()
        AND EXISTS (SELECT 1 FROM public.supplier_profiles sp WHERE sp.id = auth.uid())
        AND EXISTS (
          SELECT 1 FROM public.manufacturer_open_requests mor
          WHERE mor.id = manufacturer_open_request_responses.request_id
            AND lower(mor.status) = 'open'
        )
      );

    CREATE POLICY new_p4b_open_req_responses_update ON public.manufacturer_open_request_responses
      FOR UPDATE TO authenticated
      USING (
        supplier_user_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.manufacturer_open_requests mor
          WHERE mor.id = manufacturer_open_request_responses.request_id
            AND mor.manufacturer_user_id = auth.uid()
        )
      )
      WITH CHECK (
        supplier_user_id = auth.uid()
        OR public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.manufacturer_open_requests mor
          WHERE mor.id = manufacturer_open_request_responses.request_id
            AND mor.manufacturer_user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- 4e. Taste Complaint Intelligence & Legacy Wholesale Tables: Drop `USING (true)` policies
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='taste_classification') THEN
    DROP POLICY IF EXISTS "Authenticated users can read classifications" ON public.taste_classification;
    DROP POLICY IF EXISTS "Authenticated users can insert classifications" ON public.taste_classification;
    DROP POLICY IF EXISTS new_p4b_taste_classification_select ON public.taste_classification;
    DROP POLICY IF EXISTS new_p4b_taste_classification_write ON public.taste_classification;

    CREATE POLICY new_p4b_taste_classification_select ON public.taste_classification
      FOR SELECT TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin());

    CREATE POLICY new_p4b_taste_classification_write ON public.taste_classification
      FOR INSERT TO authenticated
      WITH CHECK (public.is_approved_manufacturer() OR public.is_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='taste_investigation') THEN
    DROP POLICY IF EXISTS "Authenticated staff can update investigations" ON public.taste_investigation;
    DROP POLICY IF EXISTS new_p4b_taste_investigation_mfg ON public.taste_investigation;

    CREATE POLICY new_p4b_taste_investigation_mfg ON public.taste_investigation
      FOR ALL TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='wholesale_shops') THEN
    DROP POLICY IF EXISTS "Allow all access to wholesale_shops" ON public.wholesale_shops;
    DROP POLICY IF EXISTS new_p4b_wholesale_shops_mfg ON public.wholesale_shops;
    CREATE POLICY new_p4b_wholesale_shops_mfg ON public.wholesale_shops
      FOR ALL TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='repackaging_jobs') THEN
    DROP POLICY IF EXISTS "Allow all access to repackaging_jobs" ON public.repackaging_jobs;
    DROP POLICY IF EXISTS new_p4b_repackaging_jobs_mfg ON public.repackaging_jobs;
    CREATE POLICY new_p4b_repackaging_jobs_mfg ON public.repackaging_jobs
      FOR ALL TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='wholesale_offers') THEN
    DROP POLICY IF EXISTS "Allow all access to wholesale_offers" ON public.wholesale_offers;
    DROP POLICY IF EXISTS new_p4b_wholesale_offers_mfg ON public.wholesale_offers;
    CREATE POLICY new_p4b_wholesale_offers_mfg ON public.wholesale_offers
      FOR ALL TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='wholesale_orders') THEN
    DROP POLICY IF EXISTS "Allow all access to wholesale_orders" ON public.wholesale_orders;
    DROP POLICY IF EXISTS new_p4b_wholesale_orders_mfg ON public.wholesale_orders;
    CREATE POLICY new_p4b_wholesale_orders_mfg ON public.wholesale_orders
      FOR ALL TO authenticated
      USING (public.is_approved_manufacturer() OR public.is_admin())
      WITH CHECK (public.is_approved_manufacturer() OR public.is_super_admin());
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. SHARED BUSINESS CHAT & DELIVERIES RLS HARDENING (DROP LEGACY "Enable all")
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_business_conversations') THEN
    DROP POLICY IF EXISTS "Enable all" ON public.new_business_conversations;
    DROP POLICY IF EXISTS new_p4b_biz_conv_participant_select ON public.new_business_conversations;
    REVOKE DELETE ON TABLE public.new_business_conversations FROM authenticated;

    CREATE POLICY new_p4b_biz_conv_participant_select ON public.new_business_conversations
      FOR SELECT TO authenticated
      USING (
        manufacturer_user_id::text = auth.uid()::text
        OR supplier_user_id::text = auth.uid()::text
        OR public.is_super_admin()
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_business_messages') THEN
    DROP POLICY IF EXISTS "Enable all" ON public.new_business_messages;
    DROP POLICY IF EXISTS new_p4b_biz_msg_participant_select ON public.new_business_messages;
    REVOKE DELETE ON TABLE public.new_business_messages FROM authenticated;

    CREATE POLICY new_p4b_biz_msg_participant_select ON public.new_business_messages
      FOR SELECT TO authenticated
      USING (
        public.is_super_admin()
        OR EXISTS (
          SELECT 1 FROM public.new_business_conversations c
          WHERE c.id = new_business_messages.conversation_id
            AND (
              c.manufacturer_user_id::text = auth.uid()::text
              OR c.supplier_user_id::text = auth.uid()::text
            )
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. SUPER ADMIN & VERIFICATION ADMINISTRATOR GOVERNANCE LOCKDOWN
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='platform_user_roles') THEN
    ALTER TABLE public.platform_user_roles ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.platform_user_roles FROM anon;

    DROP POLICY IF EXISTS new_p4b_platform_user_roles_self_select ON public.platform_user_roles;
    CREATE POLICY new_p4b_platform_user_roles_self_select ON public.platform_user_roles
      FOR SELECT TO authenticated
      USING (user_id = auth.uid() OR public.is_admin());

    DROP POLICY IF EXISTS "Super admins manage platform_user_roles" ON public.platform_user_roles;
    CREATE POLICY "Super admins manage platform_user_roles" ON public.platform_user_roles
      FOR ALL TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (
        public.is_super_admin()
        AND NOT (auth.uid() = user_id AND role_id = 'super_admin')
      );
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='admin_users') THEN
    ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
    REVOKE INSERT, UPDATE, DELETE ON TABLE public.admin_users FROM anon, authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='audit_logs') THEN
    ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
    REVOKE UPDATE, DELETE ON TABLE public.audit_logs FROM anon, authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_audit_logs') THEN
    ALTER TABLE public.manufacturer_audit_logs ENABLE ROW LEVEL SECURITY;
    REVOKE UPDATE, DELETE ON TABLE public.manufacturer_audit_logs FROM anon, authenticated;
  END IF;
END $$;
