import {
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  requireApprovedManufacturerOrAdmin,
} from "../_shared/newSupabaseAuth.ts";

type FifoBatchStatus =
  | "PRESERVING"
  | "READY_FOR_RELEASE"
  | "RELEASED"
  | "EXHAUSTED"
  | "ON_HOLD"
  | "CANCELLED";

function roundKg(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function normalizeIsoDate(raw: unknown): string {
  if (!raw) return new Date().toISOString().split("T")[0];
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) return new Date().toISOString().split("T")[0];
  return d.toISOString().split("T")[0];
}

function addDaysIso(startIso: string, days: number): string {
  const d = new Date(`${startIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(1, Math.round(days)));
  return d.toISOString().split("T")[0];
}

function diffDays(aIso: string, bIso: string): number {
  const a = new Date(`${aIso}T00:00:00Z`).getTime();
  const b = new Date(`${bIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

function formatBatchCode(productName: string, startIso: string, seq: number): string {
  const prefix =
    productName
      .replace(/[^A-Za-z]/g, "")
      .toUpperCase()
      .slice(0, 3)
      .padEnd(3, "X") || "PCK";
  const yyyymmdd = startIso.replace(/-/g, "");
  return `${prefix}-${yyyymmdd}-${String(seq).padStart(3, "0")}`;
}

function normalizeFifoStatus(
  rawFifo?: unknown,
  legacyMat?: unknown,
  availKg?: number,
  allocatedKg?: number
): FifoBatchStatus {
  const s = String(rawFifo ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (["PRESERVING", "READY_FOR_RELEASE", "RELEASED", "EXHAUSTED", "ON_HOLD", "CANCELLED"].includes(s)) {
    if (s === "RELEASED" && availKg !== undefined && availKg <= 0 && (allocatedKg ?? 0) > 0) {
      return "EXHAUSTED";
    }
    return s as FifoBatchStatus;
  }
  const leg = String(legacyMat ?? "").trim().toLowerCase();
  if (leg.includes("release") || leg.includes("complete")) {
    return availKg !== undefined && availKg <= 0 && (allocatedKg ?? 0) > 0 ? "EXHAUSTED" : "RELEASED";
  }
  if (leg.includes("ready")) return "READY_FOR_RELEASE";
  if (leg.includes("hold")) return "ON_HOLD";
  if (leg.includes("cancel")) return "CANCELLED";
  return "PRESERVING";
}

function mapFifoToLegacy(status: FifoBatchStatus): string {
  switch (status) {
    case "RELEASED":
    case "EXHAUSTED":
      return "Released";
    case "READY_FOR_RELEASE":
      return "Ready for Release";
    case "ON_HOLD":
      return "On Hold";
    case "CANCELLED":
      return "Cancelled";
    default:
      return "In Progress";
  }
}

function calculateDuration(b: {
  preservationStartDate: string;
  expectedReleaseDate: string;
  actualReleaseDate: string | null;
  configuredDurationDays?: number;
  fifoStatus: FifoBatchStatus;
}) {
  const todayIso = normalizeIsoDate(new Date());
  const totalPreservationDays = Math.max(
    1,
    b.configuredDurationDays && b.configuredDurationDays > 0
      ? b.configuredDurationDays
      : diffDays(b.preservationStartDate, b.expectedReleaseDate)
  );
  const endRef = b.actualReleaseDate || todayIso;
  const elapsedDays = Math.max(0, diffDays(b.preservationStartDate, endRef));
  const remainingDays = Math.max(0, diffDays(todayIso, b.expectedReleaseDate));
  const progressPct =
    b.fifoStatus === "RELEASED" || b.fifoStatus === "EXHAUSTED"
      ? 100
      : Math.min(100, Math.round((elapsedDays / totalPreservationDays) * 100));
  return {
    totalPreservationDays,
    elapsedDays,
    remainingDays,
    progressPct,
    isMature: todayIso >= b.expectedReleaseDate || b.fifoStatus === "RELEASED" || b.fifoStatus === "EXHAUSTED",
  };
}

function mapPreservationRow(row: any) {
  const startIso = normalizeIsoDate(row.preservation_start_date ?? row.created_at);
  const dur = Number(row.preservation_duration_days ?? 0);
  const expectedIso = row.expected_completion_date
    ? normalizeIsoDate(row.expected_completion_date)
    : addDaysIso(startIso, dur > 0 ? dur : 14);
  const originalKg = roundKg(Math.max(0, Number(row.original_quantity_kg ?? row.actual_quantity_kg ?? 0)));
  const allocatedKg = roundKg(Math.max(0, Number(row.allocated_quantity_kg ?? 0)));
  const hasAvail = row.available_quantity_kg !== null && row.available_quantity_kg !== undefined;
  const availableKg = roundKg(
    Math.max(0, hasAvail ? Number(row.available_quantity_kg) : Math.max(0, originalKg - allocatedKg))
  );
  const fifoStatus = normalizeFifoStatus(row.fifo_status, row.maturation_status, availableKg, allocatedKg);
  const seq = Math.max(1, Number(row.batch_sequence ?? 1));
  const productName = String(row.product_name ?? "Pickle Batch");
  const batchCode =
    row.preservation_batch_code && String(row.preservation_batch_code).trim()
      ? String(row.preservation_batch_code).trim()
      : formatBatchCode(productName, startIso, seq);
  const actualReleaseDate = row.actual_release_date
    ? normalizeIsoDate(row.actual_release_date)
    : fifoStatus === "RELEASED" || fifoStatus === "EXHAUSTED"
    ? normalizeIsoDate(row.released_at ?? row.updated_at ?? startIso)
    : null;

  return {
    id: String(row.id),
    batchCode,
    batchSequence: seq,
    manufacturerId: String(row.manufacturer_id ?? ""),
    productionBatchId: row.batch_id ? String(row.batch_id) : null,
    productId: String(row.product_id ?? ""),
    productName,
    recipeVersion: String(row.recipe_version ?? "1.0"),
    storageLocation: String(row.storage_location ?? "Traditional Oil Seal Vat #3"),
    processDetails: String(row.process_details ?? "Ceramic Barni Oil Immersion Curing"),
    remarks: String(row.remarks ?? ""),
    preservationStartDate: startIso,
    expectedReleaseDate: expectedIso,
    actualReleaseDate,
    releasedAt: row.released_at ? String(row.released_at) : null,
    preservationDurationDays: dur > 0 ? Math.round(dur) : Math.max(1, diffDays(startIso, expectedIso)),
    originalQuantityKg: originalKg,
    allocatedQuantityKg: allocatedKg,
    availableQuantityKg: availableKg,
    unitLabel: String(row.unit_label ?? "kg"),
    fifoStatus,
    maturationStatus: String(row.maturation_status ?? mapFifoToLegacy(fifoStatus)),
    holdOrCancelReason: String(row.hold_or_cancel_reason ?? ""),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
  };
}

function mapAllocationRow(row: any) {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    orderNumber: String(row.order_number || row.order_id),
    preservationRecordId: String(row.preservation_record_id),
    batchCode: String(row.preservation_batch_code || row.preservation_record_id),
    productionBatchId: row.production_batch_id ? String(row.production_batch_id) : null,
    productId: String(row.product_id ?? ""),
    productName: String(row.product_name ?? "Pickle"),
    preservationStartDate: normalizeIsoDate(row.preservation_start_date ?? row.allocated_at),
    allocatedQuantityKg: roundKg(Number(row.allocated_quantity_kg ?? 0)),
    unit: String(row.unit ?? "kg"),
    allocationStatus: String(row.allocation_status ?? "ALLOCATED").toUpperCase(),
    dispatchReference: String(row.dispatch_reference ?? ""),
    allocatedAt: String(row.allocated_at ?? ""),
    dispatchedAt: row.dispatched_at ? String(row.dispatched_at) : null,
    restoredAt: row.restored_at ? String(row.restored_at) : null,
  };
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireApprovedManufacturerOrAdmin(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user, actor } = auth;
  const callerId = user.id;
  const body = await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? "list_batches").trim().toLowerCase();

  try {
    // 1. List Preservation Batches + FIFO Queue Ranks + Summary
    if (action === "list_batches") {
      const [presRes, prodBatchRes, allocRes, productsRes] = await Promise.all([
        supabaseAdmin
          .from("new_preservation_records")
          .select("*")
          .eq("manufacturer_id", callerId)
          .order("preservation_start_date", { ascending: true })
          .order("created_at", { ascending: true }),
        supabaseAdmin
          .from("production_batches")
          .select("*")
          .eq("owner_id", callerId)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_batch_allocations")
          .select("*")
          .eq("manufacturer_id", callerId)
          .order("allocated_at", { ascending: false })
          .limit(200),
        supabaseAdmin.from("customer_products").select("id, name").order("name", { ascending: true }),
      ]);

      const records = (presRes.error ? [] : presRes.data ?? [])
        .map(mapPreservationRow)
        .sort(
          (a: any, b: any) =>
            a.preservationStartDate.localeCompare(b.preservationStartDate) ||
            a.batchSequence - b.batchSequence
        );

      const allocations = (allocRes.error ? [] : allocRes.data ?? []).map(mapAllocationRow);

      // Compute FIFO queue rank per product for RELEASED batches with available stock
      const rankById = new Map<string, number>();
      const perProductCounter = new Map<string, number>();
      for (const b of records) {
        if (b.fifoStatus === "RELEASED" && b.availableQuantityKg > 0) {
          const key = (b.productId || b.productName).toLowerCase();
          const nextRank = (perProductCounter.get(key) ?? 0) + 1;
          perProductCounter.set(key, nextRank);
          rankById.set(b.id, nextRank);
        }
      }

      const allocsByRecord = new Map<string, any[]>();
      for (const a of allocations) {
        const list = allocsByRecord.get(a.preservationRecordId) ?? [];
        list.push(a);
        allocsByRecord.set(a.preservationRecordId, list);
      }

      const enrichedBatches = records.map((b: any) => ({
        ...b,
        duration: calculateDuration(b),
        fifoQueueRank: rankById.get(b.id) ?? null,
        allocations: allocsByRecord.get(b.id) ?? [],
      }));

      const linkedProdIds = new Set(records.map((r: any) => r.productionBatchId).filter(Boolean));
      const pendingProductionBatches = (prodBatchRes.error ? [] : prodBatchRes.data ?? []).filter(
        (b: any) => !linkedProdIds.has(String(b.id))
      );

      const summary = {
        totalBatches: records.length,
        preservingCount: records.filter((b: any) => b.fifoStatus === "PRESERVING").length,
        readyForReleaseCount: records.filter((b: any) => b.fifoStatus === "READY_FOR_RELEASE").length,
        releasedCount: records.filter((b: any) => b.fifoStatus === "RELEASED").length,
        exhaustedCount: records.filter((b: any) => b.fifoStatus === "EXHAUSTED").length,
        onHoldCount: records.filter((b: any) => b.fifoStatus === "ON_HOLD").length,
        totalAvailableKg: roundKg(
          records
            .filter((b: any) => b.fifoStatus === "RELEASED")
            .reduce((s: number, b: any) => s + b.availableQuantityKg, 0)
        ),
        totalAllocatedKg: roundKg(records.reduce((s: number, b: any) => s + b.allocatedQuantityKg, 0)),
      };

      return jsonResponse({
        ok: true,
        batches: enrichedBatches,
        pendingProductionBatches,
        allocations,
        summary,
        catalogProducts: (productsRes.error ? [] : productsRes.data ?? []).map((p: any) => ({
          id: String(p.id),
          name: String(p.name),
        })),
      });
    }

    // 2. Create Preservation Batch
    if (action === "create_batch") {
      const productionBatchId = body.productionBatchId ? String(body.productionBatchId).trim() : null;
      const productIdInput = typeof body.productId === "string" ? body.productId.trim() : "";
      const productNameInput = typeof body.productName === "string" ? body.productName.trim() : "";
      const recipeVersion =
        typeof body.recipeVersion === "string" && body.recipeVersion.trim()
          ? body.recipeVersion.trim()
          : "1.0";
      const quantityKg = roundKg(Number(body.quantityKg ?? 0));
      const durationDays = Math.max(1, Math.min(365, Math.round(Number(body.durationDays ?? 14))));
      const startDateIso = normalizeIsoDate(body.preservationStartDate || new Date());
      const expectedDateIso = addDaysIso(startDateIso, durationDays);
      const storageLocation =
        typeof body.storageLocation === "string" && body.storageLocation.trim()
          ? body.storageLocation.trim()
          : "Traditional Oil Seal Vat #3";
      const processDetails =
        typeof body.processDetails === "string" && body.processDetails.trim()
          ? body.processDetails.trim()
          : `Ceramic Barni Oil Immersion Curing (${durationDays} days)`;
      const remarks = typeof body.remarks === "string" ? body.remarks.trim() : "";

      if (!productNameInput) return jsonResponse({ ok: false, error: "Pickle product name is required." }, 400);
      if (!Number.isFinite(quantityKg) || quantityKg <= 0 || quantityKg > 100000) {
        return jsonResponse({ ok: false, error: "Quantity must be between 0.001 and 100,000 kg." }, 400);
      }

      let resolvedProductId = productIdInput;
      if (productionBatchId) {
        const { data: pb } = await supabaseAdmin
          .from("production_batches")
          .select("id, owner_id, product_id")
          .eq("id", productionBatchId)
          .maybeSingle();
        if (!pb || (String(pb.owner_id) !== callerId && !actor.isSuperAdmin)) {
          return jsonResponse({ ok: false, error: "Production batch not found for your account." }, 404);
        }
        if (!resolvedProductId && pb.product_id) resolvedProductId = String(pb.product_id);
      }
      if (!resolvedProductId) {
        const { data: cat } = await supabaseAdmin
          .from("customer_products")
          .select("id")
          .ilike("name", productNameInput)
          .limit(1)
          .maybeSingle();
        if (cat?.id) resolvedProductId = String(cat.id);
      }

      let batchCode = "";
      let batchSequence = 1;
      const rpcRes = await supabaseAdmin.rpc("new_generate_preservation_batch_code", {
        p_product_name: productNameInput,
        p_start_date: startDateIso,
      });
      if (!rpcRes.error && rpcRes.data && typeof rpcRes.data === "object") {
        batchCode = String((rpcRes.data as any).batch_code ?? "").trim();
        batchSequence = Number((rpcRes.data as any).batch_sequence ?? 1);
      }
      if (!batchCode) {
        const { data: maxRow } = await supabaseAdmin
          .from("new_preservation_records")
          .select("batch_sequence")
          .order("batch_sequence", { ascending: false })
          .limit(1)
          .maybeSingle();
        batchSequence = (Number(maxRow?.batch_sequence ?? 0) || 0) + 1;
        batchCode = formatBatchCode(productNameInput, startDateIso, batchSequence);
      }

      const recordId = `PRES-${batchSequence}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
      const nowIso = new Date().toISOString();

      const fullPayload: Record<string, any> = {
        id: recordId,
        manufacturer_id: callerId,
        batch_id: productionBatchId,
        preservation_batch_code: batchCode,
        batch_sequence: batchSequence,
        product_id: resolvedProductId || null,
        product_name: productNameInput,
        recipe_version: recipeVersion,
        actual_quantity_kg: quantityKg,
        original_quantity_kg: quantityKg,
        allocated_quantity_kg: 0,
        available_quantity_kg: quantityKg,
        unit_label: "kg",
        storage_location: storageLocation,
        process_details: processDetails,
        remarks,
        preservation_start_date: startDateIso,
        expected_completion_date: expectedDateIso,
        preservation_duration_days: durationDays,
        actual_release_date: null,
        released_at: null,
        fifo_status: "PRESERVING",
        maturation_status: "In Progress",
        hold_or_cancel_reason: "",
        created_at: nowIso,
        updated_at: nowIso,
      };

      const { data: ins, error: insErr } = await supabaseAdmin
        .from("new_preservation_records")
        .insert(fullPayload)
        .select("*")
        .maybeSingle();

      if (insErr) {
        return jsonResponse({ ok: false, error: insErr.message }, 500);
      }

      if (productionBatchId) {
        await supabaseAdmin
          .from("production_batches")
          .update({ status: "PRESERVING", updated_at: nowIso })
          .eq("id", productionBatchId)
          .eq("owner_id", callerId);
      }

      const mapped = mapPreservationRow(ins || fullPayload);
      return jsonResponse(
        {
          ok: true,
          batch: { ...mapped, duration: calculateDuration(mapped), fifoQueueRank: null, allocations: [] },
        },
        201
      );
    }

    // 3. Update Batch Status / Release
    if (action === "update_status") {
      const recordId = String(body.recordId ?? "").trim();
      if (!recordId) return jsonResponse({ ok: false, error: "recordId is required." }, 400);

      const { data: existing, error: fetchErr } = await supabaseAdmin
        .from("new_preservation_records")
        .select("*")
        .eq("id", recordId)
        .maybeSingle();
      if (fetchErr || !existing) return jsonResponse({ ok: false, error: "Preservation batch not found." }, 404);
      if (!actor.isSuperAdmin && String(existing.manufacturer_id) !== callerId) {
        return jsonResponse({ ok: false, error: "You can only manage your own preservation batches." }, 403);
      }

      const rawTarget = String(body.fifoStatus ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
      if (!["PRESERVING", "READY_FOR_RELEASE", "RELEASED", "EXHAUSTED", "ON_HOLD", "CANCELLED"].includes(rawTarget)) {
        return jsonResponse({ ok: false, error: `Invalid fifoStatus: ${String(body.fifoStatus ?? "")}` }, 400);
      }
      const targetStatus = rawTarget as FifoBatchStatus;
      const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
      const current = mapPreservationRow(existing);

      if (current.fifoStatus === "CANCELLED" && targetStatus !== "CANCELLED") {
        return jsonResponse({ ok: false, error: "A cancelled batch cannot be reactivated." }, 400);
      }
      if (targetStatus === "CANCELLED" && current.allocatedQuantityKg > 0) {
        return jsonResponse(
          { ok: false, error: "Cannot cancel a batch with allocated orders. Put it On Hold instead." },
          400
        );
      }

      const nowIso = new Date().toISOString();
      const todayIso = normalizeIsoDate(nowIso);
      const patch: Record<string, any> = {
        fifo_status: targetStatus,
        maturation_status: mapFifoToLegacy(targetStatus),
        updated_at: nowIso,
      };
      if (reason) patch.hold_or_cancel_reason = reason;

      if (targetStatus === "RELEASED") {
        const approvedKg =
          body.approvedQuantityKg !== undefined && Number(body.approvedQuantityKg) > 0
            ? roundKg(Number(body.approvedQuantityKg))
            : current.originalQuantityKg;
        if (approvedKg < current.allocatedQuantityKg) {
          return jsonResponse(
            { ok: false, error: "Approved quantity cannot be less than already allocated quantity." },
            400
          );
        }
        const availKg = roundKg(Math.max(0, approvedKg - current.allocatedQuantityKg));
        patch.original_quantity_kg = approvedKg;
        patch.available_quantity_kg = availKg;
        patch.actual_release_date = current.actualReleaseDate ?? todayIso;
        patch.released_at = current.releasedAt ?? nowIso;
        patch.fifo_status = availKg <= 0 ? "EXHAUSTED" : "RELEASED";
      } else if (targetStatus === "CANCELLED") {
        patch.available_quantity_kg = 0;
      }

      const { data: updated, error: updErr } = await supabaseAdmin
        .from("new_preservation_records")
        .update(patch)
        .eq("id", recordId)
        .select("*")
        .maybeSingle();
      if (updErr) return jsonResponse({ ok: false, error: updErr.message }, 500);

      if (current.productionBatchId) {
        if (targetStatus === "READY_FOR_RELEASE") {
          await supabaseAdmin
            .from("production_batches")
            .update({ status: "READY_FOR_QA", updated_at: nowIso })
            .eq("id", current.productionBatchId)
            .eq("owner_id", callerId);
        } else if (targetStatus === "RELEASED") {
          await supabaseAdmin
            .from("production_batches")
            .update({
              status: "RELEASED",
              approved_quantity: patch.original_quantity_kg ?? current.originalQuantityKg,
              qa_approved_at: nowIso,
              updated_at: nowIso,
            })
            .eq("id", current.productionBatchId)
            .eq("owner_id", callerId);
        }
      }

      if (targetStatus === "RELEASED" && current.productId) {
        await supabaseAdmin
          .from("customer_products")
          .update({ is_available: true })
          .eq("id", current.productId);
      }

      const mapped = mapPreservationRow(updated || { ...existing, ...patch });
      return jsonResponse({
        ok: true,
        batch: { ...mapped, duration: calculateDuration(mapped), fifoQueueRank: null, allocations: [] },
      });
    }

    // 4. Allocation History
    if (action === "allocations") {
      let query = supabaseAdmin
        .from("new_batch_allocations")
        .select("*")
        .order("allocated_at", { ascending: false })
        .limit(200);
      if (!actor.isSuperAdmin) query = query.eq("manufacturer_id", callerId);
      if (typeof body.orderId === "string" && body.orderId.trim()) {
        query = query.eq("order_id", body.orderId.trim());
      }
      if (typeof body.batchCode === "string" && body.batchCode.trim()) {
        query = query.eq("preservation_batch_code", body.batchCode.trim());
      }
      const { data, error } = await query;
      if (error && isIgnorableSchemaError(error)) {
        return jsonResponse({ ok: true, allocations: [] });
      }
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true, allocations: (data ?? []).map(mapAllocationRow) });
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Preservation operation failed." },
      500
    );
  }
});
