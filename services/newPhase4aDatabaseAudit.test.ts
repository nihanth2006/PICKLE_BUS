import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_56_PICKLES } from '../data/mock/pickleList';

const ROOT = process.cwd();

const PHASE4A_SQL_FILES = [
  'supabase/new_phase4a_database_inventory.sql',
  'supabase/new_phase4a_schema_integrity.sql',
  'supabase/new_phase4a_database_constraints.sql',
  'supabase/new_phase4a_database_indexes.sql',
  'supabase/new_phase4a_validation.sql',
];

function stripSqlComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function assertBalancedSqlSyntax(sql: string, fileLabel: string) {
  const cleaned = stripSqlComments(sql);

  // Dollar-quote tags ($$) must appear in balanced pairs
  const dollarMatches = cleaned.match(/\$\$/g) ?? [];
  assert.equal(
    dollarMatches.length % 2,
    0,
    `${fileLabel}: unbalanced $$ dollar-quote delimiters (${dollarMatches.length})`
  );

  // Parentheses must balance outside single-quoted strings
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
    assert.ok(depth >= 0, `${fileLabel}: unexpected closing ')' at index ${i}`);
  }
  assert.equal(inSingle, false, `${fileLabel}: unterminated single-quoted SQL string`);
  assert.equal(depth, 0, `${fileLabel}: unbalanced parentheses (final depth=${depth})`);
}

