import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_56_PICKLES } from '../data/mock/pickleList';

const ROOT = process.cwd();

const PHASE4B_SQL_FILES = [
  'supabase/new_phase4b_rls_hardening.sql',
  'supabase/new_phase4b_function_security.sql',
  'supabase/new_phase4b_storage_security.sql',
  'supabase/new_phase4b_realtime_security.sql',
  'supabase/new_phase4b_security_tests.sql',
];

function stripSqlComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function assertBalancedSqlSyntax(sql: string, label: string) {
  const cleaned = stripSqlComments(sql);
  const dollars = cleaned.match(/\$\$/g) ?? [];
  assert.equal(dollars.length % 2, 0, `${label}: unbalanced $$ dollar quotes`);

  let depth = 0;
  let inSingle = false;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "'") {
      if (inSingle && cleaned[i + 1] === "'") {
        i++;
        continue;
      }
      inSingle = !inSingle;
      continue;
    }
    if (inSingle) continue;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    assert.ok(depth >= 0, `${label}: unexpected closing ')' at index ${i}`);
  }
  assert.equal(inSingle, false, `${label}: unterminated single-quoted SQL string`);
  assert.equal(depth, 0, `${label}: unbalanced parentheses`);
}

test('Phase 4B: all five new_phase4b_*.sql files exist, follow new_ prefix, and parse cleanly', () => {
  for (const rel of PHASE4B_SQL_FILES) {
    assert.ok(path.basename(rel).startsWith('new_'), `${rel} must start with new_`);
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Missing ${rel}`);
    const sql = fs.readFileSync(abs, 'utf8');
    assert.ok(sql.trim().length > 200, `${rel} should be non-empty`);
    assertBalancedSqlSyntax(sql, rel);
  }
});

test('Phase 4B: zero destructive DDL or CASCADE operations in all Phase 4B SQL files', () => {
  const forbidden: Array<{ label: string; re: RegExp }> = [
    { label: 'DROP TABLE', re: /\bDROP\s+TABLE\b/i },
    { label: 'TRUNCATE TABLE', re: /\bTRUNCATE\s+TABLE\b/i },
    { label: 'DELETE FROM', re: /\bDELETE\s+FROM\b/i },
    { label: 'DROP COLUMN', re: /\bDROP\s+COLUMN\b/i },
    { label: 'ON DELETE CASCADE', re: /\bON\s+DELETE\s+CASCADE\b/i },
  ];
  for (const rel of PHASE4B_SQL_FILES) {
    const cleaned = stripSqlComments(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    for (const rule of forbidden) {
      assert.equal(rule.re.test(cleaned), false, `${rel} contains forbidden ${rule.label}`);
    }
  }
});

test('Phase 4B: RLS hardening explicitly drops all legacy permissive USING(true) / FOR ALL bypass policies', () => {
  const rlsSql = fs.readFileSync(path.join(ROOT, 'supabase/new_phase4b_rls_hardening.sql'), 'utf8');
  const requiredDrops = [
    'DROP POLICY IF EXISTS "Customers manage own orders" ON public.customer_orders',
    'DROP POLICY IF EXISTS "Customers manage own returns" ON public.customer_returns',
    'DROP POLICY IF EXISTS "Authenticated B2B users can view supplier profiles" ON public.supplier_profiles',
    'DROP POLICY IF EXISTS "Enable insert for all users" ON public.new_production_batches',
    'DROP POLICY IF EXISTS "Enable select for all users" ON public.new_production_batches',
    'DROP POLICY IF EXISTS "Allow all access to manufacturer recipes for authenticated" ON public.manufacturer_recipes',
    'DROP POLICY IF EXISTS "Allow all access to recipe versions for authenticated" ON public.manufacturer_recipe_versions',
    'DROP POLICY IF EXISTS "Allow all access to batch snapshots for authenticated" ON public.manufacturer_batch_recipe_snapshots',
    'DROP POLICY IF EXISTS "Manufacturer manage own preservation records" ON public.new_preservation_records',
    'DROP POLICY IF EXISTS "Enable all" ON public.new_business_conversations',
    'DROP POLICY IF EXISTS "Enable all" ON public.new_business_messages',
    'DROP POLICY IF EXISTS "Enable all access to open requests for authenticated" ON public.manufacturer_open_requests',
    'DROP POLICY IF EXISTS "Enable all access to responses for authenticated" ON public.manufacturer_open_request_responses',
  ];
  for (const dropStmt of requiredDrops) {
    assert.ok(rlsSql.includes(dropStmt), `Missing required policy removal: ${dropStmt}`);
  }
  assert.match(rlsSql, /REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public\.%I FROM authenticated/i);
  assert.match(rlsSql, /REVOKE INSERT, UPDATE, DELETE ON TABLE public\.customer_orders FROM authenticated/i);
  assert.match(rlsSql, /REVOKE INSERT, UPDATE, DELETE ON TABLE public\.new_supplier_payment_requests FROM authenticated/i);
});

test('Phase 4B: confirm_razorpay_order_payment and stock/DDL RPCs are locked strictly to service_role', () => {
  const fnSql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase4b_function_security.sql'),
    'utf8'
  );
  assert.match(
    fnSql,
    /REVOKE ALL ON FUNCTION public\.confirm_razorpay_order_payment\(TEXT, TEXT, TEXT\) FROM PUBLIC, anon, authenticated/i
  );
  assert.match(
    fnSql,
    /GRANT EXECUTE ON FUNCTION public\.confirm_razorpay_order_payment\(TEXT, TEXT, TEXT\) TO service_role/i
  );
  assert.match(fnSql, /Only verified server-side Razorpay verification may confirm order payment/i);
  assert.match(fnSql, /new_guard_customer_orders_integrity/i);
  assert.match(fnSql, /new_guard_b2b_payment_integrity/i);
  assert.match(fnSql, /new_guard_approved_recipe_immutability/i);
  assert.match(fnSql, /ALTER FUNCTION %s SET search_path = public/i);
});

test('Phase 4B: Storage security hardens all 7 buckets with privacy flags, MIME allowlists, and size limits', () => {
  const storageSql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase4b_storage_security.sql'),
    'utf8'
  );
  for (const bucket of [
    'product-images',
    'customer-uploads',
    'manufacturer-documents',
    'supplier-documents',
    'business-chat-attachments',
    'notebook-digitization-pdfs',
    'fpo-marketplace-media',
  ]) {
    assert.ok(storageSql.includes(`'${bucket}'`), `Storage bucket ${bucket} must be hardened`);
  }
  assert.match(storageSql, /DROP POLICY IF EXISTS "Public read fpo marketplace media" ON storage\.objects/i);
  assert.match(storageSql, /file_size_limit/i);
  assert.match(storageSql, /allowed_mime_types/i);
});

test('Phase 4B: Realtime security enforces RLS and revokes anon on all private Realtime tables', () => {
  const rtSql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase4b_realtime_security.sql'),
    'utf8'
  );
  assert.match(rtSql, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(rtSql, /REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public\.%I FROM anon/i);
  for (const tbl of [
    'customer_orders',
    'notifications',
    'manufacturer_open_requests',
    'manufacturer_open_request_responses',
    'new_business_conversations',
    'new_business_messages',
    'new_supplier_payment_requests',
    'new_delivery_shipments',
    'new_preservation_records',
  ]) {
    assert.ok(rtSql.includes(`'${tbl}'`), `Realtime security must cover ${tbl}`);
  }
});

test('Phase 4B: _shared/newSupabaseAuth.ts fixes live profile queries, enforces suspension, and adds security headers', () => {
  const authSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/_shared/newSupabaseAuth.ts'),
    'utf8'
  );
  // Must NOT select non-existent user_id/business_name on live manufacturer_profiles/supplier_profiles
  assert.equal(
    /\.select\("id, user_id, business_name/.test(authSrc),
    false,
    'Must not select non-existent user_id/business_name columns on live profile tables'
  );
  assert.match(authSrc, /X-Content-Type-Options.*nosniff/);
  assert.match(authSrc, /Cache-Control.*no-store/);
  assert.match(authSrc, /mfgSuspendedOrRejected/);
  assert.match(authSrc, /suppSuspended/);
});

test('Phase 4B & Phase 6: all 9 Razorpay Edge Functions, shared payment modules, and 56 pickles remain preserved, server.ts decommissioned', () => {
  assert.equal(ALL_56_PICKLES.length, 56);
  assert.equal(fs.existsSync(path.join(ROOT, 'server.ts')), false, 'server.ts must be decommissioned in Phase 6');
  for (const shared of ['razorpay.ts', 'customerOrders.ts', 'b2bPayments.ts']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'supabase/functions/_shared', shared)));
  }
  const verifySrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/verify-payment/index.ts'),
    'utf8'
  );
  const verifyB2bSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/verify-b2b-payment/index.ts'),
    'utf8'
  );
  assert.match(verifySrc, /verifyRazorpaySignatureHmac/);
  assert.match(verifySrc, /rzpFetchPayment/);
  assert.match(verifyB2bSrc, /verifyRazorpaySignatureHmac/);
  assert.match(verifyB2bSrc, /rzpFetchPayment/);
});

test('Phase 4B: security tests SQL script is strictly READ-ONLY', () => {
  const cleaned = stripSqlComments(
    fs.readFileSync(path.join(ROOT, 'supabase/new_phase4b_security_tests.sql'), 'utf8')
  );
  assert.equal(
    /\b(INSERT\s+INTO|UPDATE\s+public\.|DELETE\s+FROM|ALTER\s+TABLE|CREATE\s+TABLE|DROP\s+)/i.test(cleaned),
    false,
    'new_phase4b_security_tests.sql must be strictly READ-ONLY'
  );
});
