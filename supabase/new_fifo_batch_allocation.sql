-- ============================================================================
-- PICKLEPRO – FIFO BATCH MANAGEMENT & AUTOMATIC OLDEST-BATCH ALLOCATION
-- ============================================================================
-- SAFE, ADDITIVE, IDEMPOTENT SQL MIGRATION.
-- - Extends existing public.new_preservation_records (zero duplicate batch systems)
-- - Adds monotonic sequence for non-reusable unique Batch IDs (e.g. AVK-20261201-001)
-- - Adds public.new_batch_allocations for 1-to-many order-to-batch traceability
-- - Provides atomic PostgreSQL RPCs with FOR UPDATE row locking to prevent
--   concurrent double allocation, negative stock, or unreleased allocation
-- - Hardens Row Level Security so only owning Manufacturers & Admins manage batches
-- ============================================================================

-- 1. Monotonic sequence for never-reused Batch IDs (safe under concurrent creation)
CREATE SEQUENCE IF NOT EXISTS public.new_preservation_batch_seq
  START WITH 1
  INCREMENT BY 1
  NO MINVALUE
  NO MAXVALUE
  CACHE 1;

-- 2. Extend existing public.new_preservation_records with FIFO tracking columns
ALTER TABLE IF EXISTS public.new_preservation_records
  ADD COLUMN IF NOT EXISTS preservation_batch_code TEXT,
  ADD COLUMN IF NOT EXISTS batch_sequence BIGINT,
  ADD COLUMN IF NOT EXISTS product_id TEXT,
  ADD COLUMN IF NOT EXISTS preservation_duration_days INTEGER NOT NULL DEFAULT 14,
  ADD COLUMN IF NOT EXISTS actual_release_date DATE,
  ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS original_quantity_kg NUMERIC(12, 3),
  ADD COLUMN IF NOT EXISTS allocated_quantity_kg NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS available_quantity_kg NUMERIC(12, 3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fifo_status TEXT NOT NULL DEFAULT 'PRESERVING',
  ADD COLUMN IF NOT EXISTS hold_or_cancel_reason TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS unit_label TEXT NOT NULL DEFAULT 'kg';

-- Ensure batch_id FK remains nullable ONLY if standalone preservation batches are created
-- while keeping existing production_batches link intact when provided.
ALTER TABLE IF EXISTS public.new_preservation_records
  ALTER COLUMN batch_id DROP NOT NULL;

-- Expand/enforce FIFO status CHECK constraint safely
ALTER TABLE IF EXISTS public.new_preservation_records
  DROP CONSTRAINT IF EXISTS new_preservation_records_fifo_status_check;

ALTER TABLE IF EXISTS public.new_preservation_records
  ADD CONSTRAINT new_preservation_records_fifo_status_check
  CHECK (
    fifo_status IN (
      'PRESERVING',
      'MATURATION_IN_PROGRESS',
      'READY_FOR_RELEASE',
      'RELEASED',
      'EXHAUSTED',
      'CANCELLED',
      'ON_HOLD'
    )
  );

-- Enforce non-negative stock invariants at database level
ALTER TABLE IF EXISTS public.new_preservation_records
  DROP CONSTRAINT IF EXISTS new_preservation_records_allocated_nonneg_check;
ALTER TABLE IF EXISTS public.new_preservation_records
  ADD CONSTRAINT new_preservation_records_allocated_nonneg_check
  CHECK (allocated_quantity_kg >= 0);

ALTER TABLE IF EXISTS public.new_preservation_records
  DROP CONSTRAINT IF EXISTS new_preservation_records_available_nonneg_check;
ALTER TABLE IF EXISTS public.new_preservation_records
  ADD CONSTRAINT new_preservation_records_available_nonneg_check
  CHECK (available_quantity_kg >= 0);

-- Backfill sequence, batch codes, quantities, and FIFO status for existing rows safely
UPDATE public.new_preservation_records
SET batch_sequence = nextval('public.new_preservation_batch_seq')
WHERE batch_sequence IS NULL;

UPDATE public.new_preservation_records
SET preservation_batch_code =
  UPPER(
    LEFT(
      REGEXP_REPLACE(COALESCE(product_name, 'PKL'), '[^A-Za-z]', '', 'g') || 'PKL',
      3
    )
  )
  || '-'
  || TO_CHAR(COALESCE(preservation_start_date, CURRENT_DATE), 'YYYYMMDD')
  || '-'
  || LPAD(batch_sequence::TEXT, 3, '0')
WHERE preservation_batch_code IS NULL OR btrim(preservation_batch_code) = '';

UPDATE public.new_preservation_records
SET original_quantity_kg = COALESCE(original_quantity_kg, actual_quantity_kg, 0),
    available_quantity_kg = CASE
      WHEN available_quantity_kg = 0 AND allocated_quantity_kg = 0 AND COALESCE(actual_quantity_kg, 0) > 0
        THEN actual_quantity_kg
      ELSE available_quantity_kg
    END,
    preservation_duration_days = GREATEST(
      1,
      COALESCE(
        NULLIF(preservation_duration_days, 0),
        (expected_completion_date - preservation_start_date),
        14
      )
    ),
    fifo_status = CASE
      WHEN fifo_status IS NOT NULL AND fifo_status <> 'PRESERVING' THEN fifo_status
      WHEN maturation_status = 'Ready for Quality Check' THEN 'READY_FOR_RELEASE'
      WHEN maturation_status = 'On Hold' THEN 'ON_HOLD'
      WHEN maturation_status = 'Completed' THEN
        CASE WHEN available_quantity_kg <= 0 AND allocated_quantity_kg > 0 THEN 'EXHAUSTED' ELSE 'RELEASED' END
      ELSE 'PRESERVING'
    END,
    actual_release_date = CASE
      WHEN actual_release_date IS NULL AND maturation_status = 'Completed'
        THEN COALESCE(updated_at::DATE, CURRENT_DATE)
      ELSE actual_release_date
    END
WHERE original_quantity_kg IS NULL
   OR (available_quantity_kg = 0 AND allocated_quantity_kg = 0 AND COALESCE(actual_quantity_kg, 0) > 0);

-- Unique index guarantees batch IDs are never duplicated or reused
CREATE UNIQUE INDEX IF NOT EXISTS idx_new_preservation_batch_code_unique
  ON public.new_preservation_records (preservation_batch_code)
  WHERE preservation_batch_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_new_preservation_batch_sequence_unique
  ON public.new_preservation_records (batch_sequence)
  WHERE batch_sequence IS NOT NULL;

-- Composite FIFO lookup index for fast oldest-first batch selection
CREATE INDEX IF NOT EXISTS idx_new_preservation_fifo_eligible
  ON public.new_preservation_records (
    manufacturer_id,
    product_id,
    fifo_status,
    preservation_start_date ASC,
    batch_sequence ASC
  );

-- 3. Batch Allocation Traceability Ledger (1-to-many order -> preservation batches)
CREATE TABLE IF NOT EXISTS public.new_batch_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT NOT NULL REFERENCES public.customer_orders(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL DEFAULT '',
  manufacturer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  preservation_record_id TEXT NOT NULL REFERENCES public.new_preservation_records(id) ON DELETE RESTRICT,
  preservation_batch_code TEXT NOT NULL,
  production_batch_id TEXT,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  preservation_start_date DATE NOT NULL,
  allocated_quantity_kg NUMERIC(12, 3) NOT NULL CHECK (allocated_quantity_kg > 0),
  unit TEXT NOT NULL DEFAULT 'kg',
  allocation_status TEXT NOT NULL DEFAULT 'ALLOCATED'
    CHECK (allocation_status IN ('ALLOCATED', 'DISPATCHED', 'RESTORED', 'CANCELLED')),
  dispatch_reference TEXT NOT NULL DEFAULT '',
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  dispatched_at TIMESTAMPTZ,
  restored_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id, preservation_record_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_new_batch_allocations_order
  ON public.new_batch_allocations (order_id, allocated_at ASC);

CREATE INDEX IF NOT EXISTS idx_new_batch_allocations_batch
  ON public.new_batch_allocations (preservation_record_id, allocated_at DESC);

CREATE INDEX IF NOT EXISTS idx_new_batch_allocations_manufacturer
  ON public.new_batch_allocations (manufacturer_id, allocated_at DESC);

-- 4. Atomic Server-Side Batch ID Generator (Concurrency-Safe, Never Reused)
CREATE OR REPLACE FUNCTION public.new_generate_preservation_batch_code(
  p_product_name TEXT,
  p_start_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq BIGINT;
  v_clean TEXT;
  v_prefix TEXT;
  v_date_part TEXT;
  v_code TEXT;
BEGIN
  v_seq := nextval('public.new_preservation_batch_seq');
  v_clean := UPPER(REGEXP_REPLACE(COALESCE(p_product_name, ''), '[^A-Za-z ]', '', 'g'));

  v_prefix := CASE
    WHEN v_clean LIKE '%AVAKAYA%' THEN 'AVK'
    WHEN v_clean LIKE '%GONGURA%' THEN 'GNG'
    WHEN v_clean LIKE '%LEMON%' OR v_clean LIKE '%NIMMA%' THEN 'LMN'
    WHEN v_clean LIKE '%TOMATO%' THEN 'TMT'
    WHEN v_clean LIKE '%GARLIC%' THEN 'GRL'
    WHEN v_clean LIKE '%GINGER%' OR v_clean LIKE '%ALLAM%' THEN 'GNR'
    WHEN v_clean LIKE '%RED CHILLI%' OR v_clean LIKE '%PANDU MIRCHI%' OR v_clean LIKE '%MIRCHI%' THEN 'RCH'
    WHEN v_clean LIKE '%AMLA%' OR v_clean LIKE '%USIRI%' THEN 'AML'
    WHEN v_clean LIKE '%TAMARIND%' OR v_clean LIKE '%CHINTAKAYA%' THEN 'TMR'
    WHEN v_clean LIKE '%MANGO%' THEN 'MNG'
    ELSE UPPER(LEFT(REGEXP_REPLACE(v_clean, '[^A-Za-z]', '', 'g') || 'PKL', 3))
  END;

  v_date_part := TO_CHAR(COALESCE(p_start_date, CURRENT_DATE), 'YYYYMMDD');
  v_code := v_prefix || '-' || v_date_part || '-' || LPAD(v_seq::TEXT, 3, '0');

  RETURN jsonb_build_object(
    'batch_code', v_code,
    'batch_sequence', v_seq
  );
END;
$$;

-- 5. Atomic FIFO Batch Allocation RPC (Row-Level FOR UPDATE Locking, Multi-Batch Split,
--    All-or-Nothing Rollback on Insufficient Stock)
CREATE OR REPLACE FUNCTION public.new_allocate_fifo_preservation_batches(
  p_order_id TEXT,
  p_order_number TEXT,
  p_manufacturer_id UUID,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_product_id TEXT;
  v_product_name TEXT;
  v_requested_kg NUMERIC(12, 3);
  v_has_tracked_batches BOOLEAN;
  v_total_eligible_kg NUMERIC(12, 3);
  v_remaining_kg NUMERIC(12, 3);
  v_batch RECORD;
  v_take_kg NUMERIC(12, 3);
  v_new_avail NUMERIC(12, 3);
  v_new_alloc NUMERIC(12, 3);
  v_next_status TEXT;
  v_allocations JSONB := '[]'::jsonb;
BEGIN
  IF p_order_id IS NULL OR btrim(p_order_id) = '' THEN
    RAISE EXCEPTION 'Order ID is required for FIFO batch allocation';
  END IF;

  -- Idempotency: if active allocations already exist for this order, return them without double-allocating
  IF EXISTS (
    SELECT 1 FROM public.new_batch_allocations
    WHERE order_id = p_order_id
      AND allocation_status IN ('ALLOCATED', 'DISPATCHED')
  ) THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'orderId', order_id,
          'orderNumber', order_number,
          'preservationRecordId', preservation_record_id,
          'batchCode', preservation_batch_code,
          'productionBatchId', production_batch_id,
          'productId', product_id,
          'productName', product_name,
          'preservationStartDate', preservation_start_date,
          'allocatedQuantityKg', allocated_quantity_kg,
          'allocationStatus', allocation_status,
          'allocatedAt', allocated_at
        )
        ORDER BY preservation_start_date ASC, allocated_at ASC
      ),
      '[]'::jsonb
    )
    INTO v_allocations
    FROM public.new_batch_allocations
    WHERE order_id = p_order_id
      AND allocation_status IN ('ALLOCATED', 'DISPATCHED');

    RETURN jsonb_build_object('ok', true, 'alreadyAllocated', true, 'allocations', v_allocations);
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    v_product_id := btrim(COALESCE(v_item->>'productId', v_item->>'product_id', ''));
    v_product_name := btrim(COALESCE(v_item->>'productName', v_item->>'product_name', v_item->>'name', ''));
    v_requested_kg := ROUND(COALESCE((v_item->>'requestedKg')::NUMERIC, (v_item->>'requested_kg')::NUMERIC, 0), 3);

    IF v_requested_kg <= 0 OR (v_product_id = '' AND v_product_name = '') THEN
      CONTINUE;
    END IF;

    -- Determine if this manufacturer tracks preservation batches for this product
    SELECT EXISTS (
      SELECT 1
      FROM public.new_preservation_records pr
      WHERE (p_manufacturer_id IS NULL OR pr.manufacturer_id = p_manufacturer_id)
        AND pr.fifo_status <> 'CANCELLED'
        AND (
          (v_product_id <> '' AND pr.product_id = v_product_id)
          OR (
            (pr.product_id IS NULL OR btrim(pr.product_id) = '' OR v_product_id = '')
            AND LOWER(btrim(pr.product_name)) = LOWER(v_product_name)
          )
        )
    ) INTO v_has_tracked_batches;

    IF NOT v_has_tracked_batches THEN
      -- Preserve backward compatibility for catalog products not yet tracked in Preservation
      CONTINUE;
    END IF;

    -- Lock ALL eligible RELEASED batches for this product in strict FIFO order
    -- (oldest preservation_start_date first, then monotonic batch_sequence, then created_at)
    v_total_eligible_kg := 0;
    FOR v_batch IN
      SELECT pr.*
      FROM public.new_preservation_records pr
      WHERE (p_manufacturer_id IS NULL OR pr.manufacturer_id = p_manufacturer_id)
        AND pr.fifo_status = 'RELEASED'
        AND pr.actual_release_date IS NOT NULL
        AND pr.available_quantity_kg > 0
        AND (
          (v_product_id <> '' AND pr.product_id = v_product_id)
          OR (
            (pr.product_id IS NULL OR btrim(pr.product_id) = '' OR v_product_id = '')
            AND LOWER(btrim(pr.product_name)) = LOWER(v_product_name)
          )
        )
      ORDER BY pr.preservation_start_date ASC, pr.batch_sequence ASC NULLS LAST, pr.created_at ASC
      FOR UPDATE
    LOOP
      v_total_eligible_kg := v_total_eligible_kg + v_batch.available_quantity_kg;
    END LOOP;

    -- Atomic check: never partially commit if total eligible released stock is insufficient
    IF v_total_eligible_kg < v_requested_kg THEN
      RAISE EXCEPTION
        'INSUFFICIENT_FIFO_STOCK: Insufficient released preservation stock for % (requested % kg, available % kg)',
        COALESCE(NULLIF(v_product_name, ''), v_product_id),
        v_requested_kg,
        v_total_eligible_kg;
    END IF;

    -- Allocate across locked eligible batches in strict FIFO order
    v_remaining_kg := v_requested_kg;
    FOR v_batch IN
      SELECT pr.*
      FROM public.new_preservation_records pr
      WHERE (p_manufacturer_id IS NULL OR pr.manufacturer_id = p_manufacturer_id)
        AND pr.fifo_status = 'RELEASED'
        AND pr.actual_release_date IS NOT NULL
        AND pr.available_quantity_kg > 0
        AND (
          (v_product_id <> '' AND pr.product_id = v_product_id)
          OR (
            (pr.product_id IS NULL OR btrim(pr.product_id) = '' OR v_product_id = '')
            AND LOWER(btrim(pr.product_name)) = LOWER(v_product_name)
          )
        )
      ORDER BY pr.preservation_start_date ASC, pr.batch_sequence ASC NULLS LAST, pr.created_at ASC
    LOOP
      EXIT WHEN v_remaining_kg <= 0;

      v_take_kg := ROUND(LEAST(v_batch.available_quantity_kg, v_remaining_kg), 3);
      IF v_take_kg <= 0 THEN
        CONTINUE;
      END IF;

      v_new_alloc := ROUND(v_batch.allocated_quantity_kg + v_take_kg, 3);
      v_new_avail := ROUND(GREATEST(0, v_batch.available_quantity_kg - v_take_kg), 3);
      v_next_status := CASE WHEN v_new_avail <= 0 THEN 'EXHAUSTED' ELSE 'RELEASED' END;

      UPDATE public.new_preservation_records
      SET allocated_quantity_kg = v_new_alloc,
          available_quantity_kg = v_new_avail,
          fifo_status = v_next_status,
          maturation_status = 'Completed',
          updated_at = now()
      WHERE id = v_batch.id;

      INSERT INTO public.new_batch_allocations (
        order_id,
        order_number,
        manufacturer_id,
        preservation_record_id,
        preservation_batch_code,
        production_batch_id,
        product_id,
        product_name,
        preservation_start_date,
        allocated_quantity_kg,
        unit,
        allocation_status
      ) VALUES (
        p_order_id,
        COALESCE(NULLIF(p_order_number, ''), p_order_id),
        v_batch.manufacturer_id,
        v_batch.id,
        v_batch.preservation_batch_code,
        v_batch.batch_id,
        COALESCE(NULLIF(v_product_id, ''), v_batch.product_id, v_batch.product_name),
        COALESCE(NULLIF(v_product_name, ''), v_batch.product_name),
        v_batch.preservation_start_date,
        v_take_kg,
        COALESCE(NULLIF(v_batch.unit_label, ''), 'kg'),
        'ALLOCATED'
      )
      ON CONFLICT (order_id, preservation_record_id, product_id) DO UPDATE
      SET allocated_quantity_kg = ROUND(public.new_batch_allocations.allocated_quantity_kg + EXCLUDED.allocated_quantity_kg, 3),
          allocation_status = 'ALLOCATED',
          updated_at = now();

      v_remaining_kg := ROUND(GREATEST(0, v_remaining_kg - v_take_kg), 3);
      v_allocations := v_allocations || jsonb_build_object(
        'orderId', p_order_id,
        'orderNumber', COALESCE(NULLIF(p_order_number, ''), p_order_id),
        'preservationRecordId', v_batch.id,
        'batchCode', v_batch.preservation_batch_code,
        'productionBatchId', v_batch.batch_id,
        'productId', COALESCE(NULLIF(v_product_id, ''), v_batch.product_id, v_batch.product_name),
        'productName', COALESCE(NULLIF(v_product_name, ''), v_batch.product_name),
        'preservationStartDate', v_batch.preservation_start_date,
        'allocatedQuantityKg', v_take_kg,
        'remainingBatchKg', v_new_avail,
        'batchStatus', v_next_status,
        'allocationStatus', 'ALLOCATED'
      );
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'allocations', v_allocations);
END;
$$;

