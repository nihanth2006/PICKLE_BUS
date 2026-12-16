#!/usr/bin/env bash
set -euo pipefail

# ============================================================================
# PicklePro (MA INTI PACHALLU) — Automated Production Health Check Probe
#
# Checks:
#   1. Supabase Auth health endpoint (/auth/v1/health)
#   2. PostgREST gateway reachability (/rest/v1/)
#   3. All 9 existing Razorpay Edge Functions (OPTIONS 200 + unauth POST 401)
#   4. All 12 migrated Domain Edge Functions (OPTIONS 200 + unauth POST guard)
#
# Never prints or requires secret keys (uses optional EXPO_PUBLIC_SUPABASE_ANON_KEY
# only if supplied for /auth/v1/health; never logs key values).
# ============================================================================

PROJECT_REF="${SUPABASE_PROJECT_REF:-wdkfukbblmdvkljkbiad}"
SUPABASE_URL="${EXPO_PUBLIC_SUPABASE_URL:-https://${PROJECT_REF}.supabase.co}"
SUPABASE_URL="${SUPABASE_URL%/}"
TIMEOUT_SEC="${HEALTH_CHECK_TIMEOUT:-10}"

RAZORPAY_FUNCTIONS=(
  create-payment-order
  verify-payment
  check-payment-status
  get-b2b-payment-data
  create-b2b-payment-request
  get-b2b-checkout-config
  verify-b2b-payment
  cancel-b2b-payment-request
  mark-b2b-payment-failed
)

DOMAIN_FUNCTIONS=(
  new-customer-orders
  new-customer-returns
  new-stock-availability
  new-supplier-hub
  new-procurement
  new-manufacturer-analytics
  new-notebook-tools
  new-preservation
  new-admin-verification
  new-business-chat
  new-deliveries
  new-bi-analytics
)

FAILURES=0
RAZORPAY_PASS=0
DOMAIN_PASS=0

echo "================================================================"
echo "PicklePro Automated Health Check — $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "Target: ${SUPABASE_URL}"
echo "================================================================"

# 1. Supabase Auth Health
if [ -n "${EXPO_PUBLIC_SUPABASE_ANON_KEY:-}" ]; then
  auth_code=$(curl -s -o /dev/null -w "%{http_code}" \
    -H "apikey: ${EXPO_PUBLIC_SUPABASE_ANON_KEY}" \
    "${SUPABASE_URL}/auth/v1/health" --max-time "${TIMEOUT_SEC}" || echo "000")
else
  auth_code=$(curl -s -o /dev/null -w "%{http_code}" \
    "${SUPABASE_URL}/auth/v1/health" --max-time "${TIMEOUT_SEC}" || echo "000")
fi

if [ "${auth_code}" = "200" ] || [ "${auth_code}" = "401" ]; then
  echo "[PASS] Supabase Auth gateway reachable (HTTP ${auth_code})"
else
  echo "[FAIL] Supabase Auth gateway unhealthy (HTTP ${auth_code})"
  FAILURES=$((FAILURES + 1))
fi

# 2. PostgREST Gateway Reachability (unauthenticated without apikey must return 401)
rest_code=$(curl -s -o /dev/null -w "%{http_code}" \
  "${SUPABASE_URL}/rest/v1/" --max-time "${TIMEOUT_SEC}" || echo "000")
if [ "${rest_code}" = "401" ] || [ "${rest_code}" = "200" ]; then
  echo "[PASS] PostgREST gateway reachable (HTTP ${rest_code})"
else
  echo "[FAIL] PostgREST gateway unreachable (HTTP ${rest_code})"
  FAILURES=$((FAILURES + 1))
fi

# 3. Probe all 9 Razorpay Edge Functions
echo ""
echo "--- Checking 9 Razorpay Payment Edge Functions ---"
for fn in "${RAZORPAY_FUNCTIONS[@]}"; do
  opt_code=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS \
    "${SUPABASE_URL}/functions/v1/${fn}" --max-time "${TIMEOUT_SEC}" || echo "000")
  post_code=$(curl -s -o /dev/null -w "%{http_code}" -X POST \
    -H "Content-Type: application/json" -d '{}' \
    "${SUPABASE_URL}/functions/v1/${fn}" --max-time "${TIMEOUT_SEC}" || echo "000")

  if [ "${opt_code}" = "200" ] && [ "${post_code}" = "401" ]; then
    echo "[PASS] ${fn}: OPTIONS=${opt_code} UNAUTH_POST=${post_code}"
    RAZORPAY_PASS=$((RAZORPAY_PASS + 1))
  else
    echo "[FAIL] ${fn}: OPTIONS=${opt_code} UNAUTH_POST=${post_code} (expected 200 / 401)"
    FAILURES=$((FAILURES + 1))
  fi
done

# 4. Probe all 12 Domain Edge Functions
echo ""
echo "--- Checking 12 Domain Edge Functions ---"
for fn in "${DOMAIN_FUNCTIONS[@]}"; do
  opt_code=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS \
    "${SUPABASE_URL}/functions/v1/${fn}" --max-time "${TIMEOUT_SEC}" || echo "000")
  post_code=$(curl -s -o /dev/null -w "%{http_code}" -X POST \
    -H "Content-Type: application/json" -d '{}' \
    "${SUPABASE_URL}/functions/v1/${fn}" --max-time "${TIMEOUT_SEC}" || echo "000")

  if [ "${fn}" = "new-stock-availability" ]; then
    # Guest-readable catalog availability endpoint (verify_jwt = false)
    if [ "${opt_code}" = "200" ] && [ "${post_code}" != "404" ] && [ "${post_code}" != "000" ] && [ "${post_code}" -lt 500 ]; then
      echo "[PASS] ${fn}: OPTIONS=${opt_code} POST=${post_code}"
      DOMAIN_PASS=$((DOMAIN_PASS + 1))
    else
      echo "[FAIL] ${fn}: OPTIONS=${opt_code} POST=${post_code} (function unavailable or 5xx)"
      FAILURES=$((FAILURES + 1))
    fi
  else
    if [ "${opt_code}" = "200" ] && [ "${post_code}" = "401" ]; then
      echo "[PASS] ${fn}: OPTIONS=${opt_code} UNAUTH_POST=${post_code}"
      DOMAIN_PASS=$((DOMAIN_PASS + 1))
    else
      echo "[FAIL] ${fn}: OPTIONS=${opt_code} UNAUTH_POST=${post_code} (expected 200 / 401)"
      FAILURES=$((FAILURES + 1))
    fi
  fi
done

echo ""
echo "================================================================"
echo "Summary: Razorpay ${RAZORPAY_PASS}/9 | Domain ${DOMAIN_PASS}/12 | Failures: ${FAILURES}"
echo "================================================================"

if [ "${FAILURES}" -gt 0 ]; then
  echo "ALERT: ${FAILURES} critical health check(s) failed. See docs/newOperationalMonitoringRunbook.md."
  exit 1
fi

echo "ALL HEALTH CHECKS PASSED."
exit 0
