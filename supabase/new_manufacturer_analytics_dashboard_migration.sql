-- ============================================================================
-- PICKLEPRO — MANUFACTURER PRODUCTION, PROCUREMENT & INVENTORY ANALYTICS
-- ============================================================================
-- SAFE, ADDITIVE, IDEMPOTENT SQL MIGRATION.
-- - Reuses existing tables without creating duplicate inventory tables
-- - Does NOT drop any tables or delete existing user/product/order records
-- - Enforces strict Manufacturer isolation via SECURITY INVOKER + auth.uid()
-- - Adds read-optimized indexes for date-filtered dashboard analytics
--
-- Execute in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Ensure optional analytics columns exist on production_batches (additive)
ALTER TABLE IF EXISTS public.production_batches
  ADD COLUMN IF NOT EXISTS wastage_kg NUMERIC(12, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS approved_quantity NUMERIC(12, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejected_quantity NUMERIC(12, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS qa_approved_at TIMESTAMPTZ NULL;

-- 2. Read-optimized composite indexes for Manufacturer-scoped date-range analytics
CREATE INDEX IF NOT EXISTS idx_new_analytics_po_mfg_created
  ON public.purchase_orders (manufacturer_id, created_at DESC, status);

CREATE INDEX IF NOT EXISTS idx_new_analytics_req_mfg_created
  ON public.new_manufacturer_requirements (manufacturer_user_id, created_at DESC, status);

CREATE INDEX IF NOT EXISTS idx_new_analytics_receipts_mfg_date
  ON public.new_material_receipts (manufacturer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_analytics_inv_lots_owner
  ON public.manufacturer_inventory_lots (owner_id, quality_status, material_name);

CREATE INDEX IF NOT EXISTS idx_new_analytics_raw_ledger_mfg_date
  ON public.new_raw_material_ledger (manufacturer_id, created_at DESC, transaction_type);

CREATE INDEX IF NOT EXISTS idx_new_analytics_batches_owner_created
  ON public.production_batches (owner_id, created_at DESC, status);

CREATE INDEX IF NOT EXISTS idx_new_analytics_pres_mfg_status
  ON public.new_preservation_records (manufacturer_id, maturation_status, expected_completion_date);

CREATE INDEX IF NOT EXISTS idx_new_analytics_fin_lots_owner_prod
  ON public.finished_inventory_lots (owner_id, product_id, status);

-- 3. Authoritative RLS-respecting Manufacturer Analytics Snapshot Function
-- Uses SECURITY INVOKER so Supabase Row Level Security policies apply strictly
-- to the authenticated caller (Manufacturer A can NEVER read Manufacturer B).
CREATE OR REPLACE FUNCTION public.new_get_manufacturer_analytics_snapshot(
  p_from TIMESTAMPTZ DEFAULT NULL,
  p_to TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_from TIMESTAMPTZ := COALESCE(p_from, '1970-01-01T00:00:00Z'::timestamptz);
  v_to TIMESTAMPTZ := COALESCE(p_to, now() + interval '1 day');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated manufacturer session required' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'manufacturer_id', v_uid::text,
    'generated_at', now(),
    'from', p_from,
    'to', p_to,
    'requirements', COALESCE((
      SELECT jsonb_agg(to_jsonb(r.*) ORDER BY r.created_at DESC)
      FROM public.new_manufacturer_requirements r
      WHERE r.manufacturer_user_id = v_uid
        AND r.created_at >= v_from
        AND r.created_at <= v_to
    ), '[]'::jsonb),
    'purchase_orders', COALESCE((
      SELECT jsonb_agg(to_jsonb(po.*) ORDER BY po.created_at DESC)
      FROM public.purchase_orders po
      WHERE po.manufacturer_id = v_uid
        AND po.created_at >= v_from
        AND po.created_at <= v_to
    ), '[]'::jsonb),
    'material_receipts', COALESCE((
      SELECT jsonb_agg(to_jsonb(mr.*) ORDER BY mr.created_at DESC)
      FROM public.new_material_receipts mr
      WHERE mr.manufacturer_id = v_uid
        AND mr.created_at >= v_from
        AND mr.created_at <= v_to
    ), '[]'::jsonb),
    'inventory_lots', COALESCE((
      SELECT jsonb_agg(to_jsonb(il.*) ORDER BY il.created_at DESC)
      FROM public.manufacturer_inventory_lots il
      WHERE il.owner_id = v_uid
    ), '[]'::jsonb),
    'raw_ledger', COALESCE((
      SELECT jsonb_agg(to_jsonb(rl.*) ORDER BY rl.created_at DESC)
      FROM public.new_raw_material_ledger rl
      WHERE rl.manufacturer_id = v_uid
        AND rl.created_at >= v_from
        AND rl.created_at <= v_to
    ), '[]'::jsonb),
    'production_batches', COALESCE((
      SELECT jsonb_agg(to_jsonb(pb.*) ORDER BY pb.created_at DESC)
      FROM public.production_batches pb
      WHERE COALESCE(pb.owner_id, pb.manufacturer_id) = v_uid
        AND pb.created_at >= v_from
        AND pb.created_at <= v_to
    ), '[]'::jsonb),
    'preservation_records', COALESCE((
      SELECT jsonb_agg(to_jsonb(pr.*) ORDER BY pr.created_at DESC)
      FROM public.new_preservation_records pr
      WHERE pr.manufacturer_id = v_uid
        AND pr.created_at >= v_from
        AND pr.created_at <= v_to
    ), '[]'::jsonb),
    'finished_lots', COALESCE((
      SELECT jsonb_agg(to_jsonb(fl.*) ORDER BY fl.created_at DESC)
      FROM public.finished_inventory_lots fl
      WHERE fl.owner_id = v_uid
    ), '[]'::jsonb),
    'customer_products', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', cp.id,
          'name', cp.name,
          'category', cp.category,
          'weight_label', cp.weight_label,
          'price', cp.price,
          'is_available', cp.is_available,
          'manual_out_of_stock', COALESCE(cp.manual_out_of_stock, false),
          'out_of_stock_reason', cp.out_of_stock_reason
        )
        ORDER BY cp.name ASC
      )
      FROM public.customer_products cp
    ), '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.new_get_manufacturer_analytics_snapshot(TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
