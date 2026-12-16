-- ============================================================================
-- MA INTI PACHALLU (PICKLEPRO)
-- UNIFIED SCALABLE MANUFACTURER <-> SUPPLIER BUSINESS CHAT SYSTEM (V2)
-- Hybrid Relational + Selective JSONB + Private Storage + Composite Indexes
-- + Summary Trigger + Structured Quotations + Hardened Participant-Only RLS
-- ============================================================================
-- Safe, additive, idempotent migration: preserves all existing conversations
-- and messages without dropping any existing tables or rows.

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. EXTEND EXISTING new_business_conversations TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.new_business_conversations (
  id TEXT PRIMARY KEY,
  manufacturer_user_id TEXT NOT NULL,
  manufacturer_name TEXT NOT NULL,
  supplier_user_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  request_id TEXT NOT NULL DEFAULT 'DIRECT',
  ingredient_name TEXT NOT NULL DEFAULT 'General Business Inquiry',
  required_quantity NUMERIC NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'kg',
  delivery_location TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.new_business_conversations
  ADD COLUMN IF NOT EXISTS ingredient_listing_id TEXT,
  ADD COLUMN IF NOT EXISTS requirement_id TEXT,
  ADD COLUMN IF NOT EXISTS desired_purchase_date TEXT,
  ADD COLUMN IF NOT EXISTS desired_delivery_date TEXT,
  ADD COLUMN IF NOT EXISTS godown_name TEXT,
  ADD COLUMN IF NOT EXISTS supplier_city TEXT,
  ADD COLUMN IF NOT EXISTS supplier_state TEXT,
  ADD COLUMN IF NOT EXISTS last_message TEXT,
  ADD COLUMN IF NOT EXISTS conversation_status TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS last_message_id TEXT,
  ADD COLUMN IF NOT EXISTS last_message_preview TEXT,
  ADD COLUMN IF NOT EXISTS last_message_at TIMESTAMPTZ DEFAULT now(),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_new_biz_conv_status'
  ) THEN
    ALTER TABLE public.new_business_conversations
      ADD CONSTRAINT chk_new_biz_conv_status
      CHECK (conversation_status IN ('active', 'archived'));
  END IF;
END $$;

UPDATE public.new_business_conversations
SET
  created_at = COALESCE(created_at, updated_at, now()),
  last_message_at = COALESCE(last_message_at, updated_at, now()),
  last_message_preview = COALESCE(last_message_preview, last_message)
WHERE created_at IS NULL OR last_message_at IS NULL OR (last_message_preview IS NULL AND last_message IS NOT NULL);

-- ----------------------------------------------------------------------------
-- 2. CREATE STRUCTURED QUOTATIONS TABLE (LINKED TO CONVERSATIONS)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.new_business_chat_quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id TEXT NOT NULL REFERENCES public.new_business_conversations(id) ON DELETE CASCADE,
  requirement_id TEXT,
  manufacturer_user_id TEXT NOT NULL,
  supplier_user_id TEXT NOT NULL,
  -- Manufacturer Request Fields
  material_name TEXT NOT NULL,
  required_quantity NUMERIC(12, 3) NOT NULL CHECK (required_quantity > 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  required_grade TEXT NOT NULL DEFAULT 'Premium',
  expected_price NUMERIC(12, 2),
  purchase_date DATE,
  expected_delivery_date DATE,
  additional_requirements TEXT,
  spec_attachment_path TEXT,
  spec_attachment_name TEXT,
  spec_attachment_mime_type TEXT,
  spec_attachment_size BIGINT,
  -- Supplier Response Fields
  quoted_price_per_unit NUMERIC(12, 2),
  available_quantity NUMERIC(12, 3),
  quoted_grade TEXT,
  delivery_commitment TEXT,
  additional_terms TEXT,
  quote_pdf_path TEXT,
  quote_pdf_name TEXT,
  quote_pdf_mime_type TEXT,
  quote_pdf_size BIGINT,
  -- Workflow State & Linkage
  status TEXT NOT NULL DEFAULT 'Sent'
    CHECK (status IN (
      'Draft',
      'Sent',
      'Viewed',
      'Quoted',
      'Negotiating',
      'Accepted',
      'Rejected',
      'Expired'
    )),
  linked_purchase_order_id TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  responded_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ
);

