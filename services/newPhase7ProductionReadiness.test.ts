import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  sanitizeSpreadsheetCell,
  sanitizeSpreadsheetRows,
  buildNotebookWorkbookBuffer,
} from './notebookExcelService';
import { ALL_56_PICKLES } from '../data/mock/pickleList';
import { newRecipeService } from './newRecipeService';

const ROOT = process.cwd();

test('Phase 7 Security: Excel notebook export neutralizes formula injection while preserving numbers and clean strings', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD|\' /C calc\'!A0'), "'=CMD|' /C calc'!A0");
  assert.equal(sanitizeSpreadsheetCell('+SUM(A1:A5)'), "'+SUM(A1:A5)");
  assert.equal(sanitizeSpreadsheetCell('-2+3+cmd'), "'-2+3+cmd");
  assert.equal(sanitizeSpreadsheetCell('@SUM(1+1)'), "'@SUM(1+1)");
  assert.equal(sanitizeSpreadsheetCell('  =HYPERLINK("http://evil.test")'), "'  =HYPERLINK(\"http://evil.test\")");
  assert.equal(sanitizeSpreadsheetCell('Avakaya Mango Pickle'), 'Avakaya Mango Pickle');
  assert.equal(sanitizeSpreadsheetCell(450.5), 450.5);

  const rows = sanitizeSpreadsheetRows([
    ['Avakaya', '=1+1', 120],
    ['Gongura', '+10', 95],
  ]);
  assert.deepEqual(rows, [
    ['Avakaya', "'=1+1", 120],
    ['Gongura', "'+10", 95],
  ]);

  const built = buildNotebookWorkbookBuffer({
    registerTitle: '=MaliciousTitle',
    sourceFileName: 'register.pdf',
    detectedColumns: ['Date', 'Pickle Name', 'Qty'],
    entries: [
      {
        id: 'e-1',
        serialNo: '1',
        date: '2026-12-01',
        month: 'Dec',
        productName: '=HYPERLINK("https://evil.example","Click")',
        quantity: 10,
        unit: 'kg',
        unitPrice: 300,
        totalAmount: 3000,
        customerName: '+Distributor',
        remarks: '@note',
        confidence: 'High',
      },
    ],
  });
  assert.ok(built.buffer.byteLength > 100);
  assert.deepEqual(built.sheetNames, ['Ledger Entries', 'Summary & Totals']);
});

test('Phase 7 Security: Edge Function shared auth supports production ALLOWED_ORIGINS CORS allowlist and nosniff/no-store headers', () => {
  const authSrc = fs.readFileSync(
    path.join(ROOT, 'supabase/functions/_shared/newSupabaseAuth.ts'),
    'utf8'
  );
  assert.match(authSrc, /export function resolveCorsHeaders/);
  assert.match(authSrc, /Deno\.env\.get\("ALLOWED_ORIGINS"\)/);
  assert.match(authSrc, /Vary:\s*"Origin"/);
  assert.match(authSrc, /"X-Content-Type-Options":\s*"nosniff"/);
  assert.match(authSrc, /"Cache-Control":\s*"no-store"/);

  const envExample = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  assert.match(envExample, /^ALLOWED_ORIGINS=\s*$/m);
  assert.doesNotMatch(envExample, /rzp_(live|test)_[A-Za-z0-9]+/);
  assert.doesNotMatch(envExample, /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/);

  const gitignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(gitignore, /^\.env\*$/m);
});

test('Phase 7 Mobile Release Config: app.json and eas.json include Android/iOS IDs, version codes, privacy descriptions, deep links, and production profiles', () => {
  const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const expo = appJson.expo;

  assert.equal(expo.scheme, 'picklepro');
  assert.equal(expo.ios.bundleIdentifier, 'com.picklepro.intelligence');
  assert.equal(typeof expo.ios.buildNumber, 'string');
  assert.ok(expo.ios.infoPlist.NSCameraUsageDescription.length > 20);
  assert.ok(expo.ios.infoPlist.NSPhotoLibraryUsageDescription.length > 20);
  assert.deepEqual(expo.ios.infoPlist.LSApplicationQueriesSchemes, ['tez', 'phonepe', 'paytmmp']);

  assert.equal(expo.android.package, 'com.picklepro.intelligence');
  assert.equal(typeof expo.android.versionCode, 'number');
  assert.ok(expo.android.versionCode >= 1);
  assert.ok(Array.isArray(expo.android.intentFilters) && expo.android.intentFilters.length >= 1);
  assert.equal(expo.android.intentFilters[0].data[0].scheme, 'picklepro');
  assert.equal(expo.splash.image, './assets/new_ma_inti_pachallu_logo.png');
  assert.equal(fs.existsSync(path.join(ROOT, 'assets/new_ma_inti_pachallu_logo.png')), true);

  const easJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'eas.json'), 'utf8'));
  assert.equal(easJson.build.preview.android.buildType, 'apk');
  assert.equal(easJson.build.production.android.buildType, 'app-bundle');
  assert.equal(easJson.build.production.autoIncrement, true);
});

test('Phase 7 Documentation: newProductionReleaseGuide.md exists, covers all 14 required topics, and contains zero real secrets', () => {
  const guidePath = path.join(ROOT, 'docs/newProductionReleaseGuide.md');
  assert.equal(fs.existsSync(guidePath), true, 'Missing docs/newProductionReleaseGuide.md');
  const guide = fs.readFileSync(guidePath, 'utf8');

  const requiredHeadings = [
    '## 1. Final System Architecture',
    '## 2. Frontend Setup',
    '## 3. Supabase Setup',
    '## 4. Environment Variables',
    '## 5. Edge Function Deployment',
    '## 6. Database Migration History',
    '## 7. Authentication and Roles',
    '## 8. RLS and Permissions',
    '## 9. Razorpay Integration',
    '## 10. Android Build Instructions',
    '## 11. iOS Build Instructions',
    '## 12. Backup and Recovery',
    '## 13. Troubleshooting',
    '## 14. Production Deployment Procedure',
  ];

  for (const heading of requiredHeadings) {
    assert.ok(guide.includes(heading), `Release guide missing section: ${heading}`);
  }

  assert.doesNotMatch(guide, /rzp_(live|test)_[A-Za-z0-9]{8,}/);
  assert.doesNotMatch(guide, /AIza[0-9A-Za-z_-]{20,}/);
  assert.doesNotMatch(guide, /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/);
});

test('Phase 7 Data Preservation: 56 pickle varieties, 56 master recipes, and zero Express server/webhooks remain intact', () => {
  assert.equal(ALL_56_PICKLES.length, 56);
  assert.equal(newRecipeService.getAllRecipes().length, 56);
  assert.equal(fs.existsSync(path.join(ROOT, 'server.ts')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'supabase/functions/razorpay-webhook')), false);
});
