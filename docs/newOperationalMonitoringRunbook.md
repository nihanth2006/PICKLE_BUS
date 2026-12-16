# PicklePro (MA INTI PACHALLU) — Post-Launch Operational Monitoring, Maintenance & Incident Runbook

This runbook governs ongoing monitoring, security oversight, Razorpay payment reconciliation, backup/recovery testing, performance maintenance, dependency hygiene, and incident management for PicklePro running exclusively on **React Native + Expo + Supabase** (zero Express Node.js backend).

---

## 1. Architecture Documentation

- **Frontend**: React Native `0.88.1` + Expo SDK `58` + TypeScript (`5.7.0`) via Expo Router (`app/`), Zustand (`store/useAppStore.ts`), and 6-language `i18next` (`en`, `te`, `hi`, `ta`, `mr`, `gu`).
- **Backend Platform**: Supabase Cloud (`wdkfukbblmdvkljkbiad` — `https://wdkfukbblmdvkljkbiad.supabase.co`):
  - **PostgreSQL**: Transactional database with additive migrations, triggers, constraints, composite indexes, and Row Level Security.
  - **Auth**: Supabase Auth JWT sessions with auto-refresh (`lib/supabase.ts`).
  - **Edge Functions**: 20 Deno/TypeScript functions (9 webhookless Razorpay functions + 11 domain functions).
  - **Storage**: 7 private/scoped buckets accessed via short-lived signed URLs.
  - **Realtime**: Participant-scoped WebSocket channels.
- **Client Monitoring Module**: `services/newOperationalMonitor.ts` captures structured role/feature/severity events in memory while automatically redacting emails, phones, JWTs, API keys, bank details, and Aadhaar numbers.

---

## 2. Database Schema Documentation

Key operational table domains preserved without destructive cleanup:

- **Catalog & Recipes**: `customer_products` (all 56 pickle varieties), master recipes and immutable recipe versions (all 56 recipes).
- **Customer Commerce**: `customer_profiles`, `customer_orders`, `order_items`, `new_order_invoices`, `customer_returns`, `new_customer_stock_notifications`.
- **Supplier & Procurement**: `supplier_profiles`, `supplier_godowns`, `fpo_product_listings`, `manufacturer_open_requests`, `manufacturer_open_request_responses`, `purchase_orders`, `deliveries`.
- **Manufacturer Approved Modules**: `batches` / `new_production_batches`, `new_preservation_records`, `new_raw_material_ledger`, `new_material_receipts`, `taste_classification`, `taste_investigation`, `wholesale_shops`, `wholesale_offers`, `wholesale_orders`.
- **B2B Communications & Payments**: `new_business_conversations`, `new_business_messages`, `new_business_chat_quotations`, `new_supplier_payment_requests`, `new_supplier_payment_history`.
- **Governance & Audit**: `platform_user_roles`, `admin_users`, `manufacturer_profiles`, `audit_logs`, `manufacturer_audit_logs`.

Run `supabase/new_phase8_operational_monitoring.sql` (strictly read-only) in Supabase SQL Editor for live PostgreSQL health, bloat, index usage, RLS, RPC grant, and payment reconciliation metrics.

---

## 3. Role and Permission Documentation

Monitor all five platform roles independently:

| Role | Critical Workflows Monitored | Security & Access Boundary |
|---|---|---|
| **Customer** | 56-item catalog availability, cart/checkout, order creation, Razorpay payment status, returns/complaints, notifications | Owner-only read on orders/returns; direct client financial writes revoked |
| **Supplier / FPO** | Godown/produce listings, stock bounds, Open Requests, Manufacturer chat, B2B payment requests | Owner-only godown/listing mutations; `supplier_profiles` PII locked to owner/admin |
| **Manufacturer** *(Approved modules only)* | Notebook Digitization, Demand Forecasting & MRP, Taste Complaints, Cost Simulator, Recipe Management & Versioning, Ingredient Management, Batch Recipe Verification, Preservation & Maturation, FIFO release, approved Open Request & B2B flows | Pre-approval & suspension gate enforced server-side (`requireApprovedManufacturerOrAdmin`); approved recipe versions immutable to non-Super-Admins |
| **Super Admin** | Verification queues, manufacturer/supplier approvals, role management, audit logs | `requireSuperAdmin` + `is_super_admin()`; self-revocation blocked |
| **Verification Administrator** | Document review, approval/rejection queues, audit history | Invitation-only; cannot elevate to Super Admin or modify payment records |