-- ----------------------------------------------------------------------------
-- 3. EXTEND EXISTING new_business_messages TABLE (HYBRID RELATIONAL + JSONB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.new_business_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  timestamp TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.new_business_messages
  ADD COLUMN IF NOT EXISTS message_type TEXT NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS content TEXT,
  ADD COLUMN IF NOT EXISTS attachment_path TEXT,
  ADD COLUMN IF NOT EXISTS attachment_name TEXT,
  ADD COLUMN IF NOT EXISTS attachment_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS attachment_size BIGINT,
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS quotation_id UUID REFERENCES public.new_business_chat_quotations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_status TEXT NOT NULL DEFAULT 'sent',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_new_biz_msg_type'
  ) THEN
    ALTER TABLE public.new_business_messages
      ADD CONSTRAINT chk_new_biz_msg_type
      CHECK (message_type IN ('text', 'image', 'pdf', 'quotation_request', 'quotation_response', 'system'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_new_biz_msg_delivery_status'
  ) THEN
    ALTER TABLE public.new_business_messages
      ADD CONSTRAINT chk_new_biz_msg_delivery_status
      CHECK (delivery_status IN ('sent', 'delivered', 'read'));
  END IF;
END $$;

-- Backfill content and created_at from legacy text/timestamp columns
UPDATE public.new_business_messages
SET
  content = COALESCE(content, text, ''),
  created_at = COALESCE(timestamp, created_at, now()),
  updated_at = COALESCE(updated_at, timestamp, now())
WHERE content IS NULL;

-- ----------------------------------------------------------------------------
-- 4. SCALABLE COMPOSITE INDEXES (10,000+ USERS / MILLIONS OF MESSAGES)
-- ----------------------------------------------------------------------------
-- Primary cursor pagination index: latest 30 messages & backward cursor seeks
CREATE INDEX IF NOT EXISTS idx_new_biz_msg_conv_created_id
  ON public.new_business_messages (conversation_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_msg_sender
  ON public.new_business_messages (sender_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_msg_quotation
  ON public.new_business_messages (quotation_id)
  WHERE quotation_id IS NOT NULL;

-- Fast inbox listing ordered by latest activity for each role
CREATE INDEX IF NOT EXISTS idx_new_biz_conv_mfg_last
  ON public.new_business_conversations (manufacturer_user_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_conv_sup_last
  ON public.new_business_conversations (supplier_user_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_conv_pair_req
  ON public.new_business_conversations (manufacturer_user_id, supplier_user_id, request_id);

-- Structured quotation lookups
CREATE INDEX IF NOT EXISTS idx_new_biz_quotes_conv
  ON public.new_business_chat_quotations (conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_quotes_mfg_status
  ON public.new_business_chat_quotations (manufacturer_user_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_biz_quotes_sup_status
  ON public.new_business_chat_quotations (supplier_user_id, status, updated_at DESC);

-- ----------------------------------------------------------------------------
-- 5. TRIGGER: KEEP CONVERSATION SUMMARY AUTOMATICALLY CONSISTENT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.new_sync_business_conversation_summary()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_preview TEXT;
  v_ts TIMESTAMPTZ;
BEGIN
  v_ts := COALESCE(NEW.created_at, NEW.timestamp, now());
  v_preview := CASE NEW.message_type
    WHEN 'image' THEN 'Image: ' || COALESCE(NULLIF(NEW.attachment_name, ''), 'Photo')
    WHEN 'pdf' THEN 'PDF: ' || COALESCE(NULLIF(NEW.attachment_name, ''), 'Document.pdf')
    WHEN 'quotation_request' THEN 'Quotation Request: ' || COALESCE(NULLIF(NEW.content, ''), NULLIF(NEW.text, ''), 'New RFQ')
    WHEN 'quotation_response' THEN 'Quotation Response: ' || COALESCE(NULLIF(NEW.content, ''), NULLIF(NEW.text, ''), 'Quote submitted')
    ELSE COALESCE(NULLIF(NEW.content, ''), NULLIF(NEW.text, ''), 'New message')
  END;

  UPDATE public.new_business_conversations
  SET
    last_message_id = NEW.id,
    last_message_preview = LEFT(v_preview, 180),
    last_message = LEFT(v_preview, 180),
    last_message_at = v_ts,
    updated_at = v_ts
  WHERE id = NEW.conversation_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_new_sync_business_conversation_summary ON public.new_business_messages;
CREATE TRIGGER trg_new_sync_business_conversation_summary
  AFTER INSERT ON public.new_business_messages
  FOR EACH ROW
  EXECUTE FUNCTION public.new_sync_business_conversation_summary();

-- Backfill conversation summaries for any existing threads missing last_message_id
UPDATE public.new_business_conversations c
SET
  last_message_id = latest.id,
  last_message_preview = LEFT(COALESCE(NULLIF(latest.content, ''), latest.text, ''), 180),
  last_message_at = COALESCE(latest.created_at, latest.timestamp, c.updated_at, now())
FROM (
  SELECT DISTINCT ON (conversation_id)
    conversation_id, id, content, text, created_at, timestamp
  FROM public.new_business_messages
  ORDER BY conversation_id, created_at DESC, id DESC
) latest
WHERE c.id = latest.conversation_id
  AND c.last_message_id IS NULL;

-- ----------------------------------------------------------------------------
-- 6. PRIVATE SUPABASE STORAGE BUCKET & STRICT PARTICIPANT POLICIES
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'business-chat-attachments',
  'business-chat-attachments',
  false,
  26214400, -- 25 MB ceiling (app enforces 10 MB images / 25 MB PDFs)
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

DROP POLICY IF EXISTS "biz_chat_storage_select_participant" ON storage.objects;
DROP POLICY IF EXISTS "biz_chat_storage_insert_participant" ON storage.objects;
DROP POLICY IF EXISTS "biz_chat_storage_delete_participant" ON storage.objects;

CREATE POLICY "biz_chat_storage_select_participant"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'business-chat-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.new_business_conversations c
      WHERE c.id = (storage.foldername(name))[1]
        AND (c.manufacturer_user_id = auth.uid()::text OR c.supplier_user_id = auth.uid()::text)
    )
  );

CREATE POLICY "biz_chat_storage_insert_participant"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'business-chat-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.new_business_conversations c
      WHERE c.id = (storage.foldername(name))[1]
        AND (c.manufacturer_user_id = auth.uid()::text OR c.supplier_user_id = auth.uid()::text)
    )
  );

-- ----------------------------------------------------------------------------
-- 7. HARDENED PARTICIPANT-ONLY ROW LEVEL SECURITY (REPLACING USING(true))
-- ----------------------------------------------------------------------------
ALTER TABLE public.new_business_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_business_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_business_chat_quotations ENABLE ROW LEVEL SECURITY;

-- Remove legacy permissive policies
DROP POLICY IF EXISTS "Enable all on new_business_conversations" ON public.new_business_conversations;
DROP POLICY IF EXISTS "Enable all on new_business_messages" ON public.new_business_messages;

-- Conversations policies
DROP POLICY IF EXISTS "new_biz_conv_participant_select" ON public.new_business_conversations;
DROP POLICY IF EXISTS "new_biz_conv_participant_insert" ON public.new_business_conversations;
DROP POLICY IF EXISTS "new_biz_conv_participant_update" ON public.new_business_conversations;

CREATE POLICY "new_biz_conv_participant_select"
  ON public.new_business_conversations
  FOR SELECT
  TO authenticated
  USING (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
  );

CREATE POLICY "new_biz_conv_participant_insert"
  ON public.new_business_conversations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.uid()::text = manufacturer_user_id OR auth.uid()::text = supplier_user_id)
    AND manufacturer_user_id <> supplier_user_id
  );

CREATE POLICY "new_biz_conv_participant_update"
  ON public.new_business_conversations
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
  )
  WITH CHECK (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
  );

