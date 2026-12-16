import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  calculatePreservationDuration,
  compareBatchesFifo,
  computeExpectedReleaseDate,
  computeFifoQueueRanks,
  computePreservationDashboardSummary,
  formatPreservationBatchCode,
  mapFifoStatusToLegacyMaturationStatus,
  normalizeFifoStatus,
  normalizeIsoDate,
  roundKg,
  type BatchAllocationRecord,
  type PreservationBatchRecord,
  type PreservationDashboardSummary,
  type PreservationDurationMetrics,
  type PreservationFifoStatus,
} from './newFifoBatchAllocationRules';
import {
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';

export interface EnrichedPreservationBatch extends PreservationBatchRecord {
  duration: PreservationDurationMetrics;
  fifoQueueRank: number | null;
  allocations: BatchAllocationRecord[];
}

export interface PreservationDashboardResponse {
  ok: true;
  batches: EnrichedPreservationBatch[];
  pendingProductionBatches: any[];
  allocations: BatchAllocationRecord[];
  summary: PreservationDashboardSummary;
  catalogProducts: Array<{ id: string; name: string }>;
}

function mapPreservationRow(row: any): PreservationBatchRecord {
  const originalQty = roundKg(Number(row.original_quantity_kg ?? row.quantity_kg ?? 0));
  const allocatedQty = roundKg(Number(row.allocated_quantity_kg ?? 0));
  const availableQty =
    row.available_quantity_kg != null
      ? roundKg(Number(row.available_quantity_kg))
      : roundKg(Math.max(0, originalQty - allocatedQty));
  const startDate = normalizeIsoDate(row.preservation_start_date || row.start_date || row.created_at);
  const durationDays = Math.max(1, Math.round(Number(row.preservation_duration_days ?? row.duration_days ?? 14)));
  const expectedReleaseDate = row.expected_release_date
    ? normalizeIsoDate(row.expected_release_date)
    : computeExpectedReleaseDate(startDate, durationDays);
  const fifoStatus = normalizeFifoStatus(
    row.fifo_status,
    row.maturation_status,
    availableQty,
    allocatedQty
  );

  return {
    id: String(row.id),
    batchCode: String(
      row.batch_code || formatPreservationBatchCode(String(row.product_name || 'Pickle'), startDate, Number(row.batch_sequence ?? 1))
    ),
    batchSequence: Number(row.batch_sequence ?? 1),
    manufacturerId: String(row.manufacturer_id ?? ''),
    productionBatchId: row.production_batch_id ? String(row.production_batch_id) : null,
    productId: String(row.product_id ?? ''),
    productName: String(row.product_name ?? 'Pickle Batch'),
    recipeVersion: String(row.recipe_version ?? 'v1.0'),
    storageLocation: String(row.storage_location ?? 'Curing Room'),
    processDetails: String(row.process_details ?? ''),
    remarks: String(row.remarks ?? ''),
    preservationStartDate: startDate,
    expectedReleaseDate,
    actualReleaseDate: row.actual_release_date ? normalizeIsoDate(row.actual_release_date) : null,
    releasedAt: row.released_at ? String(row.released_at) : null,
    preservationDurationDays: durationDays,
    originalQuantityKg: originalQty,
    allocatedQuantityKg: allocatedQty,
    availableQuantityKg: availableQty,
    unitLabel: String(row.unit_label ?? 'kg'),
    fifoStatus,
    maturationStatus: String(row.maturation_status || mapFifoStatusToLegacyMaturationStatus(fifoStatus)),
    holdOrCancelReason: String(row.hold_or_cancel_reason ?? ''),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapAllocationRow(row: any): BatchAllocationRecord {
  return {
    id: String(row.id),
    orderId: String(row.order_id ?? ''),
    orderNumber: String(row.order_number ?? row.order_id ?? ''),
    manufacturerId: row.manufacturer_id ? String(row.manufacturer_id) : null,
    preservationRecordId: String(row.preservation_record_id ?? ''),
    batchCode: String(row.batch_code ?? ''),
    productionBatchId: row.production_batch_id ? String(row.production_batch_id) : null,
    productId: String(row.product_id ?? ''),
    productName: String(row.product_name ?? ''),
    preservationStartDate: normalizeIsoDate(row.preservation_start_date),
    allocatedQuantityKg: roundKg(Number(row.allocated_quantity_kg ?? 0)),
    unit: String(row.unit ?? 'kg'),
    allocationStatus: (['ALLOCATED', 'DISPATCHED', 'RESTORED', 'CANCELLED'].includes(
      String(row.allocation_status ?? '').toUpperCase()
    )
      ? String(row.allocation_status).toUpperCase()
      : 'ALLOCATED') as BatchAllocationRecord['allocationStatus'],
    dispatchReference: String(row.dispatch_reference ?? ''),
    allocatedAt: String(row.allocated_at ?? row.created_at ?? new Date().toISOString()),
    dispatchedAt: row.dispatched_at ? String(row.dispatched_at) : null,
    restoredAt: row.restored_at ? String(row.restored_at) : null,
  };
}

function enrichBatch(
  batch: PreservationBatchRecord,
  rankMap: Map<string, number>,
  allocations: BatchAllocationRecord[]
): EnrichedPreservationBatch {
  return {
    ...batch,
    duration: calculatePreservationDuration({
      preservationStartDate: batch.preservationStartDate,
      expectedReleaseDate: batch.expectedReleaseDate,
      actualReleaseDate: batch.actualReleaseDate,
      configuredDurationDays: batch.preservationDurationDays,
      fifoStatus: batch.fifoStatus,
    }),
    fifoQueueRank: rankMap.get(batch.id) ?? null,
    allocations: allocations.filter((a) => a.preservationRecordId === batch.id),
  };
}

export async function fetchPreservationDashboardApi(): Promise<PreservationDashboardResponse> {
  const res = await invokeSupabaseEdgeFunction<PreservationDashboardResponse>('new-preservation', {
    action: 'list_batches',
  });
  if (res.ok && res.data) {
    return res.data;
  }

  if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      throw new Error('Please sign in as an approved Manufacturer to manage preservation batches.');
    }

    const [presRes, allocRes, prodRes] = await Promise.all([
      supabase
        .from('new_preservation_records')
        .select('*')
        .eq('manufacturer_id', userId)
        .order('preservation_start_date', { ascending: true }),
      supabase
        .from('new_batch_allocations')
        .select('*')
        .eq('manufacturer_id', userId)
        .order('allocated_at', { ascending: false })
        .limit(200),
      supabase.from('customer_products').select('id, name').order('name', { ascending: true }),
    ]);

    if (presRes.error) {
      throw new Error(presRes.error.message || 'Unable to load preservation records.');
    }

    const rawBatches = (presRes.data ?? []).map(mapPreservationRow).sort(compareBatchesFifo);
    const allocations = (allocRes.data ?? []).map(mapAllocationRow);
    const rankMap = computeFifoQueueRanks(rawBatches);
    const enriched = rawBatches.map((b) => enrichBatch(b, rankMap, allocations));
    const summary = computePreservationDashboardSummary(rawBatches);
    const catalogProducts = (prodRes.data ?? []).map((p: any) => ({
      id: String(p.id),
      name: String(p.name),
    }));

    return {
      ok: true,
      batches: enriched,
      pendingProductionBatches: [],
      allocations,
      summary,
      catalogProducts,
    };
  }

  throw new Error(
    res.error || 'Please sign in as an approved Manufacturer to manage preservation batches.'
  );
}

export async function createPreservationBatchApi(payload: {
  productionBatchId?: string | null;
  productId?: string;
  productName: string;
  recipeVersion?: string;
  quantityKg: number;
  preservationStartDate?: string;
  durationDays: number;
  storageLocation: string;
  processDetails: string;
  remarks?: string;
}): Promise<{ ok: true; batch: EnrichedPreservationBatch }> {
  const res = await invokeSupabaseEdgeFunction<{ ok: true; batch: EnrichedPreservationBatch }>(
    'new-preservation',
    { action: 'create_batch', ...(payload as unknown as Record<string, any>) }
  );
  if (res.ok && res.data) {
    return res.data;
  }

  if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      throw new Error('Please sign in as an approved Manufacturer to create preservation batches.');
    }

    const startDate = normalizeIsoDate(payload.preservationStartDate || new Date());
    const durationDays = Math.max(1, Math.round(Number(payload.durationDays) || 14));
    const expectedReleaseDate = computeExpectedReleaseDate(startDate, durationDays);
    const qtyKg = roundKg(Number(payload.quantityKg));
    if (!Number.isFinite(qtyKg) || qtyKg <= 0) {
      throw new Error('Quantity (kg) must be greater than 0.');
    }

    const { count } = await supabase
      .from('new_preservation_records')
      .select('id', { count: 'exact', head: true })
      .eq('manufacturer_id', userId);
    const seq = (count ?? 0) + 1;
    const batchCode = formatPreservationBatchCode(payload.productName, startDate, seq);

    const { data: created, error } = await supabase
      .from('new_preservation_records')
      .insert({
        manufacturer_id: userId,
        production_batch_id: payload.productionBatchId ?? null,
        product_id: payload.productId ?? '',
        product_name: payload.productName.trim(),
        recipe_version: payload.recipeVersion?.trim() || 'v1.0',
        batch_code: batchCode,
        batch_sequence: seq,
        preservation_start_date: startDate,
        expected_release_date: expectedReleaseDate,
        preservation_duration_days: durationDays,
        original_quantity_kg: qtyKg,
        allocated_quantity_kg: 0,
        available_quantity_kg: qtyKg,
        unit_label: 'kg',
        storage_location: payload.storageLocation.trim(),
        process_details: payload.processDetails.trim(),
        remarks: payload.remarks?.trim() || '',
        fifo_status: 'PRESERVING',
        maturation_status: 'In Progress',
      })
      .select('*')
      .single();

    if (error || !created) {
      throw new Error(error?.message || 'Unable to create preservation batch.');
    }

    const mapped = mapPreservationRow(created);
    return {
      ok: true,
      batch: enrichBatch(mapped, new Map(), []),
    };
  }

  throw new Error(res.error || 'Unable to create preservation batch.');
}