-- 6. Mark FIFO Allocations Dispatched (prevents future auto-restore of dispatched stock)
CREATE OR REPLACE FUNCTION public.new_mark_fifo_allocations_dispatched(
  p_order_id TEXT,
  p_dispatch_ref TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated INTEGER := 0;
BEGIN
  UPDATE public.new_batch_allocations
  SET allocation_status = 'DISPATCHED',
      dispatch_reference = CASE
        WHEN COALESCE(btrim(p_dispatch_ref), '') <> '' THEN btrim(p_dispatch_ref)
        ELSE dispatch_reference
      END,
      dispatched_at = COALESCE(dispatched_at, now()),
      updated_at = now()
  WHERE order_id = p_order_id
    AND allocation_status = 'ALLOCATED';

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'dispatchedRows', v_updated);
END;
$$;

-- 7. Safe Pre-Dispatch Cancellation Restoration (NEVER restores already DISPATCHED stock)
CREATE OR REPLACE FUNCTION public.new_restore_fifo_allocations_on_cancel(
  p_order_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alloc RECORD;
  v_batch RECORD;
  v_restored_count INTEGER := 0;
  v_new_alloc NUMERIC(12, 3);
  v_new_avail NUMERIC(12, 3);
BEGIN
  FOR v_alloc IN
    SELECT *
    FROM public.new_batch_allocations
    WHERE order_id = p_order_id
      AND allocation_status = 'ALLOCATED'
    FOR UPDATE
  LOOP
    SELECT *
    INTO v_batch
    FROM public.new_preservation_records
    WHERE id = v_alloc.preservation_record_id
    FOR UPDATE;

    IF FOUND THEN
      v_new_alloc := ROUND(GREATEST(0, v_batch.allocated_quantity_kg - v_alloc.allocated_quantity_kg), 3);
      v_new_avail := ROUND(
        LEAST(
          COALESCE(v_batch.original_quantity_kg, v_batch.actual_quantity_kg, v_batch.available_quantity_kg + v_alloc.allocated_quantity_kg),
          v_batch.available_quantity_kg + v_alloc.allocated_quantity_kg
        ),
        3
      );

      UPDATE public.new_preservation_records
      SET allocated_quantity_kg = v_new_alloc,
          available_quantity_kg = v_new_avail,
          fifo_status = CASE
            WHEN v_batch.fifo_status = 'EXHAUSTED' AND v_new_avail > 0 THEN 'RELEASED'
            ELSE v_batch.fifo_status
          END,
          updated_at = now()
      WHERE id = v_batch.id;
    END IF;

    UPDATE public.new_batch_allocations
    SET allocation_status = 'RESTORED',
        restored_at = now(),
        updated_at = now()
    WHERE id = v_alloc.id;

    v_restored_count := v_restored_count + 1;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'restoredRows', v_restored_count);
