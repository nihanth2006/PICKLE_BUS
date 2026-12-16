import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return readFileSync(join(ROOT, relPath), 'utf8');
}

function collectFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

test('Phase 3 & Phase 6: Express server.ts is decommissioned, all 9 Razorpay functions, and 3 payment shared modules are preserved without webhook', () => {
  assert.equal(existsSync(join(ROOT, 'server.ts')), false, 'server.ts must be decommissioned in Phase 6');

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
    assert.equal(existsSync(join(ROOT, `supabase/functions/${fn}/index.ts`)), true, `Missing ${fn}`);
  }
  for (const shared of ['razorpay.ts', 'customerOrders.ts', 'b2bPayments.ts', 'newSupabaseAuth.ts']) {
    assert.equal(existsSync(join(ROOT, `supabase/functions/_shared/${shared}`)), true, `Missing _shared/${shared}`);
  }
  assert.equal(existsSync(join(ROOT, 'supabase/functions/razorpay-webhook')), false, 'Webhook must not exist');
});

test('Phase 3 Global: Zero active Express /api/* calls and zero secret keys in frontend source', () => {
  const dirs = ['app', 'components', 'services', 'store', 'data', 'hooks', 'lib'];
  const files = dirs.flatMap((d) => collectFiles(join(ROOT, d), ['.ts', '.tsx'])).filter((f) => !f.endsWith('.test.ts'));
  assert.ok(files.length > 50, 'Expected frontend source files to be scanned');

  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    // Strip single-line & block comments before checking for live /api/* strings
    const uncommented = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(
      uncommented,
      /['"`]\/api\/[a-zA-Z0-9_/:.-]+['"`]/,
      `Active Express /api/* call found in ${file}`
    );
    if (!file.endsWith('newRazorpayHelpers.ts')) {
      assert.doesNotMatch(
        uncommented,
        /SUPABASE_SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET/,
        `Server-side secret identifier leaked into frontend file ${file}`
      );
    }
    assert.doesNotMatch(
      uncommented,
      /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[^'"]*service_role/,
      `Hardcoded service_role token leaked in ${file}`
    );
  }
});

test('Stage 3.2 Supplier: new-supplier-hub & new-procurement enforce supplier roles, godown ownership, stock bounds, and request ownership', () => {
  const hubSrc = readText('supabase/functions/new-supplier-hub/index.ts');
  assert.match(hubSrc, /isAuthorizedSupplierOrAdmin/);
  assert.match(hubSrc, /isAuthorizedManufacturerOrAdmin/);
  assert.match(hubSrc, /Target godown not found for your supplier account/);
  assert.match(hubSrc, /INSUFFICIENT_STOCK/);
  assert.match(hubSrc, /const supplierUserId = String\(ing\.supplier_user_id\)/);
  assert.match(hubSrc, /sanitizeImages/);

  const procSrc = readText('supabase/functions/new-procurement/index.ts');
  assert.match(procSrc, /Purchase order can only be created after the supplier confirms/);
  assert.match(procSrc, /Only the assigned supplier can mark preparing or dispatch stages/);
  assert.match(procSrc, /you do not own this procurement request/);
  assert.match(procSrc, /you are not the assigned supplier recipient/);
});

test('Stage 3.3 Manufacturer: retained Edge Functions harden PDF magic bytes, FIFO statuses, and owner_id/manufacturer_id analytics alignment', () => {
  const nbSrc = readText('supabase/functions/new-notebook-tools/index.ts');
  const nbCodeOnly = nbSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.match(nbCodeOnly, /requireApprovedManufacturerOrAdmin/);
  assert.match(nbCodeOnly, /isPdfSignature/);
  assert.doesNotMatch(nbCodeOnly, /ghostscript|gs\s+-/i);

  const presSrc = readText('supabase/functions/new-preservation/index.ts');
  assert.match(presSrc, /requireApprovedManufacturerOrAdmin/);
  assert.match(presSrc, /Invalid fifoStatus/);
  assert.match(presSrc, /Quantity must be between 0\.001 and 100,000 kg/);

  const anaSrc = readText('supabase/functions/new-manufacturer-analytics/index.ts');
  assert.match(anaSrc, /requireApprovedManufacturerOrAdmin/);
  assert.match(anaSrc, /queryByOwnerOrManufacturer\("purchase_orders"/);
  assert.match(anaSrc, /queryByOwnerOrManufacturer\("new_material_receipts"/);
  assert.match(anaSrc, /queryByOwnerOrManufacturer\("new_raw_material_ledger"/);
});

test('Stages 3.4 & 3.5 Admin & Verification Admin: Super Admin enforcement, anti-escalation, and privileged audit logging', () => {
  const admSrc = readText('supabase/functions/new-admin-verification/index.ts');
  assert.match(admSrc, /requireSuperAdmin\(req\)/);
  assert.match(admSrc, /Super Admin accounts cannot be revoked here/);
  assert.match(admSrc, /You cannot revoke your own Super Admin session/);
  assert.match(admSrc, /recordAdminActionAudit/);

  const verSql = readText('supabase/verification_admin_management_migration.sql');
  assert.match(verSql, /Super admins manage platform_user_roles/);
  assert.match(verSql, /public\.is_super_admin\(\)/);

  const onbSql = readText('supabase/manufacturer_onboarding_migration.sql');
  assert.match(onbSql, /guard_manufacturer_profile_status/);
});

test('Stage 3.6 Shared Services: new-business-chat & new-deliveries enforce Open Request binding, traversal safety, manufacturer-only PO acceptance, and PO schema alignment', () => {
  const chatSrc = readText('supabase/functions/new-business-chat/index.ts');
  assert.match(chatSrc, /Open Request belongs to a different manufacturer/);
  assert.match(chatSrc, /attachmentPath\.includes\("\.\."\)/);
  assert.match(chatSrc, /only the manufacturer may accept a quotation or create a purchase order/);
  assert.match(chatSrc, /allowedMsgTypes/);

  const delivSrc = readText('supabase/functions/new-deliveries/index.ts');
  assert.match(delivSrc, /po\.manufacturer_id \?\? po\.owner_id/);
  assert.match(delivSrc, /po\.quantity_ordered \?\? po\.quantity_kg/);
  assert.match(delivSrc, /\^\[A-Za-z0-9_-\]\{3,80\}\$/);
});

test('Phase 3 Additive SQL Migrations: strictly non-destructive, correct user_id columns, participant-scoped Open Request responses, and supplier anti-self-approval trigger', () => {
  const sqlFiles = [
    'supabase/new_stage3_1_customer_rls.sql',
    'supabase/new_supabase_only_backend_migration.sql',
    'supabase/new_phase3_complete_rls_migration.sql',
  ];
  for (const rel of sqlFiles) {
    const sqlNoComments = readText(rel).replace(/--.*$/gm, '');
    assert.doesNotMatch(sqlNoComments, /\bDROP\s+TABLE\b/i, `Destructive DROP TABLE in ${rel}`);
    assert.doesNotMatch(sqlNoComments, /\bTRUNCATE\b/i, `Destructive TRUNCATE in ${rel}`);
    assert.doesNotMatch(sqlNoComments, /\bDELETE\s+FROM\b/i, `Destructive DELETE FROM in ${rel}`);
  }

  const backendSql = readText('supabase/new_supabase_only_backend_migration.sql');
  assert.match(backendSql, /table_name='customer_returns' AND column_name='user_id'/);
  assert.match(backendSql, /table_name='new_customer_stock_notifications' AND column_name='user_id'/);
  assert.match(backendSql, /mor\.manufacturer_user_id = auth\.uid\(\)/);

  const phase3Sql = readText('supabase/new_phase3_complete_rls_migration.sql');
  assert.match(phase3Sql, /new_guard_supplier_profile_verification/);
  assert.match(phase3Sql, /Suppliers cannot self-approve their own verification status/);
  assert.match(phase3Sql, /new_phase3_business_conv_participant_select/);
  assert.match(phase3Sql, /new_phase3_supplier_payreq_participant_select/);
  assert.match(phase3Sql, /new_phase3_supplier_godowns_owner_all/);
});
