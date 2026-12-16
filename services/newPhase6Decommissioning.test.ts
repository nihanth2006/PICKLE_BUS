import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_56_PICKLES } from '../data/mock/pickleList';
import { newRecipeService } from './newRecipeService';
import { ROLE_FLOW_ITEMS } from './authRoleRouting';

const ROOT = process.cwd();

const NINE_RAZORPAY_FUNCTIONS = [
  'create-payment-order',
  'verify-payment',
  'check-payment-status',
  'get-b2b-payment-data',
  'create-b2b-payment-request',
  'get-b2b-checkout-config',
  'verify-b2b-payment',
  'cancel-b2b-payment-request',
  'mark-b2b-payment-failed',
] as const;

const ELEVEN_DOMAIN_FUNCTIONS = [
  'new-customer-orders',
  'new-customer-returns',
  'new-stock-availability',
  'new-supplier-hub',
  'new-procurement',
  'new-manufacturer-analytics',
  'new-notebook-tools',
  'new-preservation',
  'new-admin-verification',
  'new-business-chat',
  'new-deliveries',
] as const;

const FOUR_SHARED_MODULES = [
  'razorpay.ts',
  'customerOrders.ts',
  'b2bPayments.ts',
  'newSupabaseAuth.ts',
] as const;

function walkCodeFiles(dirRel: string): string[] {
  const full = path.join(ROOT, dirRel);
  if (!fs.existsSync(full)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    const childRel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkCodeFiles(childRel));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      results.push(childRel);
    }
  }
  return results;
}

test('Phase 6: server.ts is completely removed from the repository root', () => {
  const serverPath = path.join(ROOT, 'server.ts');
  assert.equal(fs.existsSync(serverPath), false, 'server.ts must not exist in Phase 6');
});

test('Phase 6: package.json has zero Express dependencies and purely Expo development scripts', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const allDeps = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  };

  const forbiddenDeps = [
    'express',
    '@types/express',
    'body-parser',
    'cors',
    '@types/cors',
    'http-proxy-middleware',
    'morgan',
  ];

  for (const dep of forbiddenDeps) {
    assert.equal(dep in allDeps, false, `Forbidden Express dependency "${dep}" must not be in package.json`);
  }

  assert.equal(pkg.scripts?.dev, 'BROWSER=none CI=1 expo start --web --port 3000');
  assert.equal(pkg.scripts?.start, 'BROWSER=none CI=1 expo start --web --port 3000');
  assert.equal(pkg.scripts?.build, 'expo export --platform web');

  for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
    assert.equal(
      String(cmd).includes('server.ts'),
      false,
      `Script "${name}" must not reference server.ts`
    );
  }
});

test('Phase 6: app.json and .env.example have zero Express API endpoints or host configurations', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  assert.equal(appJson?.expo?.extra?.apiBaseUrl, undefined);

  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.equal(envExample.includes('EXPO_PUBLIC_SUPABASE_URL'), true);
  assert.equal(envExample.includes('EXPO_PUBLIC_SUPABASE_ANON_KEY'), true);
  assert.equal(envExample.includes('EXPO_PUBLIC_API_BASE_URL'), false);
  assert.equal(envExample.includes('EXPO_PUBLIC_API_URL'), false);
});

