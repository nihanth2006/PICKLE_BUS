# PicklePro (MA INTI PACHALLU) — Production Release & Operations Guide

This guide documents the complete production architecture, environment configuration, Supabase deployment workflow, mobile build procedures (Android & iOS), security controls, backup/recovery, and go-live runbook for PicklePro running exclusively on **React Native + Expo + Supabase** (with Express Node.js completely decommissioned).

> **Security Notice**: Never commit real API keys, service-role keys, database passwords, or Razorpay secret keys to GitHub or any client bundle. All secret placeholders in this document are intentionally empty.

---

## 1. Final System Architecture

PicklePro operates on a serverless, Supabase-only architecture:

- **Client**: React Native `0.88.1` + Expo SDK `58` + Expo Router (`iOS`, `Android`, `Web`).
- **State & i18n**: Zustand (`store/useAppStore.ts`) + `i18next` across 6 regional Indian languages (`en`, `te`, `hi`, `ta`, `mr`, `gu`) with 100% key parity across 24 locale files.
- **Database**: Supabase PostgreSQL (`wdkfukbblmdvkljkbiad`) with additive constraints, composite indexes, triggers, and strict Row Level Security (RLS).
- **Authentication & RBAC**: Supabase Auth JWT sessions paired with server-side role tables (`platform_user_roles`, `admin_users`, `manufacturer_profiles`, `supplier_profiles`, `customer_profiles`).
- **Server-Side Business Logic**: 20 Deno/TypeScript Supabase Edge Functions (`9` existing webhookless Razorpay functions + `11` domain Edge Functions) sharing `_shared/newSupabaseAuth.ts`, `_shared/razorpay.ts`, `_shared/customerOrders.ts`, and `_shared/b2bPayments.ts`.
- **Storage**: 7 hardened private/scoped Supabase Storage buckets accessed via short-lived signed URLs and magic-byte upload validation.
- **Realtime**: Participant-scoped Supabase Realtime channels for B2B Business Chat, notifications, and order updates.
- **Payments**: Razorpay server-side order creation and HMAC-SHA256 payment verification via Supabase Edge Functions (zero webhooks, zero client secrets).

---

## 2. Frontend Setup

### Prerequisites
- Node.js 20+ (or toolchain versions pinned in `.mise.toml`)
- `bun` or `pnpm` / `npm`
- Expo CLI (`npx expo`) and EAS CLI (`npm i -g eas-cli`)

### Local Setup Commands
```bash
# 1. Install dependencies
bun install

# 2. Configure local environment variables (never commit .env)
cp .env.example .env
# Populate EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env

# 3. Verify TypeScript, unit/regression tests, and web production build
bun run lint
bun test
bun run build

# 4. Run Expo development servers
bun run dev       # Web on http://localhost:3000
bun run android   # Android emulator / Expo Go
bun run ios       # iOS simulator / Expo Go
```

---

## 3. Supabase Setup

- **Project Reference**: `wdkfukbblmdvkljkbiad`
- **Project URL**: `https://wdkfukbblmdvkljkbiad.supabase.co`
- **Authentication Redirect URLs** (configure in Supabase Dashboard → Authentication → URL Configuration):
  - Native deep link: `picklepro://**`
  - Password reset callback: `picklepro://reset-password`
  - Production Web URL: `https://<your-production-domain>/**`
- **Email / Password Auth**: Enabled with secure password reset redirect allowlist and auto-refreshing sessions (`lib/supabase.ts`).
- **Storage Buckets**: Verify all 7 buckets exist with private flags, MIME allowlists, and file-size caps enforced by `supabase/new_phase4b_storage_security.sql`.

---

## 4. Environment Variables

### Client Environment Variables (Public / Safe for Frontend Bundle)
Configured in `.env` (local) and EAS Secrets / hosting environment (production):

| Variable | Required | Scope | Description |
|---|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Yes | Public Client | Supabase project URL (`https://wdkfukbblmdvkljkbiad.supabase.co`) |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Yes | Public Client | Supabase publishable/anonymous key (RLS-restricted) |

### Supabase Edge Function Secrets (Server-Side ONLY — NEVER expose in Expo/client)
Configured via Supabase Dashboard → Edge Functions → Secrets or Supabase CLI:

| Secret | Required | Description |
|---|---|---|
| `SUPABASE_URL` | Auto-injected | Injected automatically by Supabase Edge Runtime |
| `SUPABASE_SERVICE_ROLE_KEY` | Auto-injected | Injected automatically by Supabase Edge Runtime |
| `RAZORPAY_KEY_ID` | Yes | Razorpay Test (`rzp_test_*`) or authorized Production (`rzp_live_*`) Key ID |
| `RAZORPAY_KEY_SECRET` | Yes | Razorpay server-side Key Secret for API calls & HMAC verification |
| `GEMINI_API_KEY` | Yes (Notebook OCR) | Server-side API key used exclusively inside `new-notebook-tools` |
| `ALLOWED_ORIGINS` | Recommended (Prod) | Comma-separated production web origins (e.g., `https://app.picklepro.in`) enforced by `_shared/newSupabaseAuth.ts` |

```bash
# Example CLI secret setup (run locally with real values — do NOT commit)
supabase secrets set --project-ref wdkfukbblmdvkljkbiad \
  RAZORPAY_KEY_ID="<key_id>" \
  RAZORPAY_KEY_SECRET="<key_secret>" \
  GEMINI_API_KEY="<gemini_key>" \
  ALLOWED_ORIGINS="https://<production-web-domain>"
```

---

## 5. Edge Function Deployment

All 20 Edge Functions are configured in `supabase/config.toml` (`verify_jwt = true` on 19 authenticated functions; `verify_jwt = false` only on `new-stock-availability` for guest catalog stock checks while authenticating mutations internally).

### Automated Deployment Options
1. **Local CLI Script**:
   ```bash
   export SUPABASE_ACCESS_TOKEN="<your_personal_access_token>"
   bash scripts/deploy-supabase-edge-functions.sh
   ```
2. **GitHub Actions Workflow** (`.github/workflows/deploy-supabase-edge-functions.yml`):
   - Add `SUPABASE_ACCESS_TOKEN` in GitHub → Repository Settings → Secrets and variables → Actions.
   - Trigger via **Actions → Deploy Supabase Edge Functions (PicklePro) → Run workflow** or push to `main`.

### Post-Deploy Smoke Verification
Confirm all 20 endpoints return `HTTP 200` on `OPTIONS` and `HTTP 401` on unauthenticated `POST` (except guest stock read on `new-stock-availability`):
- **9 Razorpay Functions**: `create-payment-order`, `verify-payment`, `check-payment-status`, `get-b2b-payment-data`, `create-b2b-payment-request`, `get-b2b-checkout-config`, `verify-b2b-payment`, `cancel-b2b-payment-request`, `mark-b2b-payment-failed`.
- **11 Domain Functions**: `new-admin-verification`, `new-stock-availability`, `new-notebook-tools`, `new-customer-returns`, `new-customer-orders`, `new-deliveries`, `new-preservation`, `new-manufacturer-analytics`, `new-business-chat`, `new-supplier-hub`, `new-procurement`.

---

## 6. Database Migration History

All Phase 3, 4A, and 4B migrations are strictly **additive and non-destructive** (zero `DROP TABLE`, zero `TRUNCATE`, zero row deletions). Execute in exact order via Supabase SQL Editor or `psql` against `wdkfukbblmdvkljkbiad`:

1. `supabase/new_stage3_1_customer_rls.sql` — Customer orders, returns, and stock alert RLS.
2. `supabase/new_phase3_complete_rls_migration.sql` — Supplier, Manufacturer, B2B Chat, and Admin RLS + supplier anti-self-approval trigger.
3. `supabase/new_supabase_only_backend_migration.sql` — Schema alignment, atomic helper functions, and Realtime publication entries.
4. `supabase/new_phase4a_schema_integrity.sql` — Column/table reconciliation (`new_order_invoices`, `user_id`/`customer_id` alignment).
5. `supabase/new_phase4a_database_constraints.sql` — Positive quantity/amount check constraints and status domain guards.
6. `supabase/new_phase4a_database_indexes.sql` — Composite B-tree indexes for orders, chat pagination, open requests, and roles.
7. `supabase/new_phase4a_validation.sql` — **Read-only validation** (verify 0 integrity failures).
8. `supabase/new_phase4b_rls_hardening.sql` — Drops legacy `USING (true)` policies, closes `anon` leaks, locks client writes on financial tables.
9. `supabase/new_phase4b_function_security.sql` — Locks `confirm_razorpay_order_payment` and stock/DDL RPCs to `service_role`, secures `SECURITY DEFINER` search paths, protects approved recipes.
10. `supabase/new_phase4b_storage_security.sql` — Enforces private flags, MIME allowlists, and file-size caps across all 7 Storage buckets.
11. `supabase/new_phase4b_realtime_security.sql` — Scopes Realtime channels to authenticated participants.
12. `supabase/new_phase4b_security_tests.sql` — **Read-only security audit** (verify 0 critical/high failures).