-- Messages policies (prevents sender impersonation and cross-conversation reads)
DROP POLICY IF EXISTS "new_biz_msg_participant_select" ON public.new_business_messages;
DROP POLICY IF EXISTS "new_biz_msg_participant_insert" ON public.new_business_messages;
DROP POLICY IF EXISTS "new_biz_msg_participant_update" ON public.new_business_messages;

CREATE POLICY "new_biz_msg_participant_select"
  ON public.new_business_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.new_business_conversations c
      WHERE c.id = conversation_id
        AND (c.manufacturer_user_id = auth.uid()::text OR c.supplier_user_id = auth.uid()::text)
    )
  );

CREATE POLICY "new_biz_msg_participant_insert"
  ON public.new_business_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_id = auth.uid()::text
    AND EXISTS (
      SELECT 1
      FROM public.new_business_conversations c
      WHERE c.id = conversation_id
        AND (
          (c.manufacturer_user_id = auth.uid()::text AND sender_role = 'manufacturer')
          OR (c.supplier_user_id = auth.uid()::text AND sender_role = 'supplier')
        )
    )
  );

CREATE POLICY "new_biz_msg_participant_update"
  ON public.new_business_messages
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.new_business_conversations c
      WHERE c.id = conversation_id
        AND (c.manufacturer_user_id = auth.uid()::text OR c.supplier_user_id = auth.uid()::text)
    )
  );

-- Quotations policies
DROP POLICY IF EXISTS "new_biz_quote_participant_select" ON public.new_business_chat_quotations;
DROP POLICY IF EXISTS "new_biz_quote_mfg_insert" ON public.new_business_chat_quotations;
DROP POLICY IF EXISTS "new_biz_quote_participant_update" ON public.new_business_chat_quotations;

CREATE POLICY "new_biz_quote_participant_select"
  ON public.new_business_chat_quotations
  FOR SELECT
  TO authenticated
  USING (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
  );

CREATE POLICY "new_biz_quote_mfg_insert"
  ON public.new_business_chat_quotations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (auth.uid()::text = manufacturer_user_id OR auth.uid()::text = supplier_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.new_business_conversations c
      WHERE c.id = conversation_id
        AND c.manufacturer_user_id = manufacturer_user_id
        AND c.supplier_user_id = supplier_user_id
    )
  );

CREATE POLICY "new_biz_quote_participant_update"
  ON public.new_business_chat_quotations
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
  )
  WITH CHECK (
    auth.uid()::text = manufacturer_user_id
    OR auth.uid()::text = supplier_user_id
  );

-- ----------------------------------------------------------------------------
-- 8. SUPABASE REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.new_business_conversations;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.new_business_messages;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.new_business_chat_quotations;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

COMMIT;
