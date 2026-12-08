-- ============================================================================
-- PICKLEPRO – CREATE PRODUCTION BATCH (PHASE 2) MIGRATION
-- Safe, additive, idempotent SQL migration.
-- Adds per-recipe shelf life rules, production execution metrics, unused material
-- returns, curing observations, full QC workflow, multi-size packaging lines,
-- decimal-safe reconciliation, Manufacturing/Expiry dates, final approval &
-- release records, finished inventory lots with FEFO, Customer Shop availability
-- publication, and chronological batch timeline events.
-- ============================================================================

-- 1. Extend pickle_recipes with per-recipe shelf-life rules (never hardcode universal shelf life)
ALTER TABLE public.pickle_recipes
  ADD COLUMN IF NOT EXISTS shelf_life_months INTEGER NOT NULL DEFAULT 12 CHECK (shelf_life_months > 0),
  ADD COLUMN IF NOT EXISTS shelf_life_label TEXT NOT NULL DEFAULT '12 months from packaging';

UPDATE public.pickle_recipes SET shelf_life_months = 12, shelf_life_label = '12 months from packaging' WHERE id = 'rec-avakaya-v32';
UPDATE public.pickle_recipes SET shelf_life_months = 12, shelf_life_label = '12 months from packaging' WHERE id = 'rec-lemon-v21';
UPDATE public.pickle_recipes SET shelf_life_months = 9, shelf_life_label = '9 months from packaging (refrigerate after opening)' WHERE id = 'rec-gongura-v24';
UPDATE public.pickle_recipes SET shelf_life_months = 6, shelf_life_label = '6 months from packaging' WHERE id = 'rec-chilli-v19';
UPDATE public.pickle_recipes SET shelf_life_months = 3, shelf_life_label = '3 months (R&D trial stability hold)' WHERE id = 'rec-avakaya-trial-v40';

-- 2. Extend production_batches safely (allow REJECTED status and Phase 2 fields)
DO $$
DECLARE
  constraint_rec RECORD;
BEGIN
  FOR constraint_rec IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.production_batches'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%QUALITY REVIEW%'
  LOOP
    EXECUTE format('ALTER TABLE public.production_batches DROP CONSTRAINT %I', constraint_rec.conname);
  END LOOP;
END $$;

ALTER TABLE public.production_batches
  ADD CONSTRAINT production_batches_status_check
    CHECK (status IN ('QUALITY REVIEW', 'IN PROGRESS', 'PLANNED', 'AWAITING APPROVAL', 'COMPLETED', 'BLOCKED', 'REJECTED'));

