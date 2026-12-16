import {
  authenticateRequestUser,
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  resolveActorContext,
  UUID_REGEX,
} from "../_shared/newSupabaseAuth.ts";

function buildOrderReceivingFlags(row: any, receipts: any[]) {
  const ordered = Number(row.quantity_kg ?? row.quantity_ordered ?? 0);
  const received = Number(row.received_quantity ?? row.quantity_received ?? 0);
  const accepted = Number(row.accepted_quantity ?? row.quantity_accepted ?? 0);
  const rejected = Number(row.rejected_quantity ?? row.quantity_rejected ?? 0);
  const remaining = Math.max(0, Number((ordered - received).toFixed(3)));
  const st = String(row.status ?? "CONFIRMED").toUpperCase();

  const canConfirmArrival = ["CONFIRMED", "PREPARING", "DISPATCHED", "IN_TRANSIT"].includes(st);
  const canInspectAndReceive =
    ["DELIVERED", "PARTIALLY_RECEIVED", "ARRIVED"].includes(st) && remaining > 0;

  let receivingMode = "AWAITING_SUPPLIER_DISPATCH";
  let receivingStatusLabel = "Awaiting Dispatch";
  if (st === "CANCELLED") {
    receivingMode = "CANCELLED";
    receivingStatusLabel = "Cancelled";
  } else if (st === "RECEIVED" || (received >= ordered && ordered > 0)) {
    receivingMode = "RECEIVED";
    receivingStatusLabel = "Received";
  } else if (st === "PARTIALLY_RECEIVED" || (received > 0 && remaining > 0)) {
    receivingMode = "PARTIALLY_RECEIVED";
    receivingStatusLabel = "Partially Received";
  } else if (st === "DELIVERED" || st === "ARRIVED") {
    receivingMode = "READY_TO_INSPECT";
    receivingStatusLabel = "Delivered · Ready to Inspect";
  } else if (st === "DISPATCHED" || st === "IN_TRANSIT") {
    receivingMode = "IN_TRANSIT";
    receivingStatusLabel = "In Transit";
  } else if (st === "PREPARING") {
    receivingMode = "PREPARING";
    receivingStatusLabel = "Preparing";
  }

  return {
    id: String(row.id),
    manufacturerId: String(row.owner_id ?? row.manufacturer_id ?? ""),
    supplierUserId: String(row.supplier_user_id ?? row.fpo_id ?? ""),
    fpoId: String(row.fpo_id ?? row.supplier_user_id ?? ""),
    fpoName: String(row.fpo_name ?? "Verified Supplier"),
    requestId: row.request_id ? String(row.request_id) : null,
    sourceRequirementId: row.source_requirement_id
      ? String(row.source_requirement_id)
      : row.request_id
      ? String(row.request_id)
      : null,
    manufacturerName: String(row.manufacturer_name ?? "Manufacturer Partner"),
    deliveryAddress: String(row.delivery_address ?? row.address ?? "Plant Warehouse"),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    expectedDeliveryDate: String(row.expected_delivery_date ?? row.delivery_by ?? ""),
    ingredientName: String(row.ingredient_name ?? ""),
    qualityGrade: String(row.quality_grade ?? row.grade ?? "Grade A"),
    lotId: String(row.lot_id ?? ""),
    quantityOrdered: ordered,
    unit: String(row.unit ?? "kg"),
    agreedPricePerUnit: Number(row.price_per_kg ?? row.agreed_price_per_unit ?? 0),
    totalValue: Number(row.total_value ?? 0),
    paymentTerms: String(row.payment_terms ?? "Net 30"),
    status: st,
    quantityReceived: received,
    quantityAccepted: accepted,
    quantityRejected: rejected,
    remainingPendingQuantity: remaining,
    storageLocation: String(row.storage_location ?? "Main Raw Material Store"),
    hasPurchaseOrder: true,
    canConfirmPo: false,
    canConfirmArrival,
    canInspectAndReceive,
    receivingMode,
    receivingStatusLabel,
    dispatchVehicleRef: row.dispatch_vehicle_ref ?? null,
    dispatchNotes: row.dispatch_notes ?? null,
    dispatchedAt: row.dispatched_at ?? null,
    deliveredAt: row.delivered_at ?? null,
    receipts: receipts.map((r: any) => ({
      id: String(r.id),
      receivedQuantity: Number(r.received_quantity ?? 0),
      acceptedQuantity: Number(r.accepted_quantity ?? 0),
      rejectedQuantity: Number(r.rejected_quantity ?? 0),
      remainingPendingQuantity: Number(r.remaining_pending_quantity ?? 0),
      inspectionStatus: String(r.inspection_status ?? "Accepted"),
      rejectionReason: r.rejection_reason ?? null,
      inspectionNotes: String(r.inspection_notes ?? ""),
      inspectorName: String(r.inspector_name ?? "Quality Inspector"),
      receivedAt: String(r.created_at ?? r.received_at ?? new Date().toISOString()),
    })),
  };
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;
  const { user, supabaseAdmin } = auth;

  const body = await parseJsonBody(req);
  const action = String(body.action ?? "").trim();

  try {
    if (action === "list_purchase_orders") {
      const role = body.role === "supplier" ? "supplier" : "manufacturer";
      const query =
        role === "supplier"
          ? supabaseAdmin
              .from("purchase_orders")
              .select("*")
              .or(`supplier_user_id.eq.${user.id},fpo_id.eq.${user.id}`)
              .order("created_at", { ascending: false })
          : supabaseAdmin
              .from("purchase_orders")
              .select("*")
              .eq("owner_id", user.id)
              .order("created_at", { ascending: false });

      const { data: rows, error } = await query;
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);

      const poIds = (rows ?? []).map((r: any) => String(r.id));
      const receiptsByPo = new Map<string, any[]>();
      if (poIds.length > 0) {
        const { data: recRows } = await supabaseAdmin
          .from("new_material_receipts")
          .select("*")
          .in("purchase_order_id", poIds)
          .order("created_at", { ascending: false });
        for (const rec of recRows ?? []) {
          const pid = String(rec.purchase_order_id);
          const list = receiptsByPo.get(pid) ?? [];
          list.push(rec);
          receiptsByPo.set(pid, list);
        }
      }

      const orders = (rows ?? []).map((r: any) =>
        buildOrderReceivingFlags(r, receiptsByPo.get(String(r.id)) ?? [])
      );
      return jsonResponse({ ok: true, orders });
    }

    if (action === "receiving_queue") {
      const [poRes, reqRes] = await Promise.all([
        supabaseAdmin
          .from("purchase_orders")
          .select("*")
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_manufacturer_requirements")
          .select("*")
          .eq("manufacturer_user_id", user.id)
          .in("status", ["confirmed", "fulfilled", "accepted"])
          .order("created_at", { ascending: false }),
      ]);

      if (poRes.error) return jsonResponse({ ok: false, error: poRes.error.message }, 500);

      const poRows = poRes.data ?? [];
      const poIds = poRows.map((r: any) => String(r.id));
      const receiptsByPo = new Map<string, any[]>();
      if (poIds.length > 0) {
        const { data: recRows } = await supabaseAdmin
          .from("new_material_receipts")
          .select("*")
          .in("purchase_order_id", poIds)
          .order("created_at", { ascending: false });
        for (const rec of recRows ?? []) {
          const pid = String(rec.purchase_order_id);
          const list = receiptsByPo.get(pid) ?? [];
          list.push(rec);
          receiptsByPo.set(pid, list);
        }
      }

      const linkedReqIds = new Set<string>();
      for (const po of poRows) {
        if (po.source_requirement_id) linkedReqIds.add(String(po.source_requirement_id));
        if (po.request_id) linkedReqIds.add(String(po.request_id));
      }

      const poItems = poRows.map((r: any) =>
        buildOrderReceivingFlags(r, receiptsByPo.get(String(r.id)) ?? [])
      );

      const unlinkedReqs = (reqRes.data ?? []).filter(
        (r: any) => !r.linked_purchase_order_id && !linkedReqIds.has(String(r.id))
      );

      const suppIds = Array.from(
        new Set(unlinkedReqs.map((r: any) => String(r.supplier_user_id)).filter((x) => UUID_REGEX.test(x)))
      );
      const suppNames = new Map<string, string>();
      if (suppIds.length > 0) {
        const { data: spRows } = await supabaseAdmin
          .from("supplier_profiles")
          .select("id, user_id, business_name, organization_name")
          .or(`id.in.(${suppIds.join(",")}),user_id.in.(${suppIds.join(",")})`);
        for (const sp of spRows ?? []) {
          const name = String(sp.business_name || sp.organization_name || "Verified Supplier");
          if (sp.id) suppNames.set(String(sp.id), name);
          if (sp.user_id) suppNames.set(String(sp.user_id), name);
        }
      }

      const requirementItems = unlinkedReqs.map((r: any) => {
        const qty = Number(r.accepted_quantity_kg ?? r.required_quantity_kg ?? 0);
        const price = Number(r.offered_price_per_kg ?? 0);
        return {
          id: `REQ-${String(r.id).slice(0, 8)}`,
          manufacturerId: String(r.manufacturer_user_id),
          supplierUserId: String(r.supplier_user_id),
          fpoId: String(r.supplier_user_id),
          fpoName: suppNames.get(String(r.supplier_user_id)) || "Verified Supplier",
          requestId: String(r.id),
          sourceRequirementId: String(r.id),
          manufacturerName: String(r.manufacturer_business_name ?? "Manufacturer Partner"),
          deliveryAddress: String(r.delivery_location ?? "Plant Warehouse"),
          createdAt: String(r.created_at ?? new Date().toISOString()),
          expectedDeliveryDate: String(r.desired_delivery_date ?? ""),
          ingredientName: String(r.ingredient_name ?? ""),
          qualityGrade: String(r.quality_grade ?? "Grade A"),
          lotId: "",
          quantityOrdered: qty,
          unit: "kg",
          agreedPricePerUnit: price,
          totalValue: Number((qty * price).toFixed(2)),
          paymentTerms: "Net 30",
          status: "CONFIRMED",
          quantityReceived: 0,
          quantityAccepted: 0,
          quantityRejected: 0,
          remainingPendingQuantity: qty,
          storageLocation: "Main Raw Material Store",
          hasPurchaseOrder: false,
          canConfirmPo: true,
          canConfirmArrival: false,
          canInspectAndReceive: false,
          receivingMode: "NEEDS_PO_CONFIRMATION",
          receivingStatusLabel: "Supplier Confirmed · Create PO",
          dispatchNotes: String(r.supplier_response_note ?? ""),
          receipts: [],
        };
      });

      return jsonResponse({ ok: true, items: [...poItems, ...requirementItems] });
    }

    if (action === "po_from_requirement") {
      const requirementId = String(body.requirementId ?? "").trim();
      if (!UUID_REGEX.test(requirementId)) {
        return jsonResponse({ ok: false, error: "Valid requirementId is required." }, 400);
      }
      const { data: reqRow } = await supabaseAdmin
        .from("new_manufacturer_requirements")
        .select("*")
        .eq("id", requirementId)
        .eq("manufacturer_user_id", user.id)
        .maybeSingle();
      if (!reqRow) return jsonResponse({ ok: false, error: "Requirement not found." }, 404);
      const reqStatus = String(reqRow.status ?? "").toLowerCase();
      if (!["confirmed", "fulfilled", "accepted"].includes(reqStatus)) {
        return jsonResponse(
          { ok: false, error: "Purchase order can only be created after the supplier confirms the requirement." },
          409
        );
      }

      if (reqRow.linked_purchase_order_id) {
        const { data: existingPo } = await supabaseAdmin
          .from("purchase_orders")
          .select("*")
          .eq("id", reqRow.linked_purchase_order_id)
          .maybeSingle();
        if (existingPo) {
          return jsonResponse({
            ok: true,
            alreadyExisted: true,
            purchaseOrder: buildOrderReceivingFlags(existingPo, []),
          });
        }
      }

      const { data: sp } = await supabaseAdmin
        .from("supplier_profiles")
        .select("business_name, organization_name")
        .or(`id.eq.${reqRow.supplier_user_id},user_id.eq.${reqRow.supplier_user_id}`)
        .maybeSingle();

      const nowIso = new Date().toISOString();
      const qty = Number(reqRow.accepted_quantity_kg ?? reqRow.required_quantity_kg ?? 0);
      const price = Number(reqRow.offered_price_per_kg ?? 0);
      const poId = `PO-${nowIso.slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

      const { data: createdPo, error: poErr } = await supabaseAdmin
        .from("purchase_orders")
        .insert({
          id: poId,
          owner_id: user.id,
          fpo_id: reqRow.supplier_user_id,
          supplier_user_id: reqRow.supplier_user_id,
          request_id: requirementId,
          source_requirement_id: requirementId,
          fpo_name: String(sp?.business_name || sp?.organization_name || "Verified Supplier"),
          manufacturer_name: String(reqRow.manufacturer_business_name || "Manufacturer Partner"),
          ingredient_name: reqRow.ingredient_name,
          quality_grade: reqRow.quality_grade || "Grade A",
          quantity_kg: qty,
          unit: "kg",
          price_per_kg: price,
          total_value: Number((qty * price).toFixed(2)),
          expected_delivery_date: reqRow.desired_delivery_date || nowIso.slice(0, 10),
          delivery_address: reqRow.delivery_location || "Plant Warehouse",
          payment_terms: "Net 30",
          status: "CONFIRMED",
        })
        .select("*")
        .single();
      if (poErr || !createdPo) {
        return jsonResponse({ ok: false, error: poErr?.message || "Failed to create Purchase Order." }, 500);
      }

      await supabaseAdmin
        .from("new_manufacturer_requirements")
        .update({ linked_purchase_order_id: createdPo.id, updated_at: nowIso })
        .eq("id", requirementId);

      try {
        await supabaseAdmin.from("notifications").insert({
          user_id: reqRow.supplier_user_id,
          title: `Purchase Order ${createdPo.id} Confirmed`,
          message: `${reqRow.manufacturer_business_name || "Manufacturer"} confirmed PO ${createdPo.id} for ${qty} kg of ${reqRow.ingredient_name}.`,
          type: "purchase_order",
          read: false,
        });
      } catch {
        // Non-blocking
      }

      return jsonResponse({
        ok: true,
        alreadyExisted: false,
        purchaseOrder: buildOrderReceivingFlags(createdPo, []),
      }, 201);
    }

    if (action === "update_po_status") {
      const poId = String(body.poId ?? "").trim();
      const status = String(body.status ?? "").trim().toUpperCase();
      if (!poId || !status) {
        return jsonResponse({ ok: false, error: "poId and status are required." }, 400);
      }

      const allowedPoStatuses = new Set([
        "CONFIRMED",
        "PREPARING",
        "DISPATCHED",
        "IN_TRANSIT",
        "DELIVERED",
        "ARRIVED",
        "CANCELLED",
      ]);
      if (!allowedPoStatuses.has(status)) {
        return jsonResponse({ ok: false, error: `Invalid PO status: ${status}` }, 400);
      }

      const { data: po } = await supabaseAdmin
        .from("purchase_orders")
        .select("*")
        .eq("id", poId)
        .maybeSingle();
      if (!po) return jsonResponse({ ok: false, error: "Purchase order not found." }, 404);

      const isManufacturer = po.owner_id === user.id || po.manufacturer_id === user.id;
      const isSupplier = po.supplier_user_id === user.id || po.fpo_id === user.id;
      if (!isManufacturer && !isSupplier) {
        return jsonResponse({ ok: false, error: "Forbidden." }, 403);
      }

      const currentStatus = String(po.status ?? "CONFIRMED").toUpperCase();
      if (["RECEIVED", "CANCELLED"].includes(currentStatus)) {
        return jsonResponse({ ok: false, error: `Purchase order is already ${currentStatus} and locked.` }, 409);
      }
      if (!isSupplier && ["PREPARING", "DISPATCHED", "IN_TRANSIT"].includes(status)) {
        return jsonResponse({ ok: false, error: "Only the assigned supplier can mark preparing or dispatch stages." }, 403);
      }

      const nowIso = new Date().toISOString();
      const patch: Record<string, any> = { status, updated_at: nowIso };
      if (body.vehicleRef) patch.dispatch_vehicle_ref = String(body.vehicleRef).trim();
      if (body.notes) patch.dispatch_notes = String(body.notes).trim();
      if (status === "DISPATCHED" || status === "IN_TRANSIT") patch.dispatched_at = nowIso;
      if (status === "DELIVERED" || status === "ARRIVED") patch.delivered_at = nowIso;

      const { data: updated, error } = await supabaseAdmin
        .from("purchase_orders")
        .update(patch)
        .eq("id", poId)
        .select("*")
        .single();
      if (error || !updated) {
        return jsonResponse({ ok: false, error: error?.message || "Status update failed." }, 500);
      }

      const notifyUserId = isSupplier ? po.owner_id : po.supplier_user_id || po.fpo_id;
      if (notifyUserId && UUID_REGEX.test(String(notifyUserId))) {
        try {
          await supabaseAdmin.from("notifications").insert({
            user_id: notifyUserId,
            title: `PO ${poId} updated to ${status}`,
            message: `${po.ingredient_name} (${po.quantity_kg} ${po.unit || "kg"}) is now ${status}.`,
            type: "purchase_order",
            read: false,
          });
        } catch {
          // Non-blocking
        }
      }

      return jsonResponse({
        ok: true,
        purchaseOrder: buildOrderReceivingFlags(updated, []),
      });
    }

    if (action === "receive_material") {
      const poId = String(body.poId ?? "").trim();
      const receivedQty = Number(body.receivedQuantity ?? 0);
      const acceptedQty = Number(body.acceptedQuantity ?? 0);
      const rejectedQty = Number(body.rejectedQuantity ?? 0);
      const storageLocation = String(body.storageLocation ?? "Main Raw Material Store").trim();
      const inspectorName = String(body.inspectorName ?? "Quality Inspector").trim();
      const inspectionNotes = String(body.inspectionNotes ?? "").trim();
      const rejectionReason = String(body.rejectionReason ?? "").trim();
      const idempotencyKey = String(body.idempotencyKey ?? "").trim() || `${poId}:${Date.now()}`;

      if (!poId || receivedQty <= 0 || acceptedQty < 0 || rejectedQty < 0) {
        return jsonResponse({ ok: false, error: "Valid poId and receipt quantities are required." }, 400);
      }
      if (Math.abs(acceptedQty + rejectedQty - receivedQty) > 0.01) {
        return jsonResponse({ ok: false, error: "Accepted + Rejected must equal Received quantity." }, 400);
      }

      const { data: po } = await supabaseAdmin
        .from("purchase_orders")
        .select("*")
        .eq("id", poId)
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!po) return jsonResponse({ ok: false, error: "Purchase order not found for your account." }, 404);

      // Idempotency check
      const { data: dupReceipt } = await supabaseAdmin
        .from("new_material_receipts")
        .select("*")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (dupReceipt) {
        return jsonResponse({
          ok: true,
          idempotentReplay: true,
          addedInventoryQty: Number(dupReceipt.accepted_quantity ?? 0),
          remainingPendingQty: Number(dupReceipt.remaining_pending_quantity ?? 0),
          lotCode: dupReceipt.lot_code ?? null,
          purchaseOrder: buildOrderReceivingFlags(po, [dupReceipt]),
        });
      }

      const ordered = Number(po.quantity_kg ?? 0);
      const prevReceived = Number(po.received_quantity ?? 0);
      const prevAccepted = Number(po.accepted_quantity ?? 0);
      const prevRejected = Number(po.rejected_quantity ?? 0);

      const newTotalReceived = Number((prevReceived + receivedQty).toFixed(3));
      const newTotalAccepted = Number((prevAccepted + acceptedQty).toFixed(3));
      const newTotalRejected = Number((prevRejected + rejectedQty).toFixed(3));
      const remaining = Math.max(0, Number((ordered - newTotalReceived).toFixed(3)));
      const inspectionStatus =
        rejectedQty === 0 ? "Accepted" : acceptedQty === 0 ? "Rejected" : "Partially Accepted";
      const nextPoStatus = remaining <= 0.001 ? "RECEIVED" : "PARTIALLY_RECEIVED";
      const nowIso = new Date().toISOString();
      const lotCode =
        acceptedQty > 0
          ? `LOT-${nowIso.slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`
          : null;

      await supabaseAdmin.from("new_material_receipts").insert({
        purchase_order_id: poId,
        owner_id: user.id,
        received_quantity: receivedQty,
        accepted_quantity: acceptedQty,
        rejected_quantity: rejectedQty,
        remaining_pending_quantity: remaining,
        inspection_status: inspectionStatus,
        rejection_reason: rejectionReason || null,
        inspection_notes: inspectionNotes,
        inspector_name: inspectorName,
        storage_location: storageLocation,
        lot_code: lotCode,
        idempotency_key: idempotencyKey,
      });

      const { data: updatedPo } = await supabaseAdmin
        .from("purchase_orders")
        .update({
          received_quantity: newTotalReceived,
          accepted_quantity: newTotalAccepted,
          rejected_quantity: newTotalRejected,
          status: nextPoStatus,
          storage_location: storageLocation,
          updated_at: nowIso,
        })
        .eq("id", poId)
        .select("*")
        .single();

      if (acceptedQty > 0 && lotCode) {
        const { data: createdLot } = await supabaseAdmin
          .from("manufacturer_inventory_lots")
          .insert({
            owner_id: user.id,
            material_name: po.ingredient_name,
            supplier_name: po.fpo_name || "Verified Supplier",
            lot_id: lotCode,
            available_qty: acceptedQty,
            reserved_qty: 0,
            unit: po.unit || "kg",
            purchase_date: String(po.created_at ?? nowIso).slice(0, 10),
            received_date: nowIso.slice(0, 10),
            inspection_date: nowIso.slice(0, 10),
            acceptance_date: nowIso.slice(0, 10),
            quality_status: "Accepted",
            storage_location: storageLocation,
            purchase_order_id: poId,
          })
          .select("id")
          .maybeSingle();

        try {
          await supabaseAdmin.from("new_raw_material_ledger").insert({
            owner_id: user.id,
            lot_id: createdLot?.id ?? null,
            lot_code: lotCode,
            material_name: po.ingredient_name,
            entry_type: "RECEIPT",
            quantity_delta: acceptedQty,
            unit: po.unit || "kg",
            reference_id: poId,
            notes: `Material received from PO ${poId}`,
          });
        } catch {
          // Non-blocking ledger entry
        }
      }

      const { data: allReceipts } = await supabaseAdmin
        .from("new_material_receipts")
        .select("*")
        .eq("purchase_order_id", poId)
        .order("created_at", { ascending: false });

      return jsonResponse({
        ok: true,
        idempotentReplay: false,
        addedInventoryQty: acceptedQty,
        remainingPendingQty: remaining,
        lotCode,
        purchaseOrder: buildOrderReceivingFlags(updatedPo || po, allReceipts ?? []),
      });
    }

    if (action === "list_inventory") {
      const [lotsRes, ledgerRes] = await Promise.all([
        supabaseAdmin
          .from("manufacturer_inventory_lots")
          .select("*")
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false }),
        supabaseAdmin
          .from("new_raw_material_ledger")
          .select("*")
          .eq("owner_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      if (lotsRes.error) return jsonResponse({ ok: false, error: lotsRes.error.message }, 500);
      return jsonResponse({
        ok: true,
        lots: lotsRes.data ?? [],
        ledger: ledgerRes.error && isIgnorableSchemaError(ledgerRes.error) ? [] : ledgerRes.data ?? [],
      });
    }

    if (action === "create_production_batch") {
      const actor = await resolveActorContext(supabaseAdmin, user);
      if (!actor.isSuperAdmin && !actor.manufacturerApproved) {
        return jsonResponse({ ok: false, error: "Approved Manufacturer account required." }, 403);
      }
      const productName = String(body.productName ?? "").trim();
      const targetKg = Number(body.targetKg ?? 0);
      const allocations = Array.isArray(body.allocations) ? body.allocations : [];
      if (!productName || targetKg <= 0) {
        return jsonResponse({ ok: false, error: "productName and positive targetKg are required." }, 400);
      }

      const { data: lots } = await supabaseAdmin
        .from("manufacturer_inventory_lots")
        .select("*")
        .eq("owner_id", user.id)
        .eq("quality_status", "Accepted")
        .gt("available_qty", 0)
        .order("received_date", { ascending: true });

      const workingLots = (lots ?? []).map((l: any) => ({ ...l, available_qty: Number(l.available_qty ?? 0) }));
      const deductions: Array<{ lot: any; usedQty: number }> = [];

      for (const alloc of allocations) {
        const matName = String(alloc.materialName ?? "").trim().toLowerCase();
        let remainingNeed = Number(alloc.requiredQty ?? 0);
        if (!matName || remainingNeed <= 0) continue;

        for (const lot of workingLots) {
          if (remainingNeed <= 0.0001) break;
          const lotName = String(lot.material_name ?? "").trim().toLowerCase();
          if (lotName !== matName && !lotName.includes(matName) && !matName.includes(lotName)) continue;
          if (lot.available_qty <= 0) continue;
          const take = Math.min(lot.available_qty, remainingNeed);
          lot.available_qty = Number((lot.available_qty - take).toFixed(3));
          remainingNeed = Number((remainingNeed - take).toFixed(3));
          deductions.push({ lot, usedQty: take });
        }

        if (remainingNeed > 0.01) {
          return jsonResponse(
            {
              ok: false,
              error: `Insufficient raw material inventory for "${alloc.materialName}" (short by ${remainingNeed.toFixed(2)} ${alloc.unit || "kg"}).`,
            },
            400
          );
        }
      }

      const nowIso = new Date().toISOString();
      const batchId = `BATCH-${nowIso.slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

      const { data: batchRow, error: bErr } = await supabaseAdmin
        .from("production_batches")
        .insert({
          id: batchId,
          owner_id: user.id,
          product_id: String(body.productId ?? ""),
          product_name: productName,
          recipe_id: String(body.recipeId ?? ""),
          recipe_version: String(body.recipeVersion ?? "1.0"),
          target_kg: targetKg,
          actual_kg: targetKg,
          operator: String(body.operator ?? actor.fullName),
          status: "In Production",
          start_date: nowIso.slice(0, 10),
        })
        .select("*")
        .single();
      if (bErr || !batchRow) {
        return jsonResponse({ ok: false, error: bErr?.message || "Failed to create production batch." }, 500);
      }

      for (const d of deductions) {
        await supabaseAdmin
          .from("manufacturer_inventory_lots")
          .update({ available_qty: d.lot.available_qty, updated_at: nowIso })
          .eq("id", d.lot.id);
        try {
          await supabaseAdmin.from("new_raw_material_ledger").insert({
            owner_id: user.id,
            lot_id: d.lot.id,
            lot_code: d.lot.lot_id,
            material_name: d.lot.material_name,
            entry_type: "PRODUCTION_CONSUMPTION",
            quantity_delta: -d.usedQty,
            unit: d.lot.unit || "kg",
            reference_id: batchId,
            notes: `Consumed by batch ${batchId} (${productName})`,
          });
        } catch {
          // Non-blocking
        }
      }

      return jsonResponse({ ok: true, batch: batchRow }, 201);
    }

    if (action === "registered_fpos") {
      const [spRes, ingRes, listRes] = await Promise.all([
        supabaseAdmin.from("supplier_profiles").select("*").limit(200),
        supabaseAdmin.from("supplier_ingredients").select("*").limit(500),
        supabaseAdmin.from("fpo_product_listings").select("*").limit(500),
      ]);

      const listingsByOwner = new Map<string, any[]>();
      for (const l of listRes.data ?? []) {
        const oid = String(l.fpo_user_id ?? l.owner_id ?? l.supplier_user_id ?? "");
        const arr = listingsByOwner.get(oid) ?? [];
        arr.push(l);
        listingsByOwner.set(oid, arr);
      }

      const ingsByOwner = new Map<string, any[]>();
      for (const i of ingRes.data ?? []) {
        const oid = String(i.owner_id ?? i.supplier_user_id ?? "");
        const arr = ingsByOwner.get(oid) ?? [];
        arr.push(i);
        ingsByOwner.set(oid, arr);
      }

      const fpos = (spRes.data ?? []).map((sp: any) => {
        const uid = String(sp.user_id || sp.id);
        return {
          ...sp,
          id: uid,
          user_id: uid,
          inventory: ingsByOwner.get(uid) ?? [],
          listings: listingsByOwner.get(uid) ?? [],
          quality_records: [],
          shipments: [],
          quotations: [],
        };
      });

      return jsonResponse({ ok: true, fpos });
    }

    if (action === "dispatch_request") {
      const actor = await resolveActorContext(supabaseAdmin, user);
      if (!actor.isSuperAdmin && !actor.manufacturerApproved && !actor.roles.includes("manufacturer")) {
        return jsonResponse({ ok: false, error: "Forbidden: Manufacturer account required." }, 403);
      }
      const requestId = String(body.requestId ?? "").trim();
      const recipients = Array.isArray(body.recipients) ? body.recipients.slice(0, 100) : [];
      if (!requestId || recipients.length === 0) {
        return jsonResponse({ ok: false, error: "requestId and recipients are required." }, 400);
      }
      const { data: reqCheck } = await supabaseAdmin
        .from("procurement_requests")
        .select("id, owner_id, manufacturer_user_id")
        .eq("id", requestId)
        .maybeSingle();
      if (
        reqCheck &&
        !actor.isSuperAdmin &&
        String(reqCheck.owner_id ?? reqCheck.manufacturer_user_id ?? "") !== user.id
      ) {
        return jsonResponse({ ok: false, error: "Forbidden: you do not own this procurement request." }, 403);
      }

      let dispatchedCount = 0;
      const nowIso = new Date().toISOString();
      for (const r of recipients) {
        const fpoUserId = String(r.fpo_user_id ?? r.fpoId ?? "").trim();
        if (!UUID_REGEX.test(fpoUserId)) continue;

        const row: Record<string, any> = {
          request_id: requestId,
          fpo_user_id: fpoUserId,
          manufacturer_user_id: user.id,
          match_score: Number(r.match_score ?? 0),
          eligibility_status: String(r.eligibility_status ?? "eligible"),
          eligibility_summary: String(r.eligibility_summary ?? ""),
          matched_listing_id: r.matched_listing_id && UUID_REGEX.test(String(r.matched_listing_id))
            ? String(r.matched_listing_id)
            : null,
          status: "PENDING",
          dispatched_at: nowIso,
        };

        const { error } = await supabaseAdmin
          .from("fpo_request_recipients")
          .upsert(row, { onConflict: "request_id,fpo_user_id" });
        if (!error) {
          dispatchedCount += 1;
          try {
            await supabaseAdmin.from("notifications").insert({
              user_id: fpoUserId,
              title: "New Procurement Request Received",
              message: "A verified manufacturer dispatched a raw material requirement to your FPO.",
              type: "procurement_dispatch",
              read: false,
            });
          } catch {
            // Non-blocking
          }
        }
      }

      await supabaseAdmin
        .from("procurement_requests")
        .update({ status: "DISPATCHED", updated_at: nowIso })
        .eq("id", requestId);

      return jsonResponse({ ok: true, dispatchedCount });
    }

    if (action === "supplier_inbox") {
      const [recRes, quoteRes, notifRes, procNotifRes] = await Promise.all([
        supabaseAdmin
          .from("fpo_request_recipients")
          .select("*")
          .eq("fpo_user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(150),
        supabaseAdmin
          .from("fpo_quotes")
          .select("*")
          .or(`fpo_user_id.eq.${user.id},manufacturer_user_id.eq.${user.id}`)
          .order("created_at", { ascending: false })
          .limit(150),
        supabaseAdmin
          .from("notifications")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
        supabaseAdmin
          .from("procurement_notifications")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

      return jsonResponse({
        ok: true,
        recipients: recRes.error && isIgnorableSchemaError(recRes.error) ? [] : recRes.data ?? [],
        quotes: quoteRes.error && isIgnorableSchemaError(quoteRes.error) ? [] : quoteRes.data ?? [],
        notifications: notifRes.error && isIgnorableSchemaError(notifRes.error) ? [] : notifRes.data ?? [],
        procurementNotifications:
          procNotifRes.error && isIgnorableSchemaError(procNotifRes.error) ? [] : procNotifRes.data ?? [],
      });
    }

    if (action === "mark_viewed") {
      const recipientId = String(body.recipientId ?? "").trim();
      if (!recipientId) return jsonResponse({ ok: false, error: "recipientId required." }, 400);
      await supabaseAdmin
        .from("fpo_request_recipients")
        .update({ status: "VIEWED", viewed_at: new Date().toISOString() })
        .eq("id", recipientId)
        .eq("fpo_user_id", user.id);
      return jsonResponse({ ok: true });
    }

    if (action === "respond_request" || action === "listing_respond") {
      const decision = String(body.decision ?? body.responseAction ?? body.quoteAction ?? "QUOTE").toUpperCase();
      if (!["QUOTE", "ACCEPT", "DECLINE", "DRAFT"].includes(decision)) {
        return jsonResponse({ ok: false, error: `Invalid supplier response action: ${decision}` }, 400);
      }
      const quotedPrice = body.quotedPrice != null ? Number(body.quotedPrice) : null;
      const deliveryCharge = body.deliveryCharge != null ? Number(body.deliveryCharge) : 0;
      if (quotedPrice !== null && (!Number.isFinite(quotedPrice) || quotedPrice < 0)) {
        return jsonResponse({ ok: false, error: "quotedPrice must be a non-negative number." }, 400);
      }
      if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0) {
        return jsonResponse({ ok: false, error: "deliveryCharge must be a non-negative number." }, 400);
      }
      if (body.recipientId) {
        const { data: rec } = await supabaseAdmin
          .from("fpo_request_recipients")
          .select("id, fpo_user_id")
          .eq("id", body.recipientId)
          .maybeSingle();
        if (rec && String(rec.fpo_user_id) !== user.id) {
          return jsonResponse({ ok: false, error: "Forbidden: you are not the assigned supplier recipient." }, 403);
        }
      }
      const nowIso = new Date().toISOString();

      const quotePayload: Record<string, any> = {
        fpo_user_id: user.id,
        request_id: body.requestId || null,
        listing_id: body.listingId || null,
        manufacturer_user_id: body.manufacturerId || null,
        quoted_price: quotedPrice,
        delivery_charge: deliveryCharge,
        payment_terms: String(body.paymentTerms ?? "Net 30").slice(0, 120),
        notes: String(body.note ?? "").slice(0, 2000),
        status: decision === "ACCEPT" ? "ACCEPTED" : decision === "DECLINE" ? "DECLINED" : decision === "DRAFT" ? "DRAFT" : "SUBMITTED",
        updated_at: nowIso,
      };

      const { data: quote, error } = await supabaseAdmin
        .from("fpo_quotes")
        .insert(quotePayload)
        .select("*")
        .single();
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);

      if (body.recipientId) {
        await supabaseAdmin
          .from("fpo_request_recipients")
          .update({ status: decision === "DECLINE" ? "DECLINED" : "QUOTED", updated_at: nowIso })
          .eq("id", body.recipientId)
          .eq("fpo_user_id", user.id);
      }

      if (body.manufacturerId && UUID_REGEX.test(String(body.manufacturerId))) {
        try {
          await supabaseAdmin.from("notifications").insert({
            user_id: body.manufacturerId,
            title: `Supplier Response (${quotePayload.status})`,
            message: body.note || `Supplier submitted a ${quotePayload.status.toLowerCase()} response.`,
            type: "procurement_quote",
            read: false,
          });
        } catch {
          // Non-blocking
        }
      }

      return jsonResponse({ ok: true, quote });
    }

    return jsonResponse({ ok: false, error: `Unsupported procurement action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse({ ok: false, error: err?.message || "Procurement request failed." }, 500);
  }
});
