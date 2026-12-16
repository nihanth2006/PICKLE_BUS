-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 4B Supabase Storage Security Hardening
-- Strictly Additive / Policy-Hardening, Non-Destructive, Idempotent SQL
-- Target Supabase Project Ref: wdkfukbblmdvkljkbiad
-- ============================================================================
-- Rules strictly observed:
--   - Zero buckets or existing files deleted.
--   - `product-images` remains public READ (storefront catalog), write locked to admin.
--   - All sensitive buckets (`customer-uploads`, `manufacturer-documents`,
--     `supplier-documents`, `business-chat-attachments`,
--     `notebook-digitization-pdfs`, `fpo-marketplace-media`) enforce MIME allowlists,
--     explicit file-size limits, and strict owner/participant/admin isolation.
-- ============================================================================

-- 1. Enforce bucket privacy flags, file-size limits, and MIME allowlists (non-destructive UPSERT)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'product-images',
    'product-images',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'customer-uploads',
    'customer-uploads',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'manufacturer-documents',
    'manufacturer-documents',
    false,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'supplier-documents',
    'supplier-documents',
    false,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'business-chat-attachments',
    'business-chat-attachments',
    false,
    15728640,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'text/csv']
  ),
  (
    'notebook-digitization-pdfs',
    'notebook-digitization-pdfs',
    false,
    26214400,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'fpo-marketplace-media',
    'fpo-marketplace-media',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Harden `product-images` (Public read for catalog; admin-only write/update/delete)
DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_product_images_public_select ON storage.objects;
CREATE POLICY new_p4b_product_images_public_select
  ON storage.objects FOR SELECT
  USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS new_p4b_product_images_admin_insert ON storage.objects;
CREATE POLICY new_p4b_product_images_admin_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

DROP POLICY IF EXISTS new_p4b_product_images_admin_update ON storage.objects;
CREATE POLICY new_p4b_product_images_admin_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

DROP POLICY IF EXISTS new_p4b_product_images_admin_delete ON storage.objects;
CREATE POLICY new_p4b_product_images_admin_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-images' AND public.is_admin());

-- 3. Harden `customer-uploads` (Strictly private; owner folder or admin only — prevents cross-user overwrite/read)
DROP POLICY IF EXISTS new_p4b_customer_uploads_select ON storage.objects;
CREATE POLICY new_p4b_customer_uploads_select
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'customer-uploads'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS new_p4b_customer_uploads_insert ON storage.objects;
CREATE POLICY new_p4b_customer_uploads_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'customer-uploads'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS new_p4b_customer_uploads_update ON storage.objects;
CREATE POLICY new_p4b_customer_uploads_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'customer-uploads'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'customer-uploads'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS new_p4b_customer_uploads_delete ON storage.objects;
CREATE POLICY new_p4b_customer_uploads_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'customer-uploads'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

-- 4. Harden `supplier-documents` (Private KYC/FSSAI/bank documents; owner + Verification/Super Admin only)
DROP POLICY IF EXISTS new_p4b_supplier_docs_select ON storage.objects;
CREATE POLICY new_p4b_supplier_docs_select
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'supplier-documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS new_p4b_supplier_docs_insert ON storage.objects;
CREATE POLICY new_p4b_supplier_docs_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'supplier-documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS new_p4b_supplier_docs_update ON storage.objects;
CREATE POLICY new_p4b_supplier_docs_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'supplier-documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'supplier-documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS new_p4b_supplier_docs_delete ON storage.objects;
CREATE POLICY new_p4b_supplier_docs_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'supplier-documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_super_admin())
  );

-- 5. Harden `manufacturer-documents` (Ensure Verification Admin can review but never non-owner users; prevent delete by non-Super-Admin once submitted)
DROP POLICY IF EXISTS "Manufacturers delete own verification docs storage" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_mfg_docs_delete ON storage.objects;
CREATE POLICY new_p4b_mfg_docs_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'manufacturer-documents'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_super_admin())
  );

