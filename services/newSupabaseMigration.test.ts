import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const EXPECTED_EDGE_FUNCTIONS = [
  // Existing webhookless Razorpay payment Edge Functions (9)
  'create-payment-order',
  'verify-payment',
  'check-payment-status',
  'get-b2b-payment-data',
  'create-b2b-payment-request',
  'get-b2b-checkout-config',
  'verify-b2b-payment',
  'cancel-b2b-payment-request',
  'mark-b2b-payment-failed',
  // New project-wide Supabase-only domain Edge Functions (11)
  'new-admin-verification',
  'new-stock-availability',
  'new-notebook-tools',
  'new-customer-returns',
  'new-customer-orders',
  'new-deliveries',
  'new-preservation',
  'new-manufacturer-analytics',
  'new-business-chat',
  'new-supplier-hub',
  'new-procurement',
];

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

test('Express server.ts is completely removed', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'server.ts')), false, 'server.ts must not exist');
});

test('package.json has zero Express or custom Node backend dependencies/scripts', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const allDeps = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  };

  for (const forbidden of ['express', '@types/express', 'http-proxy-middleware', '@google/genai']) {
    assert.equal(
      forbidden in allDeps,
      false,
      `Forbidden backend dependency "${forbidden}" must be removed from package.json`
    );
  }

  for (const [scriptName, scriptCmd] of Object.entries(pkg.scripts ?? {})) {
    assert.equal(
      String(scriptCmd).includes('server.ts'),
      false,
      `package.json script "${scriptName}" must not reference server.ts`
    );
  }
});

test('app.json and .env.example have no Express API URL configuration', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  assert.equal(
    Boolean(appJson?.expo?.extra?.apiBaseUrl !== undefined),
    false,
    'app.json must not declare expo.extra.apiBaseUrl'
  );

  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.equal(envExample.includes('EXPO_PUBLIC_SUPABASE_URL'), true);
  assert.equal(envExample.includes('EXPO_PUBLIC_SUPABASE_ANON_KEY'), true);
  assert.equal(envExample.includes('EXPO_PUBLIC_API_BASE_URL'), false);
  assert.equal(envExample.includes('EXPO_PUBLIC_API_URL'), false);
});

test('Frontend codebase has zero active Express /api/* calls or secret leaks', () => {
  const dirs = ['app', 'components', 'data', 'services', 'lib', 'store'];
  const files = dirs.flatMap(walkCodeFiles);
  assert.ok(files.length > 50, 'Expected substantial frontend codebase');

  const apiCallPattern = /['"`](\/api\/|https?:\/\/[^'"`]+\/api\/)/;
  const legacyEnvPattern = /\bEXPO_PUBLIC_API_(BASE_)?URL\b/;
  const secretLeakPattern =
    /(?:process\.env|import\.meta\.env)\s*(?:\.\s*|\[\s*['"`])(SUPABASE_SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET|GEMINI_API_KEY)\b/;

  for (const relPath of files) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    // Strip single-line comments to ignore historical deprecation notes
    const codeOnly = content
      .split('\n')
      .filter((line) => !line.trim().startsWith('//') && !line.trim().startsWith('*'))
      .join('\n');

    assert.equal(
      apiCallPattern.test(codeOnly),
      false,
      `Found legacy Express /api/* reference in ${relPath}`
    );
    assert.equal(
      legacyEnvPattern.test(codeOnly),
      false,
      `Found legacy EXPO_PUBLIC_API_* reference in ${relPath}`
    );

    if (relPath === 'services/newRazorpayHelpers.ts') {
      continue;
    }

    assert.equal(
      codeOnly.includes('newRazorpayHelpers'),
      false,
      `Frontend runtime file ${relPath} must not import Node-only newRazorpayHelpers`
    );

    assert.equal(
      secretLeakPattern.test(codeOnly),
      false,
      `Found forbidden server-side secret reference in frontend file ${relPath}`
    );
  }
});

test('All 20 Supabase Edge Functions exist and are registered across config, script, and GitHub workflow', () => {
  assert.equal(EXPECTED_EDGE_FUNCTIONS.length, 20);

  const configToml = fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');
  const deployScript = fs.readFileSync(
    path.join(ROOT, 'scripts/deploy-supabase-edge-functions.sh'),
    'utf8'
  );
  const workflowYml = fs.readFileSync(
    path.join(ROOT, '.github/workflows/deploy-supabase-edge-functions.yml'),
    'utf8'
  );

  for (const fn of EXPECTED_EDGE_FUNCTIONS) {
    const entryPath = path.join(ROOT, 'supabase/functions', fn, 'index.ts');
    assert.equal(fs.existsSync(entryPath), true, `Missing Edge Function entrypoint: ${entryPath}`);

    const sectionHeader = `[functions.${fn}]`;
    assert.equal(
      configToml.includes(sectionHeader),
      true,
      `supabase/config.toml missing ${sectionHeader}`
    );
    assert.equal(
      deployScript.includes(fn),
      true,
      `scripts/deploy-supabase-edge-functions.sh missing ${fn}`
    );
    assert.equal(
      workflowYml.includes(fn),
      true,
      `.github/workflows/deploy-supabase-edge-functions.yml missing ${fn}`
    );
  }

  // Ensure shared auth helper exists
  const sharedAuthPath = path.join(ROOT, 'supabase/functions/_shared/newSupabaseAuth.ts');
  assert.equal(fs.existsSync(sharedAuthPath), true, 'Missing _shared/newSupabaseAuth.ts');

  // Verify non-interactive --yes flag is present in deployment automation
  assert.equal(deployScript.includes('--yes'), true);
  assert.equal(workflowYml.includes('--yes'), true);

  // Verify no webhook Edge Function exists
  assert.equal(
    fs.existsSync(path.join(ROOT, 'supabase/functions/razorpay-webhook')),
    false,
    'No Razorpay webhook function should exist'
  );
});

test('supabase/config.toml enables verify_jwt on all authenticated Edge Functions', () => {
  const configToml = fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');
  for (const fn of EXPECTED_EDGE_FUNCTIONS) {
    const regex = new RegExp(`\\[functions\\.${fn.replace(/-/g, '\\-')}\\]\\s*\\nverify_jwt\\s*=\\s*(true|false)`);
    const match = configToml.match(regex);
    assert.ok(match, `Could not parse verify_jwt for ${fn} in supabase/config.toml`);
    const expected = fn === 'new-stock-availability' ? 'false' : 'true';
    assert.equal(match[1], expected, `Expected verify_jwt = ${expected} for ${fn}`);
  }
});

test('Additive SQL migration exists and contains zero destructive DDL statements', () => {
  const sqlPath = path.join(ROOT, 'supabase/new_supabase_only_backend_migration.sql');
  assert.equal(fs.existsSync(sqlPath), true, 'Missing additive SQL migration');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  const executableSql = sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');

  assert.equal(/\bDROP\s+TABLE\b/i.test(executableSql), false, 'Migration must never DROP TABLE');
  assert.equal(/\bTRUNCATE\b/i.test(executableSql), false, 'Migration must never TRUNCATE');
  assert.equal(/ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(executableSql), true, 'Migration must enable RLS');
  assert.equal(/supabase_realtime/i.test(executableSql), true, 'Migration must configure Realtime publication');
});