---

## 7. Authentication and Roles

PicklePro supports five platform roles defined in `services/authRoleRouting.ts`:

| Order | Role ID | Public Signup | Gate / Governance |
|---|---|---|---|
| 1 | `customer` | Allowed | Immediate access to Customer Pantry |
| 2 | `supplier` | Allowed | Aadhaar/bank verification & supplier profile checks |
| 3 | `manufacturer` | Allowed | Pre-approval gate (`/manufacturer/onboarding-status`) until approved by Admin |
| 4 | `shop_owner` | Allowed | Retail partner portal (offers, requests, bills) |
| 5 | `verification_admin` / Super Admin | **Blocked** | Invitation-only; managed strictly by Super Admin via `new-admin-verification` |

---

## 8. RLS and Permissions

- **Financial Tables** (`customer_orders`, `order_items`, `new_order_invoices`, `new_supplier_payment_requests`, `new_supplier_payment_history`): Direct client `INSERT`/`UPDATE`/`DELETE` revoked from `authenticated` and `anon`; all writes execute via authenticated Edge Functions using `service_role` + server-side validation.
- **RPC Hardening**: `confirm_razorpay_order_payment` and internal FIFO/DDL helpers revoke `EXECUTE` from `PUBLIC`, `anon`, and `authenticated`.
- **PII & B2B Isolation**: `supplier_profiles` bank/Aadhaar fields are readable only by the owner or administrators; `new_business_conversations` and `new_business_messages` are strictly participant-scoped.
- **Approved Recipe Immutability**: Database trigger blocks non-Super-Admin mutation or deletion of Approved/Active recipe versions.

---

## 9. Razorpay Integration

- **Architecture**: 9 webhookless Supabase Edge Functions (`_shared/razorpay.ts`, `_shared/customerOrders.ts`, `_shared/b2bPayments.ts`).
- **Verification Flow**:
  1. Edge Function computes authoritative INR totals server-side and creates a Razorpay Order in paise (`amount * 100`).
  2. Client opens Razorpay Checkout (Web script or `react-native-razorpay` native SDK with UPI schemes `tez`, `phonepe`, `paytmmp`).
  3. Edge Function (`verify-payment` / `verify-b2b-payment`) verifies constant-time HMAC-SHA256 signature **and** fetches the authoritative payment object from Razorpay Payments API to confirm order ID, currency (`INR`), exact paise amount, and `captured` status before updating order status to `PAID`.
- **Test vs. Production Cutover**:
  - Keep `RAZORPAY_KEY_ID` on `rzp_test_*` during staging/UAT.
  - Switch to `rzp_live_*` and live `RAZORPAY_KEY_SECRET` in Supabase Edge Secrets **only after explicit stakeholder authorization** and successful Test Mode E2E verification.

---

## 10. Android Build Instructions

- **Application ID**: `com.picklepro.intelligence` (`app.json` → `expo.android.package`)
- **Version Code**: `1` (auto-incremented by EAS `production` profile)
- **Deep Link Scheme**: `picklepro://` (configured in `android.intentFilters`)
- **Pre-Submission Asset Note**: Provide a dedicated `1024x1024` square PNG app icon and adaptive icon foreground asset (`expo.icon` and `expo.android.adaptiveIcon.foregroundImage`) before Play Store submission (current `assets/new_ma_inti_pachallu_logo.png` is `2172x724` landscape for splash screen use).

```bash
# Configure EAS environment variables (once per project)
eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://wdkfukbblmdvkljkbiad.supabase.co" --environment production --visibility plaintext
eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "<anon_key>" --environment production --visibility plaintext

# Internal QA APK build
eas build --platform android --profile preview

# Play Store production Android App Bundle (.aab) — uses EAS-managed upload keystore
eas build --platform android --profile production

# Submit to Google Play (ONLY when explicitly authorized)
# eas submit --platform android --profile production
```

