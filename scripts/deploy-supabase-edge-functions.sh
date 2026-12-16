#!/usr/bin/env bash
set -euo pipefail

PROJECT_REF="wdkfukbblmdvkljkbiad"
SUPABASE_URL="https://${PROJECT_REF}.supabase.co"

FUNCTIONS=(
  create-payment-order
  verify-payment
  check-payment-status
  get-b2b-payment-data
  create-b2b-payment-request
  get-b2b-checkout-config
  verify-b2b-payment
  cancel-b2b-payment-request
  mark-b2b-payment-failed
  new-admin-verification
  new-stock-availability
  new-notebook-tools
  new-customer-returns
  new-customer-orders
  new-deliveries
  new-preservation
  new-manufacturer-analytics
  new-business-chat
  new-supplier-hub
  new-procurement
  new-bi-analytics
)

echo "================================================================"
echo "PicklePro — Deploying 20 Supabase Edge Functions (Supabase-Only)"
echo "Target Project Ref: ${PROJECT_REF}"
echo "================================================================"

if command -v supabase >/dev/null 2>&1; then
  SB_CMD=(supabase)
else
  echo "Global supabase CLI not found; using npx --yes supabase@latest..."
  SB_CMD=(npx --yes supabase@latest)
fi

if [ -z "${SUPABASE_ACCESS_TOKEN:-}" ]; then
  echo "Checking Supabase CLI login session..."
  if ! "${SB_CMD[@]}" projects list >/dev/null 2>&1; then
    echo "Not authenticated yet. Opening Supabase login..."
    "${SB_CMD[@]}" login
  fi
fi

for fn in "${FUNCTIONS[@]}"; do
  echo ""
  echo "--> Deploying ${fn} (with _shared dependencies)..."
  "${SB_CMD[@]}" functions deploy "${fn}" --project-ref "${PROJECT_REF}" --yes
done

echo ""
echo "================================================================"
echo "Verifying deployed functions in Supabase Cloud (${PROJECT_REF})..."
echo "================================================================"
"${SB_CMD[@]}" functions list --project-ref "${PROJECT_REF}"

echo ""
echo "Running CORS OPTIONS health probe against ${SUPABASE_URL}/functions/v1/*:"
for fn in "${FUNCTIONS[@]}"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X OPTIONS "${SUPABASE_URL}/functions/v1/${fn}" --max-time 10 || echo "ERR")
  echo "  ${fn}: HTTP ${code}"
done
