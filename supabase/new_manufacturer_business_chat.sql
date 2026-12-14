-- ============================================================================
-- PICKLEPRO: TWO-WAY BUSINESS CHAT MIGRATION (MANUFACTURER & SUPPLIER)
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS new_business_conversations (
  id TEXT PRIMARY KEY,
  manufacturer_user_id TEXT NOT NULL,
  manufacturer_name TEXT NOT NULL,
  supplier_user_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  request_id TEXT NOT NULL,
  ingredient_name TEXT NOT NULL,
  required_quantity NUMERIC NOT NULL,
  unit TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS new_business_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  text TEXT NOT NULL,
  timestamp TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE new_business_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE new_business_messages ENABLE ROW LEVEL SECURITY;

GRANT ALL ON new_business_conversations TO postgres, anon, authenticated, service_role;
GRANT ALL ON new_business_messages TO postgres, anon, authenticated, service_role;

DROP POLICY IF EXISTS "Enable all on new_business_conversations" ON new_business_conversations;
DROP POLICY IF EXISTS "Enable all on new_business_messages" ON new_business_messages;

CREATE POLICY "Enable all on new_business_conversations" ON new_business_conversations FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Enable all on new_business_messages" ON new_business_messages FOR ALL USING (true) WITH CHECK (true);

COMMIT;