---

## 4. Edge Function Inventory

Monitor invocation counts, error rates, p95 latency, timeouts, and `401`/`403`/`5xx` spikes in **Supabase Dashboard → Edge Functions → Logs** across all 20 functions:

- **9 Existing Razorpay Functions (Webhookless)**: `create-payment-order`, `verify-payment`, `check-payment-status`, `get-b2b-payment-data`, `create-b2b-payment-request`, `get-b2b-checkout-config`, `verify-b2b-payment`, `cancel-b2b-payment-request`, `mark-b2b-payment-failed`.
- **11 Migrated Domain Functions**: `new-customer-orders`, `new-customer-returns`, `new-stock-availability`, `new-supplier-hub`, `new-procurement`, `new-manufacturer-analytics`, `new-notebook-tools`, `new-preservation`, `new-admin-verification`, `new-business-chat`, `new-deliveries`.

### Automated Health Probe
- Script: `bash scripts/new-health-check.sh`
- Scheduled CI Monitor: `.github/workflows/new-health-monitor.yml` (runs every 6 hours UTC + manual `workflow_dispatch`; fails workflow with actionable alert if Auth, PostgREST, or any of the 20 Edge Functions fails health/auth checks).

---

## 5. Deployment Instructions

- **Edge Functions**: `bash scripts/deploy-supabase-edge-functions.sh` or `.github/workflows/deploy-supabase-edge-functions.yml`.
- **Database Migrations**: Apply additive SQL scripts from `docs/newProductionReleaseGuide.md` §6 in order; validate using `new_phase4a_validation.sql` and `new_phase4b_security_tests.sql`.
- **Mobile Releases**: Use EAS profiles (`eas.json`) — `preview` (`apk`) for QA and `production` (`app-bundle` / `.ipa`) only when explicitly authorized.

---

## 6. Backup and Recovery Instructions

- **Supabase Backups**: Verify daily automated backups (and Point-in-Time Recovery where enabled on the active Supabase plan) in **Supabase Dashboard → Database → Backups**.
- **Pre-Change Snapshot**:
  ```bash
  pg_dump --format=custom --no-owner --no-acl "$SUPABASE_DB_URL" > picklepro_backup_$(date +%Y%m%d_%H%M).dump
  ```
- **Storage Recovery Strategy**: Maintain periodic offline mirrors of critical verification documents (`manufacturer-docs`, `fpo-marketplace-media`, `business-chat-attachments`) using service-scoped export jobs into encrypted archival storage.
- **Quarterly Recovery Drill**: Restore latest logical snapshot into an isolated staging Supabase project (never production) and verify row counts for all 56 products, 56 recipes, orders, payments, and audit logs.
- **Strict Non-Destructive Rule**: Never run destructive table cleanups, `TRUNCATE`, or `DROP TABLE` as part of routine maintenance.

---

## 7. Incident Response Instructions

### Severity Classification
| Severity | Definition | Target Initial Response |
|---|---|---|
| **Critical** | Application-wide outage, serious security/RLS breach, or payment integrity failure (e.g., paid order unrecorded or duplicate charge risk) | Immediate (< 15 min) |
| **High** | Major role workflow unavailable (e.g., Customer checkout, Supplier dispatch, Manufacturer preservation, Admin approvals) | < 1 hour |
| **Medium** | Important feature malfunction with workaround (e.g., slow screen, intermittent Realtime disconnect, single upload error) | < 4 hours |
| **Low** | Minor UI, copy, or usability defect | Next scheduled release |

### 10-Step Incident Management Procedure
1. **Record the incident**: Log timestamp, reporter, correlation/event ID, and symptoms (without copying PII/secrets).
2. **Identify the affected role**: Customer, Supplier, Manufacturer, Super Admin, Verification Administrator, or Shop Owner.
3. **Identify the affected feature**: Exact screen route, Edge Function, RPC, or Storage bucket.
4. **Determine severity**: Assign `Critical`, `High`, `Medium`, or `Low` using the matrix above.
5. **Investigate logs**: Inspect Supabase Edge Function logs, Postgres logs, Auth logs, Storage logs, and `supabase/new_phase8_operational_monitoring.sql`.
6. **Identify the root cause**: Isolate code defect, missing migration/deployment, external Razorpay outage, or RLS/config drift.
7. **Fix the problem**: Apply the minimal safe fix without weakening RLS, auth, or payment verification.
8. **Run regression tests**: Execute `bun run lint`, `bun test`, `bun run build`, and `bash scripts/new-health-check.sh`.
9. **Verify the fix**: Confirm affected workflow recovers cleanly across affected roles without side effects.
10. **Record the resolution**: Update incident ledger with root cause, fix commit/deployment reference, and preventive action.