END;
$$;

-- Restrict RPC execution strictly to backend service_role (customers cannot invoke directly)
REVOKE ALL ON FUNCTION public.new_generate_preservation_batch_code(TEXT, DATE) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.new_allocate_fifo_preservation_batches(TEXT, TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.new_mark_fifo_allocations_dispatched(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.new_restore_fifo_allocations_on_cancel(TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.new_generate_preservation_batch_code(TEXT, DATE) TO service_role;
GRANT EXECUTE ON FUNCTION public.new_allocate_fifo_preservation_batches(TEXT, TEXT, UUID, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.new_mark_fifo_allocations_dispatched(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.new_restore_fifo_allocations_on_cancel(TEXT) TO service_role;

-- 8. Hardened Row Level Security
ALTER TABLE public.new_preservation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.new_batch_allocations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.new_preservation_records FROM anon;
REVOKE ALL ON public.new_batch_allocations FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.new_preservation_records TO authenticated, service_role;
GRANT SELECT ON public.new_batch_allocations TO authenticated;
GRANT ALL ON public.new_batch_allocations TO service_role;

-- Strict Manufacturer/Admin isolation on preservation batches (replaces overly-permissive USING (true))
DROP POLICY IF EXISTS "Manufacturer manage own preservation records" ON public.new_preservation_records;
CREATE POLICY "Manufacturer manage own preservation records"
  ON public.new_preservation_records FOR ALL TO authenticated
  USING (manufacturer_id = auth.uid() OR public.is_admin())
  WITH CHECK (manufacturer_id = auth.uid() OR public.is_admin());

-- Batch Allocations: read-only for owning Manufacturer or Admin; mutations via trusted backend RPCs only
DROP POLICY IF EXISTS "Manufacturers read own batch allocations" ON public.new_batch_allocations;
CREATE POLICY "Manufacturers read own batch allocations"
  ON public.new_batch_allocations FOR SELECT TO authenticated
  USING (
    manufacturer_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.customer_orders co
      WHERE co.id = new_batch_allocations.order_id
        AND (co.manufacturer_id = auth.uid() OR public.is_admin())
    )
    OR public.is_admin()
  );