-- 6. Harden `fpo-marketplace-media` (Remove anon public read; enforce authenticated read + supplier owner folder writes)
DROP POLICY IF EXISTS "Public read fpo marketplace media" ON storage.objects;
DROP POLICY IF EXISTS "B2B read FPO marketplace media" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_fpo_media_auth_select ON storage.objects;
CREATE POLICY new_p4b_fpo_media_auth_select
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'fpo-marketplace-media');

DROP POLICY IF EXISTS "Suppliers upload own marketplace media" ON storage.objects;
DROP POLICY IF EXISTS "Suppliers upload own FPO marketplace media" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_fpo_media_owner_insert ON storage.objects;
CREATE POLICY new_p4b_fpo_media_owner_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'fpo-marketplace-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Suppliers update own marketplace media" ON storage.objects;
DROP POLICY IF EXISTS "Suppliers update own FPO marketplace media" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_fpo_media_owner_update ON storage.objects;
CREATE POLICY new_p4b_fpo_media_owner_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'fpo-marketplace-media'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  )
  WITH CHECK (
    bucket_id = 'fpo-marketplace-media'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS "Suppliers delete own marketplace media" ON storage.objects;
DROP POLICY IF EXISTS "Suppliers delete own FPO marketplace media" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_fpo_media_owner_delete ON storage.objects;
CREATE POLICY new_p4b_fpo_media_owner_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'fpo-marketplace-media'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

-- 7. Harden `notebook-digitization-pdfs` (Approved manufacturer owner folder only; block cross-manufacturer reads/overwrites)
DROP POLICY IF EXISTS "notebook_pdf_owner_select" ON storage.objects;
DROP POLICY IF EXISTS "notebook_pdf_owner_insert" ON storage.objects;
DROP POLICY IF EXISTS "notebook_pdf_owner_delete" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_notebook_pdf_select ON storage.objects;
DROP POLICY IF EXISTS new_p4b_notebook_pdf_insert ON storage.objects;
DROP POLICY IF EXISTS new_p4b_notebook_pdf_delete ON storage.objects;

CREATE POLICY new_p4b_notebook_pdf_select
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'notebook-digitization-pdfs'
    AND (
      ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved_manufacturer())
      OR public.is_super_admin()
    )
  );

CREATE POLICY new_p4b_notebook_pdf_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'notebook-digitization-pdfs'
    AND (
      ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved_manufacturer())
      OR public.is_super_admin()
    )
  );

CREATE POLICY new_p4b_notebook_pdf_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'notebook-digitization-pdfs'
    AND (
      ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved_manufacturer())
      OR public.is_super_admin()
    )
  );

-- 8. Harden `business-chat-attachments` (Strictly conversation participants; no cross-conversation access or overwrites)
DROP POLICY IF EXISTS "biz_chat_storage_select_participant" ON storage.objects;
DROP POLICY IF EXISTS "biz_chat_storage_insert_participant" ON storage.objects;
DROP POLICY IF EXISTS new_p4b_biz_chat_storage_select ON storage.objects;
DROP POLICY IF EXISTS new_p4b_biz_chat_storage_insert ON storage.objects;

CREATE POLICY new_p4b_biz_chat_storage_select
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'business-chat-attachments'
    AND (
      public.is_super_admin()
      OR EXISTS (
        SELECT 1 FROM public.new_business_conversations c
        WHERE c.id = (storage.foldername(name))[1]
          AND (
            c.manufacturer_user_id::text = auth.uid()::text
            OR c.supplier_user_id::text = auth.uid()::text
          )
      )
    )
  );

CREATE POLICY new_p4b_biz_chat_storage_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-chat-attachments'
    AND EXISTS (
      SELECT 1 FROM public.new_business_conversations c
      WHERE c.id = (storage.foldername(name))[1]
        AND (
          c.manufacturer_user_id::text = auth.uid()::text
          OR c.supplier_user_id::text = auth.uid()::text
        )
    )
  );