---

## 8. Payment Troubleshooting (Razorpay — Zero Webhooks)

- **Integrity Rules**:
  - Only server-side verified payments (`verify-payment` / `verify-b2b-payment` matching HMAC-SHA256 + Razorpay Payments API `captured` status + exact INR paise amount) may mark orders `PAID`.
  - **Never auto-retry payment creation or capture** (`isSafeToAutoRetry` in `services/newOperationalMonitor.ts` permanently returns `false` for all payment endpoints) to prevent duplicate charges.
  - **Do not add Razorpay webhooks** without explicit authorization.
- **Diagnostic Checklist**:
  1. Run Queries #7 and #8 in `supabase/new_phase8_operational_monitoring.sql` to detect `PAID` orders missing `razorpay_payment_id`, stale `PENDING` orders (>2 hours), or duplicate `razorpay_payment_id` rows.
  2. Use `check-payment-status` / `get-b2b-payment-data` with an authorized session to reconcile interrupted client callbacks against Razorpay's authoritative order status.
  3. Inspect Edge Function logs for `SIGNATURE_MISMATCH` or `AMOUNT_MISMATCH` (treat repeated mismatches as a **Critical** security anomaly).

---

## 9. Security Procedures

- **Continuous Monitoring**:
  - Review Supabase Auth logs weekly for repeated failed logins and anomalous spikes.
  - Run Queries #4, #5, #6, and #10 in `supabase/new_phase8_operational_monitoring.sql` weekly to verify RLS remains enabled on all public tables, zero overpermissive `USING (true)` write policies exist, `confirm_razorpay_order_payment` remains locked away from `anon`/`authenticated`, and private Storage buckets remain private.
  - Audit `audit_logs` and `manufacturer_audit_logs` for unexpected administrator actions or role assignments.
- **Incident Rule**: Never disable RLS, relax `verify_jwt`, or expose `SUPABASE_SERVICE_ROLE_KEY` / `RAZORPAY_KEY_SECRET` to troubleshoot an issue.

---

## 10. Release and Rollback History

| Milestone | Scope | Key Operational Outcome | Rollback Path |
|---|---|---|---|
| **Phase 3** | Role-wise backend migration | 11 Domain Edge Functions + `_shared/newSupabaseAuth.ts` + additive RLS SQL | Redeploy prior Edge Function version |
| **Phase 4A / 4B** | Database integrity & security hardening | Constraints, indexes, hardened RLS, locked RPC grants, Storage & Realtime security | Additive migrations; restore from pre-release snapshot if needed |
| **Phase 5** | Full system testing & defect fixes | 6 defects fixed, 0 TS errors, 0 browser console warnings, 100% 6-language i18n parity | Standard Git commit revert |
| **Phase 6** | Express decommissioning | `server.ts` & Express packages completely removed; 100% Supabase-only repo | Documented in Phase 6 report §17 |
| **Phase 7** | Production readiness & release prep | Formula-safe Excel export, `ALLOWED_ORIGINS` CORS support, mobile release configs, 14-section release guide | Standard Git commit revert |
| **Phase 8** | Monitoring, maintenance & incident readiness | PII-safe monitor, read-only SQL monitoring pack, automated health check script & CI cron, operational runbook | Non-destructive additive tooling only |

### Performance & Dependency Maintenance Cadence
- **Weekly**: Inspect `supabase/new_phase8_operational_monitoring.sql` (index scan %, table bloat, payment anomalies) and GitHub Actions health-check history.
- **Monthly**: Run `bun audit`, inspect `dist/` bundle size (baseline: Web JS `8.2 MB`, static `public/assets` `83 MB`), and review Expo/React Native/Supabase client compatibility notes before planning minor patch updates. Never upgrade major SDK versions without full staging regression testing.