ALTER TABLE public.production_batches
  ADD COLUMN IF NOT EXISTS prepared_kg NUMERIC(10, 3),
  ADD COLUMN IF NOT EXISTS rejected_kg NUMERIC(10, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS wastage_kg NUMERIC(10, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS samples_kg NUMERIC(10, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS packaged_kg NUMERIC(10, 3) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS packaging_lines JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reconciliation JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS release_record JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS manufacturing_date DATE,
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS released_by TEXT,
  ADD COLUMN IF NOT EXISTS published_to_shop BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS material_returns JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS timeline_events JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Extend stage columns for Phase 2 execution telemetry
ALTER TABLE public.batch_process_stages
  ADD COLUMN IF NOT EXISTS actual_quantity_kg NUMERIC(10, 3),
  ADD COLUMN IF NOT EXISTS rejected_quantity_kg NUMERIC(10, 3),
  ADD COLUMN IF NOT EXISTS wastage_quantity_kg NUMERIC(10, 3),
  ADD COLUMN IF NOT EXISTS equipment_used TEXT NOT NULL DEFAULT '';

-- 3. Phase 2 Normalized Tables
CREATE TABLE IF NOT EXISTS public.batch_material_returns (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  allocation_id TEXT NOT NULL,
  lot_record_id TEXT NOT NULL,
  lot_code TEXT NOT NULL DEFAULT '',
  ingredient_name TEXT NOT NULL,
  returned_qty NUMERIC(12, 3) NOT NULL CHECK (returned_qty > 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'g', 'L', 'ml')),
  reason TEXT NOT NULL DEFAULT '',
  returned_by TEXT NOT NULL DEFAULT '',
  returned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_curing_observations (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  observer_name TEXT NOT NULL DEFAULT '',
  event_kind TEXT NOT NULL DEFAULT 'Observation' CHECK (event_kind IN ('Observation', 'Inspection', 'Extension', 'Completion', 'QA Approval')),
  observation TEXT NOT NULL DEFAULT '',
  photo_uri TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.batch_quality_checks (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  applicable BOOLEAN NOT NULL DEFAULT true,
  expected_criteria TEXT NOT NULL DEFAULT '',
  actual_result TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Pass', 'Fail', 'Warning')),
  inspector_name TEXT NOT NULL DEFAULT '',
  inspected_at TIMESTAMPTZ,
  observations TEXT NOT NULL DEFAULT '',
  evidence_uri TEXT NOT NULL DEFAULT '',
  corrective_action TEXT NOT NULL DEFAULT '',
  reinspection_result TEXT NOT NULL DEFAULT '',
  reinspected_at TIMESTAMPTZ,
  approval_status TEXT NOT NULL DEFAULT 'Pending' CHECK (approval_status IN ('Pending', 'Approved', 'Rejected', 'Reinspection Requested')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_packaging_lines (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  jar_size TEXT NOT NULL,
  jar_grams INTEGER NOT NULL CHECK (jar_grams > 0),
  jars_filled INTEGER NOT NULL DEFAULT 0 CHECK (jars_filled >= 0),
  accepted_jars INTEGER NOT NULL DEFAULT 0 CHECK (accepted_jars >= 0),
  rejected_jars INTEGER NOT NULL DEFAULT 0 CHECK (rejected_jars >= 0),
  packaging_wastage_kg NUMERIC(10, 3) NOT NULL DEFAULT 0 CHECK (packaging_wastage_kg >= 0),
  material_lot TEXT NOT NULL DEFAULT '',
  label_version TEXT NOT NULL DEFAULT '',
  batch_code TEXT NOT NULL DEFAULT '',
  packaging_start_at TIMESTAMPTZ,
  filling_date DATE,
  packaging_end_at TIMESTAMPTZ,
  final_inspection_passed BOOLEAN NOT NULL DEFAULT false,
  final_inspection_at TIMESTAMPTZ,
  approved_date TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.batch_reconciliations (
  batch_id TEXT PRIMARY KEY REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  target_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  prepared_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  finished_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  samples_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  process_wastage_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  packaging_loss_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  rejected_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  accepted_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  packaged_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  remaining_unpackaged_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  variance_kg NUMERIC(10, 3) NOT NULL DEFAULT 0,
  variance_explanation TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.finished_inventory_lots (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  jar_size TEXT NOT NULL,
  jar_grams INTEGER NOT NULL CHECK (jar_grams > 0),
  accepted_jars INTEGER NOT NULL DEFAULT 0 CHECK (accepted_jars >= 0),
  reserved_jars INTEGER NOT NULL DEFAULT 0 CHECK (reserved_jars >= 0),
  sold_jars INTEGER NOT NULL DEFAULT 0 CHECK (sold_jars >= 0),
  selling_price INTEGER NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  manufacturing_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  batch_code TEXT NOT NULL,
  label_version TEXT NOT NULL DEFAULT '',
  storage_instructions TEXT NOT NULL DEFAULT '',
  shelf_life_label TEXT NOT NULL DEFAULT '',
  released_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  released_by TEXT NOT NULL DEFAULT '',
  published_to_shop BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'Released'
    CHECK (status IN ('Released', 'Published', 'On Hold', 'Blocked', 'Recalled', 'Withdrawn', 'Expired')),
  status_reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT finished_lot_no_negative_remaining CHECK (accepted_jars >= (reserved_jars + sold_jars)),
  CONSTRAINT finished_lot_unique_batch_size UNIQUE (batch_id, jar_size)
);

CREATE TABLE IF NOT EXISTS public.batch_timeline_events (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES public.production_batches(id) ON DELETE CASCADE,
  owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  previous_value TEXT NOT NULL DEFAULT '',
  new_value TEXT NOT NULL DEFAULT '',
  reason TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_batch_returns_batch ON public.batch_material_returns(batch_id, returned_at DESC);
CREATE INDEX IF NOT EXISTS idx_batch_curing_obs_batch ON public.batch_curing_observations(batch_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_batch_qc_batch ON public.batch_quality_checks(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_pkg_lines_batch ON public.batch_packaging_lines(batch_id);
CREATE INDEX IF NOT EXISTS idx_finished_lots_fefo ON public.finished_inventory_lots(product_id, jar_size, expiry_date ASC) WHERE status = 'Published' AND published_to_shop = true;
CREATE INDEX IF NOT EXISTS idx_batch_timeline_batch ON public.batch_timeline_events(batch_id, recorded_at DESC);

-- Safe Public Customer Shop View (NEVER exposes internal manufacturing notes, staff names, supplier costs, or QA details)
CREATE OR REPLACE VIEW public.public_shop_batch_availability AS
SELECT
  id,
  product_id,
  jar_size,
  jar_grams,
  GREATEST(0, accepted_jars - reserved_jars - sold_jars) AS available_jars,
  selling_price,
  expiry_date,
  storage_instructions,
  shelf_life_label
FROM public.finished_inventory_lots
WHERE status = 'Published'
  AND published_to_shop = true
  AND expiry_date > CURRENT_DATE
  AND accepted_jars > (reserved_jars + sold_jars);

GRANT SELECT ON public.public_shop_batch_availability TO anon, authenticated;

-- 4. Enable RLS on all Phase 2 tables
ALTER TABLE public.batch_material_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_curing_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_quality_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_packaging_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finished_inventory_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_timeline_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org manage batch_material_returns" ON public.batch_material_returns;
CREATE POLICY "Org manage batch_material_returns"
  ON public.batch_material_returns FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_curing_observations" ON public.batch_curing_observations;
CREATE POLICY "Org manage batch_curing_observations"
  ON public.batch_curing_observations FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_quality_checks" ON public.batch_quality_checks;
CREATE POLICY "Org manage batch_quality_checks"
  ON public.batch_quality_checks FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_packaging_lines" ON public.batch_packaging_lines;
CREATE POLICY "Org manage batch_packaging_lines"
  ON public.batch_packaging_lines FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_reconciliations" ON public.batch_reconciliations;
CREATE POLICY "Org manage batch_reconciliations"
  ON public.batch_reconciliations FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage finished_inventory_lots" ON public.finished_inventory_lots;
CREATE POLICY "Org manage finished_inventory_lots"
  ON public.finished_inventory_lots FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Org manage batch_timeline_events" ON public.batch_timeline_events;
CREATE POLICY "Org manage batch_timeline_events"
  ON public.batch_timeline_events FOR ALL TO authenticated
  USING (public.is_b2b_user() AND (owner_id = auth.uid() OR owner_id IS NULL OR public.is_admin()))
  WITH CHECK (public.is_b2b_user() AND (owner_id = auth.uid() OR public.is_admin()));

-- 5. Transactional, Idempotent RPCs for Final Batch Release, Shop Publication & FEFO Checkout
CREATE OR REPLACE FUNCTION public.release_production_batch(
  p_batch_id TEXT,
  p_approver_name TEXT,
  p_approver_role TEXT,
  p_reason TEXT,
  p_manufacturing_date DATE,
  p_expiry_date DATE,
  p_lots JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch RECORD;
  v_lot JSONB;
  v_existing_count INTEGER;
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_b2b_user() THEN
    RAISE EXCEPTION 'Unauthorized: manufacturer session required';
  END IF;

  IF p_approver_role NOT IN ('QA Inspector', 'Supervisor') THEN
    RAISE EXCEPTION 'Forbidden: only active QA Inspector or Supervisor can release batches';
  END IF;

  SELECT * INTO v_batch FROM public.production_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Production batch % not found', p_batch_id;
  END IF;

  IF v_batch.owner_id IS NOT NULL AND v_batch.owner_id <> v_uid AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: organization isolation check failed';
  END IF;

  IF v_batch.released_at IS NOT NULL OR v_batch.status = 'COMPLETED' THEN
    RAISE EXCEPTION 'Duplicate release prevented: batch % is already released', p_batch_id;
  END IF;

  SELECT COUNT(*) INTO v_existing_count FROM public.finished_inventory_lots WHERE batch_id = p_batch_id;
  IF v_existing_count > 0 THEN
    RAISE EXCEPTION 'Duplicate stock creation prevented for batch %', p_batch_id;
  END IF;

  FOR v_lot IN SELECT * FROM jsonb_array_elements(p_lots)
  LOOP
    INSERT INTO public.finished_inventory_lots (
      id, owner_id, batch_id, product_id, product_name, jar_size, jar_grams,
      accepted_jars, reserved_jars, sold_jars, selling_price,
      manufacturing_date, expiry_date, batch_code, label_version,
      storage_instructions, shelf_life_label, released_at, released_by,
      published_to_shop, status, status_reason
    ) VALUES (
      COALESCE(v_lot->>'id', p_batch_id || '-' || (v_lot->>'jarSize')),
      v_uid,
      p_batch_id,
      COALESCE(v_lot->>'productId', v_batch.product_id, 'prod-avakaya'),
      COALESCE(v_lot->>'productName', v_batch.product_name),
      v_lot->>'jarSize',
      (v_lot->>'jarGrams')::INTEGER,
      (v_lot->>'acceptedJars')::INTEGER,
      0,
      0,
      COALESCE((v_lot->>'sellingPrice')::INTEGER, 249),
      p_manufacturing_date,
      p_expiry_date,
      COALESCE(v_lot->>'batchCode', p_batch_id),
      COALESCE(v_lot->>'labelVersion', ''),
      COALESCE(v_lot->>'storageInstructions', ''),
      COALESCE(v_lot->>'shelfLifeLabel', ''),
      now(),
      p_approver_name,
      false,
      'Released',
      p_reason
    );
  END LOOP;

  UPDATE public.production_batches
  SET
    status = 'COMPLETED',
    manufacturing_date = p_manufacturing_date,
    expiry_date = p_expiry_date,
    released_at = now(),
    released_by = p_approver_name,
    updated_at = now()
  WHERE id = p_batch_id;

  INSERT INTO public.batch_timeline_events (
    id, batch_id, owner_id, event_type, actor_name, actor_role, previous_value, new_value, reason
  ) VALUES (
    'evt-' || replace(gen_random_uuid()::text, '-', ''),
    p_batch_id,
    v_uid,
    'BATCH_RELEASED',
    p_approver_name,
    p_approver_role,
    v_batch.status,
    'COMPLETED',
    p_reason
  );

  RETURN jsonb_build_object('ok', true, 'batchId', p_batch_id, 'releasedAt', now());
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_batch_to_shop(
  p_batch_id TEXT,
  p_actor_name TEXT,
  p_actor_role TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_batch RECORD;
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_b2b_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_actor_role NOT IN ('QA Inspector', 'Supervisor') THEN
    RAISE EXCEPTION 'Forbidden: QA Inspector or Supervisor approval required to publish to Customer Shop';
  END IF;

  SELECT * INTO v_batch FROM public.production_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND OR v_batch.status <> 'COMPLETED' OR v_batch.released_at IS NULL THEN
    RAISE EXCEPTION 'Batch % must be approved and released before publishing to Customer Shop', p_batch_id;
  END IF;

  IF v_batch.expiry_date IS NOT NULL AND v_batch.expiry_date <= CURRENT_DATE THEN
    RAISE EXCEPTION 'Expired batch % cannot be published to Customer Shop', p_batch_id;
  END IF;

  UPDATE public.finished_inventory_lots
  SET
    published_to_shop = true,
    published_at = COALESCE(published_at, now()),
    status = 'Published',
    updated_at = now()
  WHERE batch_id = p_batch_id
    AND status IN ('Released', 'Published');

  UPDATE public.production_batches
  SET published_to_shop = true, updated_at = now()
  WHERE id = p_batch_id;

  INSERT INTO public.batch_timeline_events (
    id, batch_id, owner_id, event_type, actor_name, actor_role, previous_value, new_value, reason
  ) VALUES (
    'evt-' || replace(gen_random_uuid()::text, '-', ''),
    p_batch_id,
    v_uid,
    'SHOP_PUBLISHED',
    p_actor_name,
    p_actor_role,
    'Released',
    'Published',
    'Released batch inventory made available in Customer Shop'
  );

  RETURN jsonb_build_object('ok', true, 'batchId', p_batch_id, 'published', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_shop_inventory_fefo(
  p_product_id TEXT,
  p_jar_size TEXT,
  p_quantity INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining INTEGER := p_quantity;
  v_lot RECORD;
  v_available INTEGER;
  v_take INTEGER;
  v_deductions JSONB := '[]'::jsonb;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Order quantity must be positive';
  END IF;

  FOR v_lot IN
    SELECT *
    FROM public.finished_inventory_lots
    WHERE product_id = p_product_id
      AND jar_size = p_jar_size
      AND status = 'Published'
      AND published_to_shop = true
      AND expiry_date > CURRENT_DATE
      AND accepted_jars > (reserved_jars + sold_jars)
    ORDER BY expiry_date ASC, released_at ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remaining <= 0;
    v_available := v_lot.accepted_jars - v_lot.reserved_jars - v_lot.sold_jars;
    v_take := LEAST(v_available, v_remaining);
    IF v_take > 0 THEN
      UPDATE public.finished_inventory_lots
      SET sold_jars = sold_jars + v_take, updated_at = now()
      WHERE id = v_lot.id;
      v_remaining := v_remaining - v_take;
      v_deductions := v_deductions || jsonb_build_object(
        'lotId', v_lot.id,
        'batchId', v_lot.batch_id,
        'deductedJars', v_take,
        'expiryDate', v_lot.expiry_date
      );
    END IF;
  END LOOP;

  IF v_remaining > 0 THEN
    RAISE EXCEPTION 'Insufficient released FEFO inventory for % (%): short by % jars', p_product_id, p_jar_size, v_remaining;
  END IF;

  RETURN jsonb_build_object('ok', true, 'deductions', v_deductions);
END;
$$;
