import {
  authenticateRequestUser,
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
} from "../_shared/newSupabaseAuth.ts";

type DeliveryStage =
  | "ORDER_CONFIRMED"
  | "PREPARING"
  | "READY_FOR_DISPATCH"
  | "IN_TRANSIT"
  | "DELIVERED";

const STAGE_ORDER: DeliveryStage[] = [
  "ORDER_CONFIRMED",
  "PREPARING",
  "READY_FOR_DISPATCH",
  "IN_TRANSIT",
  "DELIVERED",
];

const STAGE_META: Record<
  DeliveryStage,
  { label: string; dbCol: string; poSync: string; icon: string; msg: string }
> = {
  ORDER_CONFIRMED: {
    label: "Order Confirmed",
    dbCol: "confirmed_at",
    poSync: "CONFIRMED",
    icon: "checkmark-circle-outline",
    msg: "Supplier confirmed your purchase order.",
  },
  PREPARING: {
    label: "Preparing",
    dbCol: "preparing_at",
    poSync: "PREPARING",
    icon: "cube-outline",
    msg: "Your raw materials are being prepared.",
  },
  READY_FOR_DISPATCH: {
    label: "Ready for Dispatch",
    dbCol: "ready_for_dispatch_at",
    poSync: "PREPARING",
    icon: "clipboard-outline",
    msg: "Your materials are ready for dispatch.",
  },
  IN_TRANSIT: {
    label: "In Transit",
    dbCol: "in_transit_at",
    poSync: "IN_TRANSIT",
    icon: "car-outline",
    msg: "Your shipment is on its way.",
  },
  DELIVERED: {
    label: "Delivered",
    dbCol: "delivered_at",
    poSync: "DELIVERED",
    icon: "ribbon-outline",
    msg: "Your materials have been delivered.",
  },
};

