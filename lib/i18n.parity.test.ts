import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import i18next from 'i18next';
import { LANGUAGES } from '../constants/i18n';
import {
  getLanguageReturnTarget,
  getRoleHomeRoute,
  getRoleSettingsRoute,
  isAllowedUnapprovedManufacturerPath,
} from './roleRouting';

const ROOT_DIR = path.resolve(__dirname, '..');
const LANG_CODES = ['en', 'hi', 'mr', 'gu', 'ta', 'te'] as const;
const NAMESPACES = ['common', 'customer', 'manufacturer', 'supplier'] as const;

type JsonMap = Record<string, unknown>;

function loadLocaleJson(lang: string, ns: string): JsonMap {
  const filePath = path.join(ROOT_DIR, 'locales', lang, `${ns}.json`);
  assert.ok(fs.existsSync(filePath), `Missing locale file: ${filePath}`);
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as JsonMap;
}

function flattenEntries(obj: JsonMap, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(out, flattenEntries(val as JsonMap, fullKey));
    } else {
      assert.equal(typeof val, 'string', `Expected string at ${fullKey}, got ${typeof val}`);
      out[fullKey] = val as string;
    }
  }
  return out;
}

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) ?? [];
  return Array.from(
    new Set(matches.map((m) => m.replace(/^\{\{\s*|\s*\}\}$/g, '')))
  ).sort();
}

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.expo' || entry.name === 'dist') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if ((entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) && !entry.name.endsWith('.test.ts')) {
      results.push(full);
    }
  }
  return results;
}

function resolveKey(bundle: JsonMap, dottedKey: string): string | undefined {
  const parts = dottedKey.split('.');
  let curr: unknown = bundle;
  for (const part of parts) {
    if (curr && typeof curr === 'object' && !Array.isArray(curr) && part in (curr as JsonMap)) {
      curr = (curr as JsonMap)[part];
    } else {
      return undefined;
    }
  }
  return typeof curr === 'string' ? curr : undefined;
}

test('all six languages are registered in LANGUAGES metadata in expected order', () => {
  assert.deepEqual(
    LANGUAGES.map((l) => l.code),
    ['en', 'hi', 'mr', 'gu', 'ta', 'te']
  );
  assert.deepEqual(
    LANGUAGES.map((l) => l.nativeName),
    ['English', 'हिन्दी', 'मराठी', 'ગુજરાતી', 'தமிழ்', 'తెలుగు']
  );
});

test('all 24 locale files have 100% key parity, placeholder parity, and non-empty values', () => {
  for (const ns of NAMESPACES) {
    const enFlat = flattenEntries(loadLocaleJson('en', ns));
    const enKeys = Object.keys(enFlat).sort();
    assert.ok(enKeys.length > 0, `locales/en/${ns}.json should not be empty`);

    for (const key of enKeys) {
      assert.ok(enFlat[key].trim().length > 0, `Empty translation at en/${ns}:${key}`);
    }

    for (const lang of LANG_CODES) {
      if (lang === 'en') continue;
      const langFlat = flattenEntries(loadLocaleJson(lang, ns));
      const langKeys = Object.keys(langFlat).sort();

      const missingInLang = enKeys.filter((k) => !(k in langFlat));
      const extraInLang = langKeys.filter((k) => !(k in enFlat));

      assert.deepEqual(
        missingInLang,
        [],
        `Missing keys in locales/${lang}/${ns}.json: ${missingInLang.join(', ')}`
      );
      assert.deepEqual(
        extraInLang,
        [],
        `Extra keys in locales/${lang}/${ns}.json: ${extraInLang.join(', ')}`
      );

      for (const key of enKeys) {
        const val = langFlat[key];
        assert.ok(val.trim().length > 0, `Empty value in locales/${lang}/${ns}.json at ${key}`);
        assert.deepEqual(
          extractPlaceholders(val),
          extractPlaceholders(enFlat[key]),
          `Placeholder mismatch in locales/${lang}/${ns}.json at ${key}`
        );
      }
    }
  }
});