test('Phase 4A: all five new_phase4a_*.sql files exist and follow the new-prefix rule', () => {
  for (const rel of PHASE4A_SQL_FILES) {
    const base = path.basename(rel);
    assert.ok(base.startsWith('new_'), `${rel} must start with new_`);
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing ${rel}`);
  }
});

test('Phase 4A: SQL syntax validation (balanced quotes, $$, parentheses, statements)', () => {
  for (const rel of PHASE4A_SQL_FILES) {
    const sql = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(sql.trim().length > 200, `${rel} should contain non-trivial SQL`);
    assertBalancedSqlSyntax(sql, rel);
  }
  // Also validate modified Phase 3 SQL files
  for (const rel of [
    'supabase/new_stage3_1_customer_rls.sql',
    'supabase/new_phase3_complete_rls_migration.sql',
  ]) {
    const sql = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assertBalancedSqlSyntax(sql, rel);
  }
});

test('Phase 4A: zero destructive DDL or CASCADE operations in all Phase 4A migrations', () => {
  const forbiddenPatterns: Array<{ label: string; re: RegExp }> = [
    { label: 'DROP TABLE', re: /\bDROP\s+TABLE\b/i },
    { label: 'TRUNCATE', re: /\bTRUNCATE\b/i },
    { label: 'DELETE FROM', re: /\bDELETE\s+FROM\b/i },
    { label: 'DROP COLUMN', re: /\bDROP\s+COLUMN\b/i },
    { label: 'ON DELETE CASCADE', re: /\bON\s+DELETE\s+CASCADE\b/i },
  ];

  for (const rel of PHASE4A_SQL_FILES) {
    const cleaned = stripSqlComments(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    for (const rule of forbiddenPatterns) {
      assert.equal(
        rule.re.test(cleaned),
        false,
        `${rel} must not contain destructive statement: ${rule.label}`
      );
    }
  }
});

test('Phase 4A: inventory & validation scripts are strictly READ-ONLY', () => {
  const writePattern = /\b(INSERT\s+INTO|UPDATE\s+public\.|DELETE\s+FROM|ALTER\s+TABLE|CREATE\s+TABLE|CREATE\s+INDEX|DROP\s+)/i;
  for (const rel of [
    'supabase/new_phase4a_database_inventory.sql',
    'supabase/new_phase4a_validation.sql',
  ]) {
    const cleaned = stripSqlComments(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    assert.equal(
      writePattern.test(cleaned),
      false,
      `${rel} must remain strictly READ-ONLY`
    );
  }
});

test('Phase 4A: new_order_invoices schema mismatch is reconciled in SQL and new-customer-orders Edge Function', () => {
  const integritySql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase4a_schema_integrity.sql'),
    'utf8'
  );
  assert.match(integritySql, /ADD COLUMN IF NOT EXISTS invoice_snapshot JSONB/i);
  assert.match(integritySql, /ADD COLUMN IF NOT EXISTS customer_id UUID/i);
  assert.match(integritySql, /ADD COLUMN IF NOT EXISTS manufacturer_id UUID/i);
  assert.match(integritySql, /new_reconcile_order_invoice_fields/i);
  assert.match(integritySql, /NEW\.customer_user_id := NEW\.customer_id/i);
  assert.match(integritySql, /NEW\.order_number := COALESCE/i);

  const stage31Sql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_stage3_1_customer_rls.sql'),
    'utf8'
  );
  assert.match(
    stage31Sql,
    /table_name = 'new_order_invoices' AND column_name = 'customer_user_id'/i
  );

  const ordersFn = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/new-customer-orders/index.ts'),
    'utf8'
  );
  assert.match(ordersFn, /order_number:\s*orderNumber/);
  assert.match(ordersFn, /customer_user_id:\s*callerId/);
  assert.match(ordersFn, /manufacturer_user_id:\s*mfgInfo\?\.userId/);
  assert.match(ordersFn, /manufacturer_snapshot:/);
  assert.match(ordersFn, /customer_snapshot:/);
  assert.match(ordersFn, /items_snapshot:/);
  assert.match(ordersFn, /invoice_snapshot:\s*invSnap/);
});

test('Phase 4A: Phase 3 RLS TEXT vs UUID casting bug and supplier verification guard are fixed', () => {
  const phase3Sql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase3_complete_rls_migration.sql'),
    'utf8'
  );
  // Must compare TEXT user IDs on chat/payment tables using ::text casts
  assert.match(phase3Sql, /manufacturer_user_id::text = auth\.uid\(\)::text/);
  assert.match(phase3Sql, /supplier_user_id::text = auth\.uid\(\)::text/);
  // Must guard verification_status and status on live supplier_profiles (not just boolean verified)
  assert.match(phase3Sql, /verification_status/);
  assert.match(phase3Sql, /IN \('verified', 'approved'\)/);
});

test('Phase 4A: all new FKs and CHECK constraints use NOT VALID to preserve existing data', () => {
  const constraintsSql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase4a_database_constraints.sql'),
    'utf8'
  );
  assert.match(constraintsSql, /FOREIGN KEY \(%I\) REFERENCES %I\.%I \(%I\) ON DELETE %s NOT VALID/i);
  assert.match(constraintsSql, /CHECK \(%s\) NOT VALID/i);
  // Verifies key missing FKs are registered
  for (const fkName of [
    'fk_new_p4a_order_items_product',
    'fk_new_p4a_returns_order',
    'fk_new_p4a_chat_msg_conv',
    'fk_new_p4a_mfg_recipes_product',
    'fk_new_p4a_open_req_mfg_user',
    'fk_new_p4a_platform_user_roles_user',
  ]) {
    assert.ok(constraintsSql.includes(fkName), `Expected FK constraint ${fkName}`);
  }
});

test('Phase 4A: justified role-wise indexes cover Customer, Supplier, Manufacturer, Admin, and Shared queries', () => {
  const idxSql = fs.readFileSync(
    path.join(ROOT, 'supabase/new_phase4a_database_indexes.sql'),
    'utf8'
  );
  for (const idxName of [
    'idx_new_p4a_orders_user_created',
    'idx_new_p4a_invoices_order_number',
    'idx_new_p4a_notifications_inbox',
    'idx_new_p4a_supplier_profiles_ver_status',
    'idx_new_p4a_mfg_recipes_product',
    'idx_new_p4a_preservation_fifo',
    'idx_new_p4a_open_req_status_created',
    'idx_new_p4a_platform_user_roles_user',
    'idx_new_p4a_chat_msg_conv_ts',
  ]) {
    assert.ok(idxSql.includes(idxName), `Expected index ${idxName}`);
  }
});

test('Phase 4A & Phase 6: Express server.ts is decommissioned, all 9 Razorpay Edge Functions, and all 56 pickles remain intact', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'server.ts')), false, 'server.ts must be decommissioned in Phase 6');
  assert.equal(ALL_56_PICKLES.length, 56, 'All 56 pickle products must remain intact');

  const razorpayFns = [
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
  for (const fn of razorpayFns) {
    assert.ok(
      fs.existsSync(path.join(ROOT, 'supabase/functions', fn, 'index.ts')),
      `Razorpay Edge Function ${fn} must remain intact`
    );
  }
});