function normalizeStage(val: unknown): DeliveryStage {
  const s = String(val ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  if ((STAGE_ORDER as string[]).includes(s)) return s as DeliveryStage;
  if (["PREPARING", "PACKING", "PROCESSING"].includes(s)) return "PREPARING";
  if (["READY", "STAGED"].includes(s)) return "READY_FOR_DISPATCH";
  if (["DISPATCHED", "SHIPPED", "ON_THE_WAY"].includes(s)) return "IN_TRANSIT";
  if (["DELIVERED", "PARTIALLY_RECEIVED", "RECEIVED", "COMPLETED"].includes(s)) return "DELIVERED";
  return "ORDER_CONFIRMED";
}

function buildShipmentIdFromPo(poId: string, itemSuffix?: string | null): string {
  const year = new Date().getUTCFullYear();
  const tail = String(poId ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(-4) || "0001";
  if (itemSuffix) {
    const suf = String(itemSuffix).replace(/[^A-Za-z0-9]/g, "").slice(-3).toUpperCase();
    return `SHIP-${year}-${tail}-${suf}`;
  }
  return `SHIP-${year}-${tail}`;
}

function mapShipmentRow(row: any, historyRows: any[] = []) {
  return {
    id: String(row.id),
    purchaseOrderId: String(row.purchase_order_id),
    purchaseOrderItemId: row.purchase_order_item_id ? String(row.purchase_order_item_id) : null,
    supplierUserId: String(row.supplier_user_id),
    manufacturerUserId: String(row.manufacturer_user_id),
    supplierBusinessName: String(row.supplier_business_name || "Verified Supplier"),
    manufacturerBusinessName: String(row.manufacturer_business_name || "Manufacturer Partner"),
    productId: row.product_id ? String(row.product_id) : null,
    productName: String(row.product_name || "Raw Material"),
    qualityGrade: row.quality_grade ? String(row.quality_grade) : "Grade A",
    orderedQuantity: Number(row.ordered_quantity ?? 0),
    unit: String(row.unit || "kg"),
    currentStatus: normalizeStage(row.current_status),
    vehicleDetails: row.vehicle_details ?? null,
    transporterName: row.transporter_name ?? null,
    driverContact: row.driver_contact ?? null,
    packagesInfo: row.packages_info ?? null,
    originAddress: row.origin_address ?? null,
    deliveryAddress: row.delivery_address ?? null,
    orderDate: row.order_date ?? null,
    expectedDeliveryDate: row.expected_delivery_date ?? null,
    notes: row.notes ?? null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    confirmedAt: row.confirmed_at ?? null,
    preparingAt: row.preparing_at ?? null,
    readyForDispatchAt: row.ready_for_dispatch_at ?? null,
    inTransitAt: row.in_transit_at ?? null,
    deliveredAt: row.delivered_at ?? null,
    history: historyRows.map((h: any) => ({
      id: String(h.id ?? `${h.shipment_id}-${h.new_status}`),
      shipmentId: String(h.shipment_id),
      previousStatus: h.previous_status ? normalizeStage(h.previous_status) : null,
      newStatus: normalizeStage(h.new_status),
      updatedBy: String(h.updated_by ?? ""),
      updatedByName: h.updated_by_name ?? null,
      notes: h.notes ?? null,
      vehicleDetails: h.vehicle_details ?? null,
      updatedAt: String(h.updated_at ?? ""),
    })),
  };
}

function mapPoFallbackShipment(po: any) {
  const stage = normalizeStage(po.status);
  return {
    id: buildShipmentIdFromPo(String(po.id)),
    purchaseOrderId: String(po.id),
    purchaseOrderItemId: null,
    supplierUserId: String(po.supplier_user_id ?? po.fpo_id ?? ""),
    manufacturerUserId: String(po.manufacturer_id ?? po.owner_id ?? ""),
    supplierBusinessName: String(po.fpo_name || "Verified Supplier"),
    manufacturerBusinessName: String(po.manufacturer_name || "Manufacturer Partner"),
    productId: null,
    productName: String(po.ingredient_name || po.raw_material || "Raw Material"),
    qualityGrade: String(po.quality_grade || "Grade A"),
    orderedQuantity: Number(po.quantity_ordered ?? po.quantity_kg ?? po.quantity ?? 0),
    unit: String(po.unit || "kg"),
    currentStatus: stage,
    vehicleDetails: po.dispatch_vehicle_ref ?? null,
    deliveryAddress: po.delivery_address ?? null,
    orderDate: String(po.created_at ?? "").slice(0, 10),
    expectedDeliveryDate: po.expected_delivery_date ?? null,
    notes: po.dispatch_notes ?? null,
    createdAt: String(po.created_at ?? new Date().toISOString()),
    updatedAt: String(po.updated_at ?? po.created_at ?? new Date().toISOString()),
    history: [],
    isFallbackMode: true,
  };
}

async function sendDeliveryNotification(supabaseAdmin: any, shipment: any, stage: DeliveryStage) {
  const def = STAGE_META[stage];
  try {
    await supabaseAdmin.from("notifications").insert({
      id: `deliv-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      user_id: shipment.manufacturerUserId,
      role: "manufacturer",
      icon: def.icon,
      title: `${def.label} – ${shipment.productName}`,
      body: `${def.msg} (${shipment.id} · ${shipment.orderedQuantity} ${shipment.unit} · PO ${shipment.purchaseOrderId}).`,
      time_label: "Just now",
      target_route: `/manufacturer/newDeliveryDetails?shipmentId=${encodeURIComponent(shipment.id)}`,
      unread: true,
    });
  } catch {
    // Non-fatal
  }
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user } = auth;
  const callerId = user.id;
  const body = await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? "list").trim().toLowerCase();

  try {
    // 1. List Deliveries for role
    if (action === "list") {
      const role = String(body.role ?? "").trim().toLowerCase();
      if (role !== "supplier" && role !== "manufacturer") {
        return jsonResponse({ ok: false, error: 'Role must be "supplier" or "manufacturer".' }, 400);
      }

      const shipRes = await supabaseAdmin
        .from("new_delivery_shipments")
        .select("*")
        .eq(role === "supplier" ? "supplier_user_id" : "manufacturer_user_id", callerId)
        .order("updated_at", { ascending: false });

      let poRes =
        role === "supplier"
          ? await supabaseAdmin
              .from("purchase_orders")
              .select("*")
              .or(`supplier_user_id.eq.${callerId},fpo_id.eq.${callerId}`)
              .order("created_at", { ascending: false })
          : await supabaseAdmin
              .from("purchase_orders")
              .select("*")
              .or(`owner_id.eq.${callerId},manufacturer_id.eq.${callerId}`)
              .order("created_at", { ascending: false });
      if (poRes.error && isIgnorableSchemaError(poRes.error) && role === "manufacturer") {
        poRes = await supabaseAdmin
          .from("purchase_orders")
          .select("*")
          .eq("owner_id", callerId)
          .order("created_at", { ascending: false });
      }
      const poRows = poRes.error ? [] : poRes.data ?? [];

      if (shipRes.error && isIgnorableSchemaError(shipRes.error)) {
        const fallback = poRows
          .filter((p: any) => !["CANCELLED", "REJECTED"].includes(String(p.status ?? "").toUpperCase()))
          .map(mapPoFallbackShipment);
        return jsonResponse({ ok: true, migrationPending: true, shipments: fallback });
      }
      if (shipRes.error) return jsonResponse({ ok: false, error: shipRes.error.message }, 500);

      const existingRows = shipRes.data ?? [];
      const existingPoIds = new Set(existingRows.map((r: any) => String(r.purchase_order_id)));
      const newlyProvisioned: any[] = [];

      for (const po of poRows) {
        const pid = String(po.id);
        if (existingPoIds.has(pid)) continue;
        if (["CANCELLED", "REJECTED"].includes(String(po.status ?? "").toUpperCase())) continue;
        const supId = String(po.supplier_user_id ?? po.fpo_id ?? "");
        const mfgId = String(po.manufacturer_id ?? po.owner_id ?? "");
        if (!supId || !mfgId) continue;

        const nowIso = new Date().toISOString();
        const initialStage = normalizeStage(po.status);
        const shipId = buildShipmentIdFromPo(pid);
        const { data: ins } = await supabaseAdmin
          .from("new_delivery_shipments")
          .upsert(
            {
              id: shipId,
              purchase_order_id: pid,
              supplier_user_id: supId,
              manufacturer_user_id: mfgId,
              supplier_business_name: String(po.fpo_name || "Verified Supplier"),
              manufacturer_business_name: String(po.manufacturer_name || "Manufacturer Partner"),
              product_name: String(po.ingredient_name || po.raw_material || "Raw Material"),
              quality_grade: String(po.quality_grade || "Grade A"),
              ordered_quantity: Number(po.quantity_ordered ?? po.quantity_kg ?? po.quantity ?? 1),
              unit: String(po.unit || "kg"),
              current_status: initialStage,
              delivery_address: String(po.delivery_address || "Manufacturer Warehouse"),
              order_date: String(po.created_at ?? nowIso).slice(0, 10),
              expected_delivery_date: po.expected_delivery_date ?? null,
              confirmed_at: po.created_at ?? nowIso,
              created_at: po.created_at ?? nowIso,
              updated_at: nowIso,
            },
            { onConflict: "id" }
          )
          .select("*")
          .maybeSingle();
        if (ins) newlyProvisioned.push(ins);
      }

      const allRows = [...newlyProvisioned, ...existingRows].sort(
        (a, b) =>
          new Date(String(b.updated_at ?? b.created_at ?? 0)).getTime() -
          new Date(String(a.updated_at ?? a.created_at ?? 0)).getTime()
      );

      return jsonResponse({
        ok: true,
        migrationPending: false,
        shipments: allRows.map((r) => mapShipmentRow(r)),
      });
    }

    // 2. Get Shipment Details + History
    if (action === "get") {
      const shipmentId = String(body.shipmentId ?? "").trim();
      if (!shipmentId || !/^[A-Za-z0-9_-]{3,80}$/.test(shipmentId)) {
        return jsonResponse({ ok: false, error: "Valid Shipment ID is required." }, 400);
      }

      const shipRes = await supabaseAdmin
        .from("new_delivery_shipments")
        .select("*")
        .or(`id.eq.${shipmentId},purchase_order_id.eq.${shipmentId}`)
        .limit(1)
        .maybeSingle();

      if (shipRes.error && isIgnorableSchemaError(shipRes.error)) {
        let { data: poList, error: poListErr } = await supabaseAdmin
          .from("purchase_orders")
          .select("*")
          .or(`owner_id.eq.${callerId},manufacturer_id.eq.${callerId},supplier_user_id.eq.${callerId},fpo_id.eq.${callerId}`);
        if (poListErr && isIgnorableSchemaError(poListErr)) {
          const fallbackPo = await supabaseAdmin
            .from("purchase_orders")
            .select("*")
            .or(`owner_id.eq.${callerId},supplier_user_id.eq.${callerId},fpo_id.eq.${callerId}`);
          poList = fallbackPo.data ?? [];
        }
        const match = (poList ?? []).find(
          (p: any) => String(p.id) === shipmentId || buildShipmentIdFromPo(String(p.id)) === shipmentId
        );
        if (!match) return jsonResponse({ ok: false, error: "Delivery shipment not found." }, 404);
        const mapped = mapPoFallbackShipment(match);
        return jsonResponse({
          ok: true,
          migrationPending: true,
          shipment: mapped,
          history: [],
          canAdvance: mapped.supplierUserId === callerId && mapped.currentStatus !== "DELIVERED",
        });
      }

      const row = shipRes.data;
      if (!row) return jsonResponse({ ok: false, error: "Delivery shipment not found." }, 404);

      if (String(row.supplier_user_id) !== callerId && String(row.manufacturer_user_id) !== callerId) {
        return jsonResponse({ ok: false, error: "Forbidden: you cannot access this delivery." }, 403);
      }

      const { data: histRows } = await supabaseAdmin
        .from("new_delivery_status_history")
        .select("*")
        .eq("shipment_id", String(row.id))
        .order("updated_at", { ascending: false });

      const mapped = mapShipmentRow(row, histRows ?? []);
      return jsonResponse({
        ok: true,
        migrationPending: false,
        shipment: mapped,
        history: mapped.history,
        canAdvance: mapped.supplierUserId === callerId && mapped.currentStatus !== "DELIVERED",
      });
    }

    // 3. Create Shipment for PO
    if (action === "create") {
      const purchaseOrderId = String(body.purchaseOrderId ?? "").trim();
      const purchaseOrderItemId = body.purchaseOrderItemId ? String(body.purchaseOrderItemId).trim() : null;
      if (!purchaseOrderId) return jsonResponse({ ok: false, error: "purchaseOrderId is required." }, 400);

      const { data: po } = await supabaseAdmin
        .from("purchase_orders")
        .select("*")
        .eq("id", purchaseOrderId)
        .maybeSingle();
      if (!po) return jsonResponse({ ok: false, error: "Purchase Order not found." }, 404);

      const supId = String(po.supplier_user_id ?? po.fpo_id ?? "");
      const mfgId = String(po.manufacturer_id ?? po.owner_id ?? "");
      if (callerId !== supId && callerId !== mfgId) {
        return jsonResponse({ ok: false, error: "Forbidden: not a participant of this PO." }, 403);
      }

      const nowIso = new Date().toISOString();
      const shipmentId = buildShipmentIdFromPo(purchaseOrderId, purchaseOrderItemId);
      const { data: created, error: cErr } = await supabaseAdmin
        .from("new_delivery_shipments")
        .upsert(
          {
            id: shipmentId,
            purchase_order_id: purchaseOrderId,
            purchase_order_item_id: purchaseOrderItemId,
            supplier_user_id: supId,
            manufacturer_user_id: mfgId,
            supplier_business_name: String(po.fpo_name || "Verified Supplier"),
            manufacturer_business_name: String(po.manufacturer_name || "Manufacturer Partner"),
            product_name: String(body.productName ?? po.ingredient_name ?? po.raw_material ?? "Raw Material"),
            quality_grade: String(body.qualityGrade ?? po.quality_grade ?? "Grade A"),
            ordered_quantity: Number(body.orderedQuantity ?? po.quantity_ordered ?? po.quantity_kg ?? po.quantity ?? 1),
            unit: String(body.unit ?? po.unit ?? "kg"),
            current_status: "ORDER_CONFIRMED",
            delivery_address: String(body.deliveryAddress ?? po.delivery_address ?? "Manufacturer Warehouse"),
            order_date: nowIso.slice(0, 10),
            confirmed_at: nowIso,
            created_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: "id" }
        )
        .select("*")
        .single();

      if (cErr) return jsonResponse({ ok: false, error: cErr.message }, 409);

      const mapped = mapShipmentRow(created);
      await sendDeliveryNotification(supabaseAdmin, mapped, "ORDER_CONFIRMED");
      return jsonResponse({ ok: true, shipment: mapped }, 201);
    }

    // 4. Advance Delivery Stage (Supplier-only, sequential 5 stages)
    if (action === "advance") {
      const shipmentId = String(body.shipmentId ?? "").trim();
      if (!shipmentId) return jsonResponse({ ok: false, error: "Shipment ID is required." }, 400);

      const { data: row, error: fetchErr } = await supabaseAdmin
        .from("new_delivery_shipments")
        .select("*")
        .eq("id", shipmentId)
        .maybeSingle();

      if (fetchErr || !row) return jsonResponse({ ok: false, error: "Delivery shipment not found." }, 404);
      if (String(row.supplier_user_id) !== callerId) {
        return jsonResponse(
          { ok: false, error: "Only the assigned Supplier can advance delivery stages." },
          403
        );
      }

      const currentStatus = normalizeStage(row.current_status);
      if (currentStatus === "DELIVERED") {
        return jsonResponse(
          { ok: false, error: "Shipment is already Delivered and locked." },
          409
        );
      }

      const curIdx = STAGE_ORDER.indexOf(currentStatus);
      const nextStage = STAGE_ORDER[curIdx + 1];
      if (!nextStage) return jsonResponse({ ok: false, error: "No next delivery stage." }, 409);

      if (body.expectedNextStatus && normalizeStage(body.expectedNextStatus) !== nextStage) {
        return jsonResponse(
          {
            ok: false,
            error: `Stages cannot be skipped. Next valid stage is ${STAGE_META[nextStage].label}.`,
          },
          409
        );
      }

      const def = STAGE_META[nextStage];
      const nowIso = new Date().toISOString();
      const patch: Record<string, any> = {
        current_status: nextStage,
        [def.dbCol]: nowIso,
        updated_at: nowIso,
      };
      if (typeof body.vehicleDetails === "string" && body.vehicleDetails.trim()) {
        patch.vehicle_details = body.vehicleDetails.trim();
      }
      if (typeof body.transporterName === "string" && body.transporterName.trim()) {
        patch.transporter_name = body.transporterName.trim();
      }
      if (typeof body.driverContact === "string" && body.driverContact.trim()) {
        patch.driver_contact = body.driverContact.trim();
      }
      if (typeof body.packagesInfo === "string" && body.packagesInfo.trim()) {
        patch.packages_info = body.packagesInfo.trim();
      }
      if (typeof body.notes === "string" && body.notes.trim()) {
        patch.notes = body.notes.trim();
      }

      const { data: updated, error: updErr } = await supabaseAdmin
        .from("new_delivery_shipments")
        .update(patch)
        .eq("id", shipmentId)
        .eq("supplier_user_id", callerId)
        .select("*")
        .single();
      if (updErr || !updated) {
        return jsonResponse({ ok: false, error: updErr?.message || "Failed to update delivery." }, 500);
      }

      await supabaseAdmin.from("new_delivery_status_history").insert({
        shipment_id: shipmentId,
        previous_status: currentStatus,
        new_status: nextStage,
        updated_by: callerId,
        updated_by_name: String(updated.supplier_business_name ?? "Supplier"),
        notes: patch.notes || `${def.label} recorded by supplier.`,
        vehicle_details: updated.vehicle_details ?? null,
        updated_at: nowIso,
      });

      // Sync linked PO without regressing received POs
      const { data: linkedPo } = await supabaseAdmin
        .from("purchase_orders")
        .select("id, status")
        .eq("id", String(updated.purchase_order_id))
        .maybeSingle();
      if (
        linkedPo &&
        !["PARTIALLY_RECEIVED", "RECEIVED", "COMPLETED", "CANCELLED", "REJECTED"].includes(
          String(linkedPo.status ?? "").toUpperCase()
        )
      ) {
        const poPatch: Record<string, any> = { status: def.poSync, updated_at: nowIso };
        if (updated.vehicle_details) poPatch.dispatch_vehicle_ref = updated.vehicle_details;
        if (nextStage === "IN_TRANSIT") poPatch.dispatched_at = nowIso;
        if (nextStage === "DELIVERED") poPatch.delivered_at = nowIso;
        await supabaseAdmin
          .from("purchase_orders")
          .update(poPatch)
          .eq("id", String(updated.purchase_order_id));
      }

      const { data: histRows } = await supabaseAdmin
        .from("new_delivery_status_history")
        .select("*")
        .eq("shipment_id", shipmentId)
        .order("updated_at", { ascending: false });

      const mapped = mapShipmentRow(updated, histRows ?? []);
      await sendDeliveryNotification(supabaseAdmin, mapped, nextStage);

      return jsonResponse({ ok: true, migrationPending: false, shipment: mapped, history: mapped.history });
    }

    // 5. Update Transport / Vehicle Details (Supplier-only)
    if (action === "update_details") {
      const shipmentId = String(body.shipmentId ?? "").trim();
      const { data: row } = await supabaseAdmin
        .from("new_delivery_shipments")
        .select("*")
        .eq("id", shipmentId)
        .maybeSingle();
      if (!row) return jsonResponse({ ok: false, error: "Delivery shipment not found." }, 404);
      if (String(row.supplier_user_id) !== callerId) {
        return jsonResponse({ ok: false, error: "Only the assigned Supplier can update transport details." }, 403);
      }

      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (body.vehicleDetails !== undefined) patch.vehicle_details = String(body.vehicleDetails).trim() || null;
      if (body.transporterName !== undefined) patch.transporter_name = String(body.transporterName).trim() || null;
      if (body.driverContact !== undefined) patch.driver_contact = String(body.driverContact).trim() || null;
      if (body.packagesInfo !== undefined) patch.packages_info = String(body.packagesInfo).trim() || null;
      if (body.originAddress !== undefined) patch.origin_address = String(body.originAddress).trim() || null;
      if (body.deliveryAddress !== undefined) patch.delivery_address = String(body.deliveryAddress).trim() || null;
      if (body.notes !== undefined) patch.notes = String(body.notes).trim() || null;

      const { data: updated, error: updErr } = await supabaseAdmin
        .from("new_delivery_shipments")
        .update(patch)
        .eq("id", shipmentId)
        .eq("supplier_user_id", callerId)
        .select("*")
        .single();
      if (updErr || !updated) {
        return jsonResponse({ ok: false, error: updErr?.message || "Unable to update shipment details." }, 500);
      }

      if (patch.vehicle_details) {
        await supabaseAdmin
          .from("purchase_orders")
          .update({ dispatch_vehicle_ref: patch.vehicle_details, updated_at: patch.updated_at })
          .eq("id", String(updated.purchase_order_id));
      }

      return jsonResponse({ ok: true, shipment: mapShipmentRow(updated) });
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Delivery tracking operation failed." },
      500
    );
  }
});