test('every static t(...) and i18next.t(...) key across app/, components/, and store/ resolves cleanly', () => {
  const enBundle: JsonMap = {
    ...loadLocaleJson('en', 'common'),
    common: loadLocaleJson('en', 'common'),
    customer: loadLocaleJson('en', 'customer'),
    manufacturer: loadLocaleJson('en', 'manufacturer'),
    supplier: loadLocaleJson('en', 'supplier'),
  };

  const files = [
    ...walkSourceFiles(path.join(ROOT_DIR, 'app')),
    ...walkSourceFiles(path.join(ROOT_DIR, 'components')),
    ...walkSourceFiles(path.join(ROOT_DIR, 'store')),
  ];

  const missing: string[] = [];
  const shadowedCallbacks: string[] = [];
  const staticCallRe = /(?:\bi18next\.t|\bt)\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT_DIR, file);

    if (content.includes('useTranslation') && /onChangeText=\{\s*\(\s*t\s*\)/.test(content)) {
      shadowedCallbacks.push(rel);
    }

    let match: RegExpExecArray | null;
    staticCallRe.lastIndex = 0;
    while ((match = staticCallRe.exec(content)) !== null) {
      const key = match[1];
      if (!key.includes('.')) continue;
      if (resolveKey(enBundle, key) === undefined) {
        missing.push(`${rel} -> ${key}`);
      }
    }
  }

  assert.deepEqual(shadowedCallbacks, [], `Found shadowed t callback parameter in: ${shadowedCallbacks.join(', ')}`);
  assert.deepEqual(missing, [], `Unresolved translation keys:\n${missing.join('\n')}`);
});

test('i18next switches cleanly across all 6 languages and preserves interpolation', async () => {
  const resources: Record<string, { translation: JsonMap }> = {};
  for (const lang of LANG_CODES) {
    resources[lang] = {
      translation: {
        ...loadLocaleJson(lang, 'common'),
        common: loadLocaleJson(lang, 'common'),
        customer: loadLocaleJson(lang, 'customer'),
        manufacturer: loadLocaleJson(lang, 'manufacturer'),
        supplier: loadLocaleJson(lang, 'supplier'),
      },
    };
  }

  const instance = i18next.createInstance();
  await instance.init({
    resources,
    lng: 'en',
    fallbackLng: 'en',
    supportedLngs: [...LANG_CODES],
    interpolation: { escapeValue: false },
  });

  assert.equal(instance.language, 'en');
  assert.equal(instance.t('customer.navigation.home'), 'Home');
  assert.equal(instance.t('nav.notifications'), 'Notifications');

  const expectedHomeByLang: Record<(typeof LANG_CODES)[number], string> = {
    en: 'Home',
    hi: 'होम',
    mr: 'होम',
    gu: 'હોમ',
    ta: 'முகப்பு',
    te: 'హోమ్',
  };

  for (const lang of LANG_CODES) {
    await instance.changeLanguage(lang);
    assert.equal(instance.t('customer.navigation.home'), expectedHomeByLang[lang]);
    assert.ok(instance.t('nav.notifications').trim().length > 0);
    const promoToast = instance.t('toasts.promoApplied', { code: 'PICKLE10' });
    assert.ok(promoToast.includes('PICKLE10'), `Expected PICKLE10 in localized toast for ${lang}`);
  }
});

test('language return and unapproved manufacturer settings routing avoid Sign In and redirect loops', () => {
  assert.equal(getRoleHomeRoute('manufacturer', 'Pending'), '/manufacturer/onboarding-status');
  assert.equal(getRoleHomeRoute('manufacturer', 'Approved'), '/manufacturer/(tabs)');
  assert.equal(getRoleSettingsRoute('customer'), '/customer/settings');
  assert.equal(getRoleSettingsRoute('manufacturer'), '/manufacturer/settings');
  assert.equal(getRoleSettingsRoute('supplier'), '/supplier/profile');

  assert.equal(isAllowedUnapprovedManufacturerPath('/manufacturer/settings'), true);
  assert.equal(isAllowedUnapprovedManufacturerPath('/manufacturer/profile'), true);
  assert.equal(isAllowedUnapprovedManufacturerPath('/manufacturer/onboarding-status'), true);
  assert.equal(isAllowedUnapprovedManufacturerPath('/manufacturer/production'), false);

  const fromSettings = getLanguageReturnTarget('settings', true, true, 'manufacturer');
  assert.equal(fromSettings.isSettingsReturn, true);
  assert.equal(fromSettings.fallbackRoute, '/manufacturer/settings');

  const onboardingFresh = getLanguageReturnTarget(undefined, false, false, 'customer');
  assert.equal(onboardingFresh.isSettingsReturn, false);
  assert.equal(onboardingFresh.fallbackRoute, '/customer/settings');
});