---

## 11. iOS Build Instructions

- **Bundle Identifier**: `com.picklepro.intelligence` (`app.json` → `expo.ios.bundleIdentifier`)
- **Build Number**: `1` (auto-incremented by EAS `production` profile)
- **Privacy Usage Descriptions**: `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, and `NSPhotoLibraryAddUsageDescription` configured in `app.json`.
- **UPI App Schemes**: `LSApplicationQueriesSchemes` includes `tez`, `phonepe`, `paytmmp`.
- **Requirements**: Active Apple Developer Program membership, App Store Connect app record, and Distribution Certificate + Provisioning Profile (managed automatically via `eas credentials`).

```bash
# Internal TestFlight / Ad-Hoc preview build
eas build --platform ios --profile preview

# App Store production .ipa build
eas build --platform ios --profile production

# Submit to App Store Connect (ONLY when explicitly authorized)
# eas submit --platform ios --profile production
```

---

## 12. Backup and Recovery

- **Supabase Automated Backups**: Enable Daily Automated Backups and Point-in-Time Recovery (PITR) in Supabase Dashboard → Database → Backups before production launch.
- **Pre-Release Logical Snapshot**:
  ```bash
  pg_dump --format=custom --no-owner --no-acl "$SUPABASE_DB_URL" > picklepro_pre_release_$(date +%Y%m%d).dump
  ```
- **Schema Rollback Safety**: Because all Phase 3–4B SQL scripts are additive, restoring a snapshot or rolling back an individual Edge Function deployment (`supabase functions deploy <fn>`) never risks losing existing customer, supplier, manufacturer, product, recipe, or payment records.

---

## 13. Troubleshooting

| Symptom | Likely Cause | Resolution |
|---|---|---|
| Domain Edge Function returns `HTTP 404` | Phase 3 functions not yet deployed to `wdkfukbblmdvkljkbiad` | Run `scripts/deploy-supabase-edge-functions.sh` or GitHub Actions workflow |
| Edge Function returns `HTTP 401` | Expired/missing Supabase Auth JWT | Sign out and sign back in; verify `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_ANON_KEY` match `wdkfukbblmdvkljkbiad` |
| Manufacturer sees `HTTP 403` | Manufacturer profile status is `Pending`, `Rejected`, or `Suspended` | Review & approve via Super Admin / Verification Admin portal |
| Browser CORS error in production | Production web origin missing from `ALLOWED_ORIGINS` secret | Add exact origin (`https://your-domain.com`) to `ALLOWED_ORIGINS` in Supabase Edge Secrets |
| Razorpay checkout fails to initialize | Missing `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` in Supabase Secrets | Set both secrets in Supabase Dashboard and re-verify `create-payment-order` |

---

## 14. Production Deployment Procedure

Execute in exact order before opening production traffic:

1. **Take Pre-Release Backup**: Confirm Supabase PITR / daily backup is active and capture a manual database dump.
2. **Apply Database Migrations**: Run SQL scripts #1–#12 from Section 6 in order; confirm `new_phase4a_validation.sql` and `new_phase4b_security_tests.sql` report **0 failures**.
3. **Configure Edge Secrets**: Verify `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `GEMINI_API_KEY`, and `ALLOWED_ORIGINS` in Supabase Secrets.
4. **Deploy All 20 Edge Functions**: Execute `scripts/deploy-supabase-edge-functions.sh` (or GitHub Actions) and confirm `20/20` return `HTTP 200` on `OPTIONS` and `HTTP 401` on unauthenticated `POST`.
5. **Run Staging / Test Mode E2E Verification**: Verify all 5 roles, Razorpay Test Mode customer & B2B payments, private Storage signed URLs, Realtime chat, and native iOS/Android preview builds.
6. **Build Mobile Production Binaries**: Run `eas build --platform android --profile production` and `eas build --platform ios --profile production` (after adding the `1024x1024` square store icon).
7. **Authorized Go-Live Cutover**: Switch Razorpay secrets to live credentials **only upon explicit authorization**, publish Web & Store releases, and monitor Supabase Edge Function logs & Auth/DB health metrics.
