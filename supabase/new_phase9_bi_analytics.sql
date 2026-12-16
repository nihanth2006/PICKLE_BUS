-- ============================================================================
-- PicklePro (MA INTI PACHALLU) — Phase 9 Business Intelligence SQL Views & RPCs
-- Target Project: wdkfukbblmdvkljkbiad (Supabase PostgreSQL)
--
-- STRICTLY ADDITIVE & NON-DESTRUCTIVE:
--   - Zero DROP TABLE, zero TRUNCATE, zero DELETE, zero transactional data duplication.
--   - Zero sensitive PII columns (no bank account, IFSC, Aadhaar, PAN, or Razorpay secrets).
--   - All analytical views enforce security_invoker = true so caller RLS applies.
--   - Aggregated platform RPCs enforce server-side Super Admin / Admin checks.
-- ============================================================================

-- 1. SAFE INDEXES FOR BI DATE-RANGE AGGREGATIONS (additive only)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='customer_orders') THEN
    CREATE INDEX IF NOT EXISTS idx_new_p9_orders_created_payment_status
      ON public.customer_orders (created_at DESC, payment_status, status);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='new_supplier_payment_requests') THEN
    CREATE INDEX IF NOT EXISTS idx_new_p9_b2b_payreq_created_status
      ON public.new_supplier_payment_requests (created_at DESC, status);
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='manufacturer_profiles') THEN
    CREATE INDEX IF NOT EXISTS idx_new_p9_mfg_profiles_status_dates
      ON public.manufacturer_profiles (status, submitted_at, reviewed_at);
  END IF;
END $$;

