import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readFile(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

test('Stage 3.1 & Phase 6: Express server.ts is decommissioned and all 9 Razorpay functions remain intact', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'server.ts')), false, 'Express server.ts must be decommissioned in Phase 6');

  const existingRazorpayFns = [
    'create-payment-order',
    'verify-payment',
    'check-payment-status',
    'get-b2b-payment-data',
    'create-b2b-payment-request',
    'get-b2b-checkout-config',
    'verify-b2b-payment',
    'cancel-b2b-payment-request',
    'mark-b2b-payment-failed',
  ];
  for (const fn of existingRazorpayFns) {
    assert.equal(
      fs.existsSync(path.join(ROOT, 'supabase/functions', fn, 'index.ts')),
      true,
      `Existing Razorpay Edge Function ${fn} must remain intact`
    );
  }

  assert.equal(
    fs.existsSync(path.join(ROOT, 'supabase/functions/razorpay-webhook')),
    false,
    'No Razorpay webhook Edge Function may be introduced without approval'
  );
});

test('Stage 3.1 deliverables exist and are registered in supabase/config.toml', () => {
  const deliverables = [
    'supabase/functions/_shared/newSupabaseAuth.ts',
    'services/newSupabaseEdgeClient.ts',
    'supabase/functions/new-customer-orders/index.ts',
    'supabase/functions/new-customer-returns/index.ts',
    'supabase/functions/new-stock-availability/index.ts',
    'supabase/new_stage3_1_customer_rls.sql',
  ];

  for (const file of deliverables) {
    assert.equal(fs.existsSync(path.join(ROOT, file)), true, `Missing Stage 3.1 deliverable: ${file}`);
  }

  const configToml = readFile('supabase/config.toml');
  assert.match(configToml, /\[functions\.new-customer-orders\]\s*\nverify_jwt\s*=\s*true/);
  assert.match(configToml, /\[functions\.new-customer-returns\]\s*\nverify_jwt\s*=\s*true/);
  assert.match(configToml, /\[functions\.new-stock-availability\]\s*\nverify_jwt\s*=\s*false/);
});

test('Customer frontend services route exclusively through Supabase Edge client with zero Express /api/* calls', () => {
  const customerServices = [
    'services/newCustomerOrderService.ts',
    'services/newReturnTicketService.ts',
    'services/newOutOfStockService.ts',
    'services/newSupabaseEdgeClient.ts',
  ];

  for (const rel of customerServices) {
    const src = readFile(rel);
    const codeOnly = src
      .split('\n')
      .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n');

    assert.equal(/['"`]\/api\//.test(codeOnly), false, `${rel} must not call Express /api/* routes`);
    assert.equal(
      /(?:process\.env|import\.meta\.env)\s*(?:\.\s*|\[\s*['"`])(SUPABASE_SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET|GEMINI_API_KEY)\b/.test(
        codeOnly
      ),
      false,
      `${rel} must never access server-side secrets`
    );
  }

  assert.equal(readFile('services/newCustomerOrderService.ts').includes("'new-customer-orders'"), true);
  assert.equal(readFile('services/newReturnTicketService.ts').includes("'new-customer-returns'"), true);
  assert.equal(readFile('services/newOutOfStockService.ts').includes("'new-stock-availability'"), true);
});

test('new-customer-orders enforces auth, server-side catalog pricing, finished lot stock checks, ownership, and rollback', () => {
  const src = readFile('supabase/functions/new-customer-orders/index.ts');

  assert.equal(src.includes('authenticateRequestUser(req)'), true, 'Must verify Supabase JWT');
  assert.equal(src.includes('.from("customer_products")'), true, 'Must read authoritative catalog prices');
  assert.equal(src.includes('.from("finished_inventory_lots")'), true, 'Must validate finished lot sellable jars');
  assert.equal(src.includes('rollbackCreatedOrders'), true, 'Must roll back multi-manufacturer orders on failure');
  assert.equal(src.includes('.from("order_items").insert'), true, 'Must persist relational order_items');
  assert.equal(src.includes('String(existingRow.user_id) !== callerId'), true, 'Cancel must enforce customer ownership');
  assert.equal(src.includes('!isOwner && !isAssignedMfg && !actor.isSuperAdmin'), true, 'Order/invoice reads must enforce ownership/role');
  assert.equal(src.includes('generateInvoicePdfBytes'), true, 'Must support server-side PDF invoice generation');
});

test('new-customer-returns enforces auth, order ownership, DELIVERED check, duplicate prevention, and safe URL validation', () => {
  const src = readFile('supabase/functions/new-customer-returns/index.ts');

  assert.equal(src.includes('authenticateRequestUser(req)'), true);
  assert.equal(src.includes('.eq("user_id", callerId)'), true);
  assert.equal(src.includes('normalizedStatus !== "DELIVERED"'), true);
  assert.equal(src.includes('duplicate: true'), true);
  assert.equal(src.includes('lowerImg.startsWith("https://")'), true);
});

test('new-stock-availability enforces internal JWT on customer Notify Me mutations and bounds cart validation', () => {
  const src = readFile('supabase/functions/new-stock-availability/index.ts');

  assert.equal(src.includes('action === "products"'), true);
  assert.equal(src.includes('action === "validate_cart"'), true);
  assert.equal(src.includes('body.items.slice(0, 100)'), true);
  assert.equal(src.includes('action === "customer_subscriptions"'), true);
  assert.equal(src.includes('action === "notify_me_subscribe"'), true);
  assert.equal(src.includes('action === "notify_me_unsubscribe"'), true);
  const authMatches = src.match(/authenticateRequestUser\(req\)/g) ?? [];
  assert.ok(authMatches.length >= 3, 'All 3 customer Notify Me actions must verify Supabase JWT internally');
});

test('Stage 3.1 Customer RLS SQL migration is strictly additive and uses verified user_id/customer_id columns', () => {
  const sql = readFile('supabase/new_stage3_1_customer_rls.sql');
  const executableSql = sql
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n');

  assert.equal(/\bDROP\s+TABLE\b/i.test(executableSql), false, 'SQL must never DROP TABLE');
  assert.equal(/\bTRUNCATE\b/i.test(executableSql), false, 'SQL must never TRUNCATE');
  assert.equal(/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(executableSql), true);
  assert.equal(/table_name\s*=\s*'customer_returns'\s+AND\s+column_name\s*=\s*'user_id'/i.test(executableSql), true);
  assert.equal(
    /table_name\s*=\s*'new_customer_stock_notifications'\s+AND\s+column_name\s*=\s*'user_id'/i.test(executableSql),
    true
  );
  assert.equal(/table_name\s*=\s*'new_order_invoices'\s+AND\s+column_name\s*=\s*'customer_id'/i.test(executableSql), true);
});
