-- ============================================================================
-- MA INTI PACHALLU (PICKLEPRO)
-- SUPPLIER-TO-MANUFACTURER RAZORPAY PAYMENT REQUESTS IN BUSINESS CHAT
-- ============================================================================
-- Safe, additive, idempotent migration:
-- - Preserves all existing purchase_orders, customer_orders, conversations, and messages
-- - Never creates duplicate customer payment systems
-- - Enforces single active payment request per purchase_order_id (prevents double billing)
-- - Preserves full immutable payment history audit trail
-- - Enforces strict participant-only RLS (status updates restricted to verified server/webhook)

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. EXTEND EXISTING purchase_orders WITH PAYMENT TRACKING FIELDS
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.purchase_orders
  ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS razorpay_order_id TEXT,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS latest_payment_request_id TEXT;

CREATE INDEX IF NOT EXISTS idx_purchase_orders_payment_status
  ON public.purchase_orders (payment_status);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_razorpay_order_id
  ON public.purchase_orders (razorpay_order_id)
  WHERE razorpay_order_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. EXTEND EXISTING new_business_messages TO SUPPORT 'payment_request' CARDS
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.new_business_messages
  DROP CONSTRAINT IF EXISTS chk_new_biz_msg_type;

ALTER TABLE IF EXISTS public.new_business_messages
  ADD CONSTRAINT chk_new_biz_msg_type
  CHECK (
    message_type IN (
      'text',
      'image',
      'pdf',
      'quotation_request',
      'quotation_response',
      'payment_request',
      'system'
    )
  );

-- Update existing conversation summary trigger so payment request cards show clean previews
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
    WHEN 'payment_request' THEN 'Payment Request: ' || COALESCE(NULLIF(NEW.content, ''), NULLIF(NEW.text, ''), 'Razorpay payment requested')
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

-- ----------------------------------------------------------------------------
-- 3. SUPPLIER-TO-MANUFACTURER PAYMENT REQUESTS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.new_supplier_payment_requests (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES public.new_business_conversations(id) ON DELETE CASCADE,
  purchase_order_id TEXT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE RESTRICT,
  supplier_user_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL DEFAULT 'Verified Supplier',
  manufacturer_user_id TEXT NOT NULL,
  manufacturer_name TEXT NOT NULL DEFAULT 'Manufacturer Partner',
  product_name TEXT NOT NULL,
  quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'kg',
  agreed_amount_inr NUMERIC(12, 2) NOT NULL CHECK (agreed_amount_inr > 0),
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 100),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  description TEXT NOT NULL DEFAULT '',
  remarks TEXT,
  -- Razorpay references & environment metadata
  razorpay_mode TEXT NOT NULL DEFAULT 'test' CHECK (razorpay_mode IN ('test', 'live')),
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT,
  razorpay_signature_verified BOOLEAN NOT NULL DEFAULT false,
  razorpay_qr_code_id TEXT,
  razorpay_qr_image_url TEXT,
  payment_method TEXT,
  -- Authoritative lifecycle status
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('CREATED', 'PENDING', 'AUTHORIZED', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED')),
  failure_reason TEXT,
  chat_message_id TEXT,
  expires_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Prevent duplicate active payment requests for the same order unless prior request
-- has failed, expired, or been explicitly cancelled
CREATE UNIQUE INDEX IF NOT EXISTS idx_new_sup_pay_req_one_active_per_order
  ON public.new_supplier_payment_requests (purchase_order_id)
  WHERE status IN ('CREATED', 'PENDING', 'AUTHORIZED');

CREATE INDEX IF NOT EXISTS idx_new_sup_pay_req_conv
  ON public.new_supplier_payment_requests (conversation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_sup_pay_req_order
  ON public.new_supplier_payment_requests (purchase_order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_sup_pay_req_rzp_order
  ON public.new_supplier_payment_requests (razorpay_order_id);

CREATE INDEX IF NOT EXISTS idx_new_sup_pay_req_parties
  ON public.new_supplier_payment_requests (supplier_user_id, manufacturer_user_id, status);

-- ----------------------------------------------------------------------------
-- 4. IMMUTABLE ORDER PAYMENT HISTORY & WEBHOOK IDEMPOTENCY AUDIT TRAIL
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.new_supplier_payment_history (
  id TEXT PRIMARY KEY,
  payment_request_id TEXT NOT NULL REFERENCES public.new_supplier_payment_requests(id) ON DELETE CASCADE,
  purchase_order_id TEXT NOT NULL REFERENCES public.purchase_orders(id) ON DELETE RESTRICT,
  conversation_id TEXT NOT NULL REFERENCES public.new_business_conversations(id) ON DELETE CASCADE,
  supplier_user_id TEXT NOT NULL,
  manufacturer_user_id TEXT NOT NULL,
  amount_inr NUMERIC(12, 2) NOT NULL,
  amount_paise BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  razorpay_order_id TEXT NOT NULL,
  razorpay_payment_id TEXT,
  payment_status TEXT NOT NULL
    CHECK (payment_status IN ('CREATED', 'PENDING', 'AUTHORIZED', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED')),
  event_source TEXT NOT NULL DEFAULT 'backend'
    CHECK (event_source IN ('supplier_request', 'checkout_verify', 'razorpay_webhook', 'supplier_cancel', 'system')),
  webhook_event_id TEXT,
  failure_reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_new_sup_pay_hist_webhook_event
  ON public.new_supplier_payment_history (webhook_event_id)
  WHERE webhook_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_new_sup_pay_hist_order
  ON public.new_supplier_payment_history (purchase_order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_sup_pay_hist_req
  ON public.new_supplier_payment_history (payment_request_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. STRICT PARTICIPANT-ONLY ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------
ALTER TABLE public.new_supplier_payment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_supplier_payment_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.new_supplier_payment_requests TO authenticated;
GRANT SELECT ON public.new_supplier_payment_history TO authenticated;
GRANT ALL ON public.new_supplier_payment_requests TO service_role;
GRANT ALL ON public.new_supplier_payment_history TO service_role;

-- Only the linked supplier or manufacturer can read payment requests
DROP POLICY IF EXISTS "new_sup_pay_req_participant_select" ON public.new_supplier_payment_requests;
CREATE POLICY "new_sup_pay_req_participant_select"
  ON public.new_supplier_payment_requests
  FOR SELECT
  TO authenticated
  USING (
    auth.uid()::text = supplier_user_id
    OR auth.uid()::text = manufacturer_user_id
  );

-- No direct client INSERT/UPDATE/DELETE policies on new_supplier_payment_requests or history:
-- all creations, verifications, cancellations, and webhook updates MUST execute through
-- verified backend/Edge Function endpoints using service_role so no client can forge PAID status.

DROP POLICY IF EXISTS "new_sup_pay_hist_participant_select" ON public.new_supplier_payment_history;
CREATE POLICY "new_sup_pay_hist_participant_select"
  ON public.new_supplier_payment_history
  FOR SELECT
  TO authenticated
  USING (
    auth.uid()::text = supplier_user_id
    OR auth.uid()::text = manufacturer_user_id
  );

-- ----------------------------------------------------------------------------
-- 6. SUPABASE REALTIME PUBLICATION FOR LIVE PAYMENT CARD UPDATES
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.new_supplier_payment_requests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

COMMIT;