-- 2. SECURE VIEW: DAILY VERIFIED CUSTOMER SALES SUMMARY (No Pending/Failed Revenue)
CREATE OR REPLACE VIEW public.new_bi_daily_sales_view
WITH (security_invoker = true) AS
SELECT
  date_trunc('day', co.created_at)::date AS sales_date,
  count(*) AS orders_created,
  count(*) FILTER (WHERE upper(coalesce(co.status, '')) IN ('DELIVERED', 'COMPLETED')) AS orders_completed,
  count(*) FILTER (WHERE upper(coalesce(co.status, '')) IN ('CANCELLED', 'CANCELED')) AS orders_cancelled,
  count(*) FILTER (
    WHERE upper(coalesce(co.payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
      AND upper(coalesce(co.status, '')) NOT IN ('CANCELLED', 'CANCELED')
  ) AS verified_paid_orders,
  coalesce(
    sum(coalesce(co.total, 0)) FILTER (
      WHERE upper(coalesce(co.payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
        AND upper(coalesce(co.status, '')) NOT IN ('CANCELLED', 'CANCELED')
    ),
    0
  )::numeric(14,2) AS verified_payments_received_inr
FROM public.customer_orders co
GROUP BY date_trunc('day', co.created_at)::date
ORDER BY sales_date DESC;

-- 3. SECURE VIEW: PRODUCT & CATEGORY PERFORMANCE (Verified Orders Only)
CREATE OR REPLACE VIEW public.new_bi_product_performance_view
WITH (security_invoker = true) AS
SELECT
  cp.id AS product_id,
  cp.name AS product_name,
  cp.category,
  cp.is_available,
  coalesce((to_jsonb(cp)->>'manual_out_of_stock')::boolean, false) AS manual_out_of_stock,
  coalesce(sum(oi.quantity) FILTER (
    WHERE upper(coalesce(co.payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
      AND upper(coalesce(co.status, '')) NOT IN ('CANCELLED', 'CANCELED')
  ), 0)::bigint AS units_sold,
  count(DISTINCT co.id) FILTER (
    WHERE upper(coalesce(co.payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
      AND upper(coalesce(co.status, '')) NOT IN ('CANCELLED', 'CANCELED')
  )::bigint AS verified_order_count,
  coalesce(sum(coalesce(oi.quantity * oi.unit_price, 0)) FILTER (
    WHERE upper(coalesce(co.payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
      AND upper(coalesce(co.status, '')) NOT IN ('CANCELLED', 'CANCELED')
  ), 0)::numeric(14,2) AS verified_revenue_inr
FROM public.customer_products cp
LEFT JOIN public.order_items oi ON oi.product_id = cp.id
LEFT JOIN public.customer_orders co ON co.id = oi.order_id
GROUP BY
  cp.id,
  cp.name,
  cp.category,
  cp.is_available,
  coalesce((to_jsonb(cp)->>'manual_out_of_stock')::boolean, false);

-- 4. SECURE VIEW: VERIFICATION PIPELINE SUMMARY (Zero Bank/Aadhaar/PAN PII)
CREATE OR REPLACE VIEW public.new_bi_verification_pipeline_view
WITH (security_invoker = true) AS
SELECT
  'manufacturer'::text AS applicant_type,
  count(*) FILTER (WHERE lower(coalesce(status, '')) IN ('pending', 'under review', 'submitted')) AS pending_count,
  count(*) FILTER (WHERE lower(coalesce(status, '')) = 'approved') AS approved_count,
  count(*) FILTER (WHERE lower(coalesce(status, '')) = 'rejected') AS rejected_count,
  round(
    avg(extract(epoch FROM (reviewed_at - submitted_at)) / 3600.0)
    FILTER (WHERE submitted_at IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_at >= submitted_at),
    2
  ) AS avg_processing_hours
FROM public.manufacturer_profiles
UNION ALL
SELECT
  'supplier'::text AS applicant_type,
  count(*) FILTER (
    WHERE lower(coalesce(to_jsonb(sp)->>'verification_status', to_jsonb(sp)->>'status', 'pending'))
      IN ('pending', 'under review')
  ) AS pending_count,
  count(*) FILTER (
    WHERE lower(coalesce(to_jsonb(sp)->>'verification_status', to_jsonb(sp)->>'status', ''))
      IN ('approved', 'verified')
  ) AS approved_count,
  count(*) FILTER (
    WHERE lower(coalesce(to_jsonb(sp)->>'verification_status', to_jsonb(sp)->>'status', ''))
      = 'rejected'
  ) AS rejected_count,
  NULL::numeric AS avg_processing_hours
FROM public.supplier_profiles sp;

-- 5. SECURE ROLE-GATED RPC: SUPER ADMIN PLATFORM SUMMARY
CREATE OR REPLACE FUNCTION public.new_bi_get_platform_summary(
  p_from timestamptz DEFAULT NULL,
  p_to timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (public.is_super_admin() OR coalesce(auth.role(), '') = 'service_role') THEN
    RAISE EXCEPTION 'Forbidden: Super Admin privileges required for platform BI summary.'
      USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'total_customers', (SELECT count(*) FROM public.customer_profiles),
    'total_suppliers', (SELECT count(*) FROM public.supplier_profiles),
    'total_manufacturers', (SELECT count(*) FROM public.manufacturer_profiles),
    'total_products', (SELECT count(*) FROM public.customer_products),
    'orders_created', (
      SELECT count(*) FROM public.customer_orders
      WHERE (p_from IS NULL OR created_at >= p_from)
        AND (p_to IS NULL OR created_at <= p_to)
    ),
    'verified_paid_orders', (
      SELECT count(*) FROM public.customer_orders
      WHERE upper(coalesce(payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
        AND upper(coalesce(status, '')) NOT IN ('CANCELLED', 'CANCELED')
        AND (p_from IS NULL OR created_at >= p_from)
        AND (p_to IS NULL OR created_at <= p_to)
    ),
    'verified_payments_received_inr', (
      SELECT coalesce(sum(coalesce(total, 0)), 0) FROM public.customer_orders
      WHERE upper(coalesce(payment_status, '')) IN ('PAID', 'SUCCESS', 'CAPTURED')
        AND upper(coalesce(status, '')) NOT IN ('CANCELLED', 'CANCELED')
        AND (p_from IS NULL OR created_at >= p_from)
        AND (p_to IS NULL OR created_at <= p_to)
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.new_bi_get_platform_summary(timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.new_bi_get_platform_summary(timestamptz, timestamptz) TO authenticated, service_role;

-- 6. SECURE ROLE-GATED RPC: VERIFICATION ADMIN SUMMARY (Verification Scope ONLY)
CREATE OR REPLACE FUNCTION public.new_bi_get_verification_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (public.is_admin() OR coalesce(auth.role(), '') = 'service_role') THEN
    RAISE EXCEPTION 'Forbidden: Administrator privileges required for verification analytics.'
      USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(v)), '[]'::jsonb)
  INTO v_result
  FROM public.new_bi_verification_pipeline_view v;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.new_bi_get_verification_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.new_bi_get_verification_summary() TO authenticated, service_role;