test('Phase 6: Frontend codebase has zero active Express /api/* calls and zero secret leaks', () => {
  const dirs = ['app', 'components', 'data', 'services', 'lib', 'store', 'hooks'];
  const files = dirs.flatMap(walkCodeFiles);
  assert.ok(files.length > 50, 'Substantial frontend codebase expected');

  const apiCallPattern = /['"`](\/api\/|https?:\/\/[^'"`]+\/api\/)/;
  const legacyEnvPattern = /\bEXPO_PUBLIC_API_(BASE_)?URL\b/;
  const secretLeakPattern =
    /(?:process\.env|import\.meta\.env)\s*(?:\.\s*|\[\s*['"`])(SUPABASE_SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET)\b/;

  for (const relPath of files) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    const codeOnly = content
      .split('\n')
      .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*'))
      .join('\n');

    assert.equal(
      apiCallPattern.test(codeOnly),
      false,
      `Active Express /api/* call found in ${relPath}`
    );
    assert.equal(
      legacyEnvPattern.test(codeOnly),
      false,
      `Active EXPO_PUBLIC_API_* call found in ${relPath}`
    );

    if (relPath !== 'services/newRazorpayHelpers.ts') {
      assert.equal(
        secretLeakPattern.test(codeOnly),
        false,
        `Server secret identifier leaked in ${relPath}`
      );
    }
  }
});

test('Phase 6: All 20 Supabase Edge Functions (9 Razorpay + 11 Domain) exist on disk without webhooks', () => {
  for (const fn of NINE_RAZORPAY_FUNCTIONS) {
    const full = path.join(ROOT, 'supabase/functions', fn, 'index.ts');
    assert.ok(fs.existsSync(full), `Razorpay Edge Function missing: ${fn}`);
  }

  for (const fn of ELEVEN_DOMAIN_FUNCTIONS) {
    const full = path.join(ROOT, 'supabase/functions', fn, 'index.ts');
    assert.ok(fs.existsSync(full), `Domain Edge Function missing: ${fn}`);
  }

  for (const shared of FOUR_SHARED_MODULES) {
    const full = path.join(ROOT, 'supabase/functions/_shared', shared);
    assert.ok(fs.existsSync(full), `Shared Edge Module missing: ${shared}`);
  }

  const webhookPath = path.join(ROOT, 'supabase/functions/razorpay-webhook');
  assert.equal(fs.existsSync(webhookPath), false, 'Razorpay webhook function must not exist');
});

test('Phase 6: All 56 pickle products and recipes remain intact and preserved', () => {
  assert.equal(ALL_56_PICKLES.length, 56, 'Must retain all 56 pickle varieties');
  const allRecipes = newRecipeService.getAllRecipes();
  assert.equal(allRecipes.length, 56, 'Must retain all 56 pickle recipes');

  const pickleIds = new Set(ALL_56_PICKLES.map((p) => p.id));
  assert.equal(pickleIds.size, 56, 'All 56 pickle IDs must be unique');

  const recipeProductIds = new Set(allRecipes.map((r) => r.productId));
  assert.equal(recipeProductIds.size, 56, 'All 56 recipe product IDs must be unique');
});

test('Phase 6: All 5 roles are supported and properly separated in ROLE_FLOW_ITEMS', () => {
  assert.equal(ROLE_FLOW_ITEMS.length, 5, 'Must define all 5 platform roles');
  const roleIds = ROLE_FLOW_ITEMS.map((r) => r.id);
  assert.deepEqual(roleIds, ['customer', 'supplier', 'manufacturer', 'shop_owner', 'verification_admin']);

  // Verify Super Admin is invitation-only
  const superAdminMeta = ROLE_FLOW_ITEMS.find((r) => r.id === 'verification_admin');
  assert.equal(superAdminMeta?.allowPublicSignup, false);
});

test('Phase 6: SQL migration suite exists and is strictly non-destructive', () => {
  const migrations = [
    'supabase/new_stage3_1_customer_rls.sql',
    'supabase/new_phase3_complete_rls_migration.sql',
    'supabase/new_supabase_only_backend_migration.sql',
    'supabase/new_phase4a_schema_integrity.sql',
    'supabase/new_phase4a_database_constraints.sql',
    'supabase/new_phase4a_database_indexes.sql',
    'supabase/new_phase4a_database_inventory.sql',
    'supabase/new_phase4a_validation.sql',
    'supabase/new_phase4b_rls_hardening.sql',
    'supabase/new_phase4b_function_security.sql',
    'supabase/new_phase4b_storage_security.sql',
    'supabase/new_phase4b_realtime_security.sql',
    'supabase/new_phase4b_security_tests.sql',
  ];

  for (const rel of migrations) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing migration: ${rel}`);
    const content = fs.readFileSync(full, 'utf8');
    const codeOnly = content
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

    assert.doesNotMatch(codeOnly, /\bDROP\s+TABLE\b/i, `Destructive DROP TABLE in ${rel}`);
    assert.doesNotMatch(codeOnly, /\bTRUNCATE\s+(TABLE\s+)?(?!ON\b)[a-zA-Z0-9_.]+/i, `Destructive TRUNCATE in ${rel}`);
  }
});