export async function updatePreservationBatchStatusApi(
  recordId: string,
  payload: {
    fifoStatus: PreservationFifoStatus;
    approvedQuantityKg?: number;
    reason?: string;
  }
): Promise<{ ok: true; batch: EnrichedPreservationBatch }> {
  const res = await invokeSupabaseEdgeFunction<{ ok: true; batch: EnrichedPreservationBatch }>(
    'new-preservation',
    { action: 'update_status', recordId, ...payload }
  );
  if (res.ok && res.data) {
    return res.data;
  }

  if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) {
      throw new Error('Please sign in as an approved Manufacturer.');
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('new_preservation_records')
      .select('*')
      .eq('id', recordId)
      .eq('manufacturer_id', userId)
      .maybeSingle();

    if (fetchErr || !existing) {
      throw new Error(fetchErr?.message || 'Preservation batch not found.');
    }

    const nowIso = new Date().toISOString();
    const updateBody: Record<string, any> = {
      fifo_status: payload.fifoStatus,
      maturation_status: mapFifoStatusToLegacyMaturationStatus(payload.fifoStatus),
      updated_at: nowIso,
    };
    if (payload.reason != null) {
      updateBody.hold_or_cancel_reason = payload.reason.trim();
    }
    if (payload.fifoStatus === 'RELEASED') {
      updateBody.actual_release_date = nowIso.slice(0, 10);
      updateBody.released_at = nowIso;
      if (payload.approvedQuantityKg != null && Number(payload.approvedQuantityKg) > 0) {
        const approved = roundKg(Number(payload.approvedQuantityKg));
        const alloc = roundKg(Number(existing.allocated_quantity_kg ?? 0));
        updateBody.original_quantity_kg = approved;
        updateBody.available_quantity_kg = roundKg(Math.max(0, approved - alloc));
      }
    }

    const { data: updated, error: updErr } = await supabase
      .from('new_preservation_records')
      .update(updateBody)
      .eq('id', recordId)
      .eq('manufacturer_id', userId)
      .select('*')
      .single();

    if (updErr || !updated) {
      throw new Error(updErr?.message || 'Unable to update preservation status.');
    }

    const mapped = mapPreservationRow(updated);
    const rankMap = computeFifoQueueRanks([mapped]);
    return { ok: true, batch: enrichBatch(mapped, rankMap, []) };
  }

  throw new Error(res.error || 'Unable to update preservation status.');
}

export async function fetchBatchAllocationHistoryApi(filters?: {
  orderId?: string;
  batchCode?: string;
}): Promise<BatchAllocationRecord[]> {
  const res = await invokeSupabaseEdgeFunction<{ ok: true; allocations: BatchAllocationRecord[] }>(
    'new-preservation',
    {
      action: 'allocations',
      orderId: filters?.orderId,
      batchCode: filters?.batchCode,
    }
  );
  if (res.ok && Array.isArray(res.data?.allocations)) {
    return res.data.allocations;
  }

  if (isEdgeFunctionUnavailable(res) && supabase && isSupabaseConfigured()) {
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;
    if (!userId) return [];

    let query = supabase
      .from('new_batch_allocations')
      .select('*')
      .eq('manufacturer_id', userId)
      .order('allocated_at', { ascending: false })
      .limit(200);
    if (filters?.orderId) query = query.eq('order_id', filters.orderId);
    if (filters?.batchCode) query = query.eq('batch_code', filters.batchCode);

    const { data, error } = await query;
    if (error) throw new Error(error.message || 'Unable to load batch allocation history.');
    return (data ?? []).map(mapAllocationRow);
  }

  throw new Error(res.error || 'Unable to load batch allocation history.');
}
