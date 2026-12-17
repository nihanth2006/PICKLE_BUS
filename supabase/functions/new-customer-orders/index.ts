import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@^1.17.1";
import {
  authenticateRequestUser,
  binaryResponse,
  handleCors,
  isIgnorableSchemaError,
  jsonResponse,
  parseJsonBody,
  resolveActorContext,
} from "../_shared/newSupabaseAuth.ts";
import {
  formatWeightFromGrams,
  generateInvoiceNumber,
  insertOrderStatusHistory,
  loadApprovedManufacturerDirectory,
  parseSizeWeightGrams,
  resolveCustomerProfileSnapshot,
  resolveProductManufacturerAssignments,
  upsertDeduplicatedNotification,
} from "../_shared/customerOrders.ts";

type OrderStatus =
  | "NEW_ORDER"
  | "CONFIRMED"
  | "PREPARING"
  | "READY_FOR_DISPATCH"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "DISPATCHED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED"
  | "DELIVERY_FAILED"
  | "RETURN_REQUESTED"
  | "RETURNED";

const STATUS_LABELS: Record<OrderStatus, string> = {
  NEW_ORDER: "New Order",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY_FOR_DISPATCH: "Ready for Dispatch",
  PICKED_UP: "Picked Up",
  IN_TRANSIT: "In Transit",
  DISPATCHED: "Dispatched",
  OUT_FOR_DELIVERY: "In Transit",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
  DELIVERY_FAILED: "Delivery Failed",
  RETURN_REQUESTED: "Return Requested",
  RETURNED: "Returned",
};

function normalizeOrderStatus(raw: unknown): OrderStatus {
  const s = String(raw ?? "").trim().toUpperCase().replace(/[\s-]+/g, "_");
  switch (s) {
    case "NEW":
    case "NEW_ORDER":
    case "PENDING":
    case "PLACED":
      return "NEW_ORDER";
    case "CONFIRMED":
    case "ACCEPTED":
    case "SUCCESS":
      return "CONFIRMED";
    case "PREPARING":
    case "PACKING":
    case "PACKED":
    case "PROCESSING":
      return "PREPARING";
    case "READY":
    case "READY_FOR_DISPATCH":
      return "READY_FOR_DISPATCH";
    case "PICKED_UP":
    case "PICKEDUP":
      return "PICKED_UP";
    case "IN_TRANSIT":
    case "INTRANSIT":
      return "IN_TRANSIT";
    case "DISPATCHED":
    case "SHIPPED":
      return "DISPATCHED";
    case "OUT_FOR_DELIVERY":
      return "OUT_FOR_DELIVERY";
    case "DELIVERED":
    case "COMPLETED":
      return "DELIVERED";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELLED";
    case "REJECTED":
      return "REJECTED";
    case "DELIVERY_FAILED":
      return "DELIVERY_FAILED";
    case "RETURN_REQUESTED":
      return "RETURN_REQUESTED";
    case "RETURNED":
      return "RETURNED";
    default:
      return "NEW_ORDER";
  }
}

function getOrderStatusLabel(status: OrderStatus): string {
  return STATUS_LABELS[status] || status;
}

function validateOrderStatusTransition(params: {
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  actorRole: "customer" | "manufacturer" | "admin";
  deliveryConfirmationSource?: string;
}): { allowed: boolean; error?: string; shouldFinalizeStock?: boolean; shouldReleaseStock?: boolean } {
  const { fromStatus, toStatus, actorRole, deliveryConfirmationSource } = params;
  if (fromStatus === toStatus) {
    return { allowed: false, error: `Order is already in ${getOrderStatusLabel(toStatus)} state.` };
  }
  if (["DELIVERED", "CANCELLED", "REJECTED", "RETURNED"].includes(fromStatus)) {
    return { allowed: false, error: `Order in ${getOrderStatusLabel(fromStatus)} state cannot be changed.` };
  }
  if (actorRole === "customer") {
    if (toStatus !== "CANCELLED") {
      return { allowed: false, error: "Customers can only cancel eligible orders." };
    }
    if (fromStatus !== "NEW_ORDER" && fromStatus !== "CONFIRMED") {
      return {
        allowed: false,
        error: "Orders can only be cancelled before preparation starts.",
      };
    }
    return { allowed: true, shouldReleaseStock: true };
  }

  const allowedMap: Record<OrderStatus, OrderStatus[]> = {
    NEW_ORDER: ["CONFIRMED", "REJECTED", "CANCELLED"],
    CONFIRMED: ["PREPARING", "CANCELLED"],
    PREPARING: ["READY_FOR_DISPATCH", "CANCELLED"],
    READY_FOR_DISPATCH: ["PICKED_UP", "DISPATCHED", "CANCELLED"],
    PICKED_UP: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"],
    DISPATCHED: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERY_FAILED"],
    IN_TRANSIT: ["DELIVERED", "DELIVERY_FAILED"],
    OUT_FOR_DELIVERY: ["DELIVERED", "DELIVERY_FAILED"],
    DELIVERY_FAILED: ["IN_TRANSIT", "OUT_FOR_DELIVERY", "RETURNED"],
    DELIVERED: ["RETURN_REQUESTED"],
    RETURN_REQUESTED: ["RETURNED"],
    CANCELLED: [],
    REJECTED: [],
    RETURNED: [],
  };

  if (!allowedMap[fromStatus]?.includes(toStatus)) {
    return {
      allowed: false,
      error: `Invalid status transition from ${getOrderStatusLabel(fromStatus)} to ${getOrderStatusLabel(toStatus)}. Stages cannot be skipped.`,
    };
  }

  if (toStatus === "DELIVERED") {
    const src = String(deliveryConfirmationSource ?? "").trim().toUpperCase();
    if (src !== "MANUFACTURER_DIRECT" && src !== "COURIER_CONFIRMED") {
      return {
        allowed: false,
        error: "Delivery confirmation source (Manufacturer Direct or Courier Confirmed) is required.",
      };
    }
  }

  return {
    allowed: true,
    shouldFinalizeStock:
      toStatus === "PICKED_UP" || toStatus === "DISPATCHED" || toStatus === "DELIVERED",
    shouldReleaseStock: toStatus === "CANCELLED" || toStatus === "REJECTED",
  };
}

function buildOrderTrackingTimeline(input: Record<string, any>) {
  const status = normalizeOrderStatus(input.status);
  const useLegacyDispatched =
    status === "DISPATCHED" || (Boolean(input.dispatchedAt) && !input.pickedUpAt && status !== "PICKED_UP");
  const steps = [
    { key: "NEW_ORDER", label: "New Order", ts: input.createdAt },
    { key: "CONFIRMED", label: "Confirmed", ts: input.confirmedAt },
    { key: "PREPARING", label: "Preparing", ts: input.preparingAt },
    { key: "READY_FOR_DISPATCH", label: "Ready for Dispatch", ts: input.readyForDispatchAt },
    {
      key: useLegacyDispatched ? "DISPATCHED" : "PICKED_UP",
      label: useLegacyDispatched ? "Dispatched" : "Picked Up",
      ts: input.pickedUpAt || input.dispatchedAt,
    },
    { key: "IN_TRANSIT", label: "In Transit", ts: input.outForDeliveryAt },
    { key: "DELIVERED", label: "Delivered", ts: input.deliveredAt },
  ];

  const mappedStatus =
    status === "DISPATCHED"
      ? useLegacyDispatched
        ? "DISPATCHED"
        : "PICKED_UP"
      : status === "OUT_FOR_DELIVERY"
      ? "IN_TRANSIT"
      : status;

  const orderIndex = steps.findIndex((s) => s.key === mappedStatus);
  const isExceptional = orderIndex === -1;

  const timeline = steps.map((s, idx) => {
    const completed = isExceptional ? Boolean(s.ts) || idx === 0 : orderIndex >= idx;
    const current = !isExceptional && orderIndex === idx;
    let note: string | undefined;
    if ((s.key === "PICKED_UP" || s.key === "DISPATCHED") && (input.courierPartner || input.trackingId)) {
      note = [
        input.courierPartner ? `Courier: ${input.courierPartner}` : "",
        input.trackingId ? `Tracking ID: ${input.trackingId}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (s.key === "DELIVERED" && completed && (input.deliveryConfirmationSource || input.deliveryProofNote)) {
      note = [input.deliveryConfirmationSource, input.deliveryProofNote].filter(Boolean).join(" · ");
    }
    return {
      key: s.key,
      label: s.label,
      timestamp: s.ts ? String(s.ts).slice(0, 16) : completed ? "Completed" : "Pending",
      completed,
      current,
      ...(note ? { note } : {}),
    };
  });

  if (isExceptional) {
    const exceptTs =
      status === "CANCELLED"
        ? input.cancelledAt
        : status === "REJECTED"
        ? input.rejectedAt
        : status === "RETURNED"
        ? input.returnedAt
        : null;
    timeline.push({
      key: status,
      label: getOrderStatusLabel(status),
      timestamp: exceptTs ? String(exceptTs).slice(0, 16) : "Recorded",
      completed: true,
      current: true,
    });
  }

  return timeline;
}

function roundKg(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function hydrateManagedOrderRow(
  row: any,
  mfgDirectory: Map<string, any>,
  fallbackMfg?: any,
  dbOrderItems?: any[],
  batchAllocations?: any[],
  statusHistory?: any[]
) {
  const jsonItems = Array.isArray(row.items) ? row.items : [];
  let sourceItems: any[] = jsonItems;
  if (Array.isArray(dbOrderItems) && dbOrderItems.length > 0) {
    const dbMapped = dbOrderItems.map((oi: any) => {
      const matchedJson = jsonItems.find(
        (ji: any) =>
          String(ji.productId ?? ji.product_id ?? "") === String(oi.product_id ?? "") &&
          String(ji.sizeLabel ?? ji.size_label ?? "500 g") === String(oi.size_label ?? "500 g")
      );
      return {
        productId: String(oi.product_id ?? ""),
        name: String(oi.product_name || matchedJson?.name || "Pickle"),
        maker: String(oi.maker || matchedJson?.maker || "MA INTI PACHALLU"),
        sizeLabel: String(oi.size_label || matchedJson?.sizeLabel || "500 g"),
        weightGrams: Number(
          oi.weight_grams ||
            matchedJson?.weightGrams ||
            parseSizeWeightGrams(oi.size_label || "500 g")
        ),
        unitPrice: Number(oi.unit_price ?? matchedJson?.unitPrice ?? 0),
        quantity: Number(oi.quantity ?? matchedJson?.quantity ?? 1),
        lineTotal: Number(
          oi.item_subtotal ||
            matchedJson?.lineTotal ||
            Number(oi.unit_price ?? 0) * Number(oi.quantity ?? 1)
        ),
        image: String(oi.image || matchedJson?.image || ""),
        manufacturerId: oi.manufacturer_id || matchedJson?.manufacturerId || row.manufacturer_id || null,
        batchId: oi.batch_id ? String(oi.batch_id) : matchedJson?.batchId ?? null,
        batchNumber: oi.batch_number ? String(oi.batch_number) : matchedJson?.batchNumber ?? null,
        preservationRecordId: oi.preservation_record_id
          ? String(oi.preservation_record_id)
          : matchedJson?.preservationRecordId ?? null,
        itemStatus: oi.item_status ? String(oi.item_status) : undefined,
      };
    });
    const extraJsonItems = jsonItems.filter(
      (ji: any) =>
        !dbOrderItems.some(
          (oi: any) =>
            String(oi.product_id ?? "") === String(ji.productId ?? ji.product_id ?? "") &&
            String(oi.size_label ?? "500 g") === String(ji.sizeLabel ?? ji.size_label ?? "500 g")
        )
    );
    sourceItems = [...dbMapped, ...extraJsonItems];
  }

  const allocs = Array.isArray(batchAllocations) ? batchAllocations : [];

  const items = sourceItems.map((it: any) => {
    const qty = Math.max(1, Math.floor(Number(it.quantity ?? 1)));
    const unitPrice = Math.max(0, Math.round(Number(it.unitPrice ?? it.unit_price ?? 0)));
    const sizeLabel = String(it.sizeLabel ?? it.size_label ?? "500 g");
    const weightGrams = Number(it.weightGrams ?? it.weight_grams ?? parseSizeWeightGrams(sizeLabel));
    const pid = String(it.productId ?? it.product_id ?? "");
    const matchingAlloc = allocs.find(
      (a: any) =>
        a.allocationStatus !== "RESTORED" &&
        a.allocationStatus !== "CANCELLED" &&
        (String(a.productId) === pid ||
          String(a.productName || "").toLowerCase() === String(it.name || it.product_name || "").toLowerCase())
    );
    const resolvedBatchNum =
      it.batchNumber ||
      it.batch_number ||
      matchingAlloc?.batchCode ||
      null;
    const resolvedBatchId =
      it.batchId ||
      it.batch_id ||
      matchingAlloc?.productionBatchId ||
      matchingAlloc?.preservationRecordId ||
      null;

    return {
      productId: pid,
      name: String(it.name ?? it.product_name ?? "Pickle"),
      maker: String(it.maker ?? "MA INTI PACHALLU"),
      sizeLabel,
      weightGrams,
      unitPrice,
      quantity: qty,
      lineTotal: Number(it.lineTotal ?? it.item_subtotal ?? unitPrice * qty),
      image: String(it.image ?? ""),
      manufacturerId: it.manufacturerId ?? it.manufacturer_id ?? row.manufacturer_id ?? null,
      batchId: resolvedBatchId ? String(resolvedBatchId) : null,
      batchNumber: resolvedBatchNum ? String(resolvedBatchNum) : null,
      preservationRecordId:
        it.preservationRecordId || it.preservation_record_id || matchingAlloc?.preservationRecordId || null,
      itemStatus: it.itemStatus ? String(it.itemStatus) : undefined,
    };
  });

  const totalWeightGrams = items.reduce((s: number, it: any) => s + it.weightGrams * it.quantity, 0);
  const status = normalizeOrderStatus(row.status);
  const mfgId = row.manufacturer_id ? String(row.manufacturer_id) : fallbackMfg?.userId ?? null;
  const mfgInfo = (mfgId && mfgDirectory.get(mfgId)) || fallbackMfg || null;
  const orderNumber = String(row.order_number || row.id || "PP-ORDER");
  const invoiceNumber = String(row.invoice_number || generateInvoiceNumber(orderNumber));
  const createdAt = String(row.created_at || new Date().toISOString());

  return {
    id: String(row.id),
    orderNumber,
    checkoutGroupId: row.checkout_group_id ? String(row.checkout_group_id) : null,
    customerId: String(row.user_id ?? ""),
    customerProfileId: row.customer_profile_id ? String(row.customer_profile_id) : String(row.user_id ?? ""),
    customerName: String(row.customer_name || "Customer"),
    customerPhone: String(row.customer_phone || ""),
    customerEmail: String(row.customer_email || ""),
    manufacturerId: mfgId,
    manufacturerProfileId: row.manufacturer_profile_id
      ? String(row.manufacturer_profile_id)
      : mfgInfo?.profileId ?? null,
    manufacturerName: mfgInfo?.businessName || items[0]?.maker || "MA INTI PACHALLU Partner",
    status,
    statusLabel: getOrderStatusLabel(status),
    paymentMethod: String(row.payment_method || "Cash on Delivery"),
    paymentStatus: String(row.payment_status || (row.paid_at ? "SUCCESS" : "PENDING")),
    transactionRef: String(row.razorpay_payment_id || row.razorpay_order_id || ""),
    deliveryAddress: String(row.address || ""),
    dateLabel: String(row.date_label || createdAt.slice(0, 10)),
    expectedDate: String(row.expected_date || ""),
    items,
    subtotal: Number(row.subtotal ?? 0),
    deliveryCharge: Number(row.delivery_charge ?? 0),
    discount: Number(row.discount ?? 0),
    tax: Number(row.tax ?? 0),
    total: Number(row.total ?? 0),
    totalWeightGrams,
    totalWeightLabel: formatWeightFromGrams(totalWeightGrams),
    invoiceNumber,
    courierPartner: String(row.courier_partner || ""),
    trackingId: String(row.tracking_id || ""),
    dispatchNotes: String(row.dispatch_notes || ""),
    deliveryConfirmationSource: String(row.delivery_confirmation_source || ""),
    deliveryProofNote: String(row.delivery_proof_note || ""),
    createdAt,
    confirmedAt: row.confirmed_at ?? null,
    preparingAt: row.preparing_at ?? null,
    readyForDispatchAt: row.ready_for_dispatch_at ?? null,
    pickedUpAt: row.picked_up_at ?? null,
    dispatchedAt: row.dispatched_at ?? null,
    outForDeliveryAt: row.out_for_delivery_at ?? null,
    deliveredAt: row.delivered_at ?? null,
    cancelledAt: row.cancelled_at ?? null,
    rejectedAt: row.rejected_at ?? null,
    returnedAt: row.returned_at ?? null,
    timeline: buildOrderTrackingTimeline({
      status,
      createdAt,
      confirmedAt: row.confirmed_at,
      preparingAt: row.preparing_at,
      readyForDispatchAt: row.ready_for_dispatch_at,
      pickedUpAt: row.picked_up_at,
      dispatchedAt: row.dispatched_at,
      outForDeliveryAt: row.out_for_delivery_at,
      deliveredAt: row.delivered_at,
      cancelledAt: row.cancelled_at,
      rejectedAt: row.rejected_at,
      returnedAt: row.returned_at,
      courierPartner: row.courier_partner,
      trackingId: row.tracking_id,
      deliveryConfirmationSource: row.delivery_confirmation_source,
      deliveryProofNote: row.delivery_proof_note,
    }),
    batchAllocations: allocs,
    ...(Array.isArray(statusHistory) ? { statusHistory } : {}),
  };
}

function projectOrderForManufacturer(
  hydrated: any,
  callerId: string,
  isPrimaryMfg: boolean,
  mfgDirectory: Map<string, any>
) {
  const allItems: any[] = Array.isArray(hydrated.items) ? hydrated.items : [];
  const hasMultipleMfgs =
    new Set(allItems.map((i) => String(i.manufacturerId || "")).filter(Boolean)).size > 1;

  if (!hasMultipleMfgs) {
    return hydrated;
  }

  const mfgItems = allItems.filter(
    (it) =>
      String(it.manufacturerId || "") === callerId ||
      (!it.manufacturerId && isPrimaryMfg)
  );
  if (mfgItems.length === 0) return hydrated;

  const mfgSubtotal = mfgItems.reduce((s, it) => s + Number(it.lineTotal ?? 0), 0);
  const totalWeightGrams = mfgItems.reduce(
    (s, it) => s + Number(it.weightGrams ?? 500) * Number(it.quantity ?? 1),
    0
  );
  const mfgInfo = mfgDirectory.get(callerId);
  const ownedAllocations = (hydrated.batchAllocations ?? []).filter((a: any) =>
    mfgItems.some((it) => it.productId === a.productId)
  );

  return {
    ...hydrated,
    manufacturerId: callerId,
    manufacturerName: mfgInfo?.businessName || hydrated.manufacturerName,
    items: mfgItems,
    subtotal: mfgSubtotal,
    total: mfgSubtotal,
    totalWeightGrams,
    totalWeightLabel: formatWeightFromGrams(totalWeightGrams),
    batchAllocations: ownedAllocations,
  };
}

async function loadOrderItemsForOrders(supabaseAdmin: any, orderIds: string[]) {
  const map = new Map<string, any[]>();
  const cleanIds = Array.from(new Set(orderIds.filter(Boolean)));
  if (cleanIds.length === 0) return map;
  const { data, error } = await supabaseAdmin
    .from("order_items")
    .select("*")
    .in("order_id", cleanIds)
    .order("created_at", { ascending: true });
  if (error || !Array.isArray(data)) return map;
  for (const row of data) {
    const oid = String(row.order_id ?? "");
    if (!oid) continue;
    const list = map.get(oid) ?? [];
    list.push(row);
    map.set(oid, list);
  }
  return map;
}

async function loadOrderStatusHistoryForOrder(supabaseAdmin: any, orderId: string) {
  if (!orderId) return [];
  const { data, error } = await supabaseAdmin
    .from("new_order_status_history")
    .select("*")
    .eq("order_id", orderId)
    .order("changed_at", { ascending: true });
  if (error || !Array.isArray(data)) return [];
  return data.map((h: any) => ({
    id: String(h.id),
    orderId: String(h.order_id),
    orderItemId: h.order_item_id ? String(h.order_item_id) : null,
    previousStatus: h.previous_status ? String(h.previous_status) : null,
    newStatus: String(h.new_status),
    changedByUserId: h.changed_by_user_id ? String(h.changed_by_user_id) : null,
    changedByRole: String(h.changed_by_role || "system"),
    changedAt: String(h.changed_at || ""),
    notes: String(h.notes || ""),
  }));
}

async function loadBatchAllocationsForOrders(supabaseAdmin: any, orderIds: string[]) {
  const map = new Map<string, any[]>();
  const cleanIds = Array.from(new Set(orderIds.filter(Boolean)));
  if (cleanIds.length === 0) return map;

  const { data, error } = await supabaseAdmin
    .from("new_batch_allocations")
    .select("*")
    .in("order_id", cleanIds)
    .order("preservation_start_date", { ascending: true });

  if (error || !Array.isArray(data)) return map;
  for (const row of data) {
    const mapped = {
      id: String(row.id),
      orderId: String(row.order_id),
      orderNumber: String(row.order_number || row.order_id),
      preservationRecordId: String(row.preservation_record_id),
      batchCode: String(row.preservation_batch_code || row.preservation_record_id),
      productionBatchId: row.production_batch_id ? String(row.production_batch_id) : null,
      productId: String(row.product_id ?? ""),
      productName: String(row.product_name ?? "Pickle"),
      preservationStartDate: String(row.preservation_start_date ?? "").slice(0, 10),
      allocatedQuantityKg: roundKg(Number(row.allocated_quantity_kg ?? 0)),
      unit: String(row.unit ?? "kg"),
      allocationStatus: String(row.allocation_status ?? "ALLOCATED").toUpperCase(),
      dispatchReference: String(row.dispatch_reference ?? ""),
      allocatedAt: String(row.allocated_at ?? ""),
      dispatchedAt: row.dispatched_at ? String(row.dispatched_at) : null,
      restoredAt: row.restored_at ? String(row.restored_at) : null,
    };
    const list = map.get(mapped.orderId) ?? [];
    list.push(mapped);
    map.set(mapped.orderId, list);
  }
  return map;
}

async function loadManufacturerAvailableBatches(supabaseAdmin: any, manufacturerUserId: string, isSuperAdmin: boolean) {
  const batches: Array<{
    batchId: string;
    batchNumber: string;
    preservationRecordId: string | null;
    productId: string;
    productName: string;
    source: "preservation" | "production_batches" | "new_production_batches";
    status: string;
    availableKg: number | null;
    date: string;
  }> = [];

  const [presRes, prodBatchRes, newProdBatchRes] = await Promise.all([
    isSuperAdmin
      ? supabaseAdmin.from("new_preservation_records").select("*").order("preservation_start_date", { ascending: true })
      : supabaseAdmin
          .from("new_preservation_records")
          .select("*")
          .eq("manufacturer_id", manufacturerUserId)
          .order("preservation_start_date", { ascending: true }),
    isSuperAdmin
      ? supabaseAdmin.from("production_batches").select("*").order("created_at", { ascending: false })
      : supabaseAdmin
          .from("production_batches")
          .select("*")
          .eq("owner_id", manufacturerUserId)
          .order("created_at", { ascending: false }),
    supabaseAdmin.from("new_production_batches").select("*").order("created_at", { ascending: false }),
  ]);

  const seenCodes = new Set<string>();
  if (!presRes.error && Array.isArray(presRes.data)) {
    for (const pr of presRes.data) {
      const code = String(pr.preservation_batch_code || pr.batch_id || pr.id || "").trim();
      if (!code || String(pr.fifo_status || "").toUpperCase() === "CANCELLED") continue;
      seenCodes.add(code);
      batches.push({
        batchId: String(pr.batch_id || pr.id),
        batchNumber: code,
        preservationRecordId: String(pr.id),
        productId: String(pr.product_id || ""),
        productName: String(pr.product_name || "Pickle"),
        source: "preservation",
        status: String(pr.fifo_status || pr.maturation_status || "RELEASED"),
        availableKg: pr.available_quantity_kg != null ? Number(pr.available_quantity_kg) : null,
        date: String(pr.preservation_start_date || pr.created_at || "").slice(0, 10),
      });
    }
  }

  if (!prodBatchRes.error && Array.isArray(prodBatchRes.data)) {
    for (const pb of prodBatchRes.data) {
      const code = String(pb.id || "").trim();
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);
      batches.push({
        batchId: code,
        batchNumber: code,
        preservationRecordId: null,
        productId: String(pb.product_id || ""),
        productName: String(pb.product_name || "Pickle"),
        source: "production_batches",
        status: String(pb.status || "ACTIVE"),
        availableKg: pb.actual_kg != null ? Number(pb.actual_kg) : Number(pb.target_kg ?? 0),
        date: String(pb.started_at || pb.created_at || "").slice(0, 10),
      });
    }
  }

  if (!newProdBatchRes.error && Array.isArray(newProdBatchRes.data)) {
    for (const npb of newProdBatchRes.data) {
      const code = String(npb.batch_id || npb.id || "").trim();
      if (!code || seenCodes.has(code)) continue;
      // If verified_by exists and isn't caller (unless superAdmin or no owner column), filter safely when possible
      seenCodes.add(code);
      batches.push({
        batchId: String(npb.batch_id || npb.id),
        batchNumber: code,
        preservationRecordId: null,
        productId: String(npb.product_id || ""),
        productName: String(npb.pickle_name || "Pickle"),
        source: "new_production_batches",
        status: String(npb.status || "VERIFIED_AND_STARTED"),
        availableKg: null,
        date: String(npb.verified_date || npb.created_at || "").slice(0, 10),
      });
    }
  }

  return batches;
}

async function generateInvoicePdfBytes(invoice: Record<string, any>): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let y = 795;
  const draw = (text: string, x: number, size = 10, bold = false, color = rgb(0.12, 0.14, 0.16)) => {
    const safe = String(text ?? "").replace(/₹/g, "Rs. ");
    page.drawText(safe, { x, y, size, font: bold ? fontBold : fontRegular, color });
  };

  draw("MA INTI PACHALLU · PICKLEPRO INVOICE", 45, 16, true, rgb(0.14, 0.36, 0.23));
  y -= 24;
  draw(`Invoice No: ${invoice.invoiceNumber || ""}`, 45, 10, true);
  draw(`Order No: ${invoice.orderNumber || invoice.orderId || ""}`, 320, 10, true);
  y -= 16;
  draw(`Date: ${String(invoice.invoiceDate || "").slice(0, 10)}`, 45, 9);
  draw(`Payment: ${invoice.paymentMethod || ""} (${invoice.paymentStatus || ""})`, 320, 9);
  y -= 26;

  draw("Manufacturer:", 45, 10, true);
  draw("Customer:", 320, 10, true);
  y -= 15;
  draw(String(invoice.manufacturer?.businessName || "MA INTI PACHALLU Partner"), 45, 9);
  draw(String(invoice.customer?.name || "Customer"), 320, 9);
  y -= 14;
  draw(String(invoice.manufacturer?.address || "").slice(0, 48), 45, 8);
  draw(String(invoice.customer?.deliveryAddress || "").slice(0, 48), 320, 8);
  y -= 28;

  draw("Item", 45, 10, true);
  draw("Pack", 260, 10, true);
  draw("Qty", 340, 10, true);
  draw("Rate", 400, 10, true);
  draw("Amount", 480, 10, true);
  y -= 16;

  for (const item of invoice.items ?? []) {
    if (y < 120) break;
    draw(String(item.productName || item.name || "").slice(0, 34), 45, 9);
    draw(String(item.sizeLabel || "500 g"), 260, 9);
    draw(String(item.quantity || 1), 340, 9);
    draw(`Rs. ${item.unitPrice || 0}`, 400, 9);
    draw(`Rs. ${item.lineTotal || 0}`, 480, 9);
    y -= 16;
  }

  y -= 14;
  draw(`Subtotal: Rs. ${invoice.subtotal || 0}`, 380, 10, false);
  y -= 15;
  if (Number(invoice.discountAmount || 0) > 0) {
    draw(`Discount: -Rs. ${invoice.discountAmount}`, 380, 10, false);
    y -= 15;
  }
  if (Number(invoice.taxAmount || 0) > 0) {
    draw(`Tax: Rs. ${invoice.taxAmount}`, 380, 10, false);
    y -= 15;
  }
  if (Number(invoice.deliveryCharge || 0) > 0) {
    draw(`Delivery: Rs. ${invoice.deliveryCharge}`, 380, 10, false);
    y -= 15;
  }
  draw(`Grand Total: Rs. ${invoice.grandTotal || 0}`, 380, 12, true, rgb(0.14, 0.36, 0.23));

  return await pdfDoc.save();
}

function buildInvoiceSnapshot(order: any, mfgInfo: any) {
  const paid =
    String(order.paymentStatus || "").toUpperCase() === "SUCCESS" ||
    String(order.paymentStatus || "").toUpperCase() === "PAID";
  return {
    invoiceNumber: order.invoiceNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    invoiceDate: order.createdAt,
    manufacturer: {
      businessName: mfgInfo?.businessName || order.manufacturerName || "MA INTI PACHALLU Partner",
      address: mfgInfo?.address || "Authorized PicklePro Manufacturing Unit",
      contactPhone: mfgInfo?.contactPhone || "",
      contactEmail: mfgInfo?.contactEmail || "",
      gstin: mfgInfo?.gstin || "",
      fssai: mfgInfo?.fssai || "",
    },
    customer: {
      name: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      deliveryAddress: order.deliveryAddress,
    },
    items: (order.items ?? []).map((it: any) => ({
      productId: it.productId,
      productName: it.name,
      sizeLabel: it.sizeLabel,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      lineTotal: it.lineTotal,
      ...(it.batchNumber ? { batchNumber: it.batchNumber } : {}),
    })),
    subtotal: order.subtotal,
    taxAmount: order.tax,
    taxLabel: order.tax > 0 ? "Applicable Tax" : "Tax (Not Configured / Exempt)",
    deliveryCharge: order.deliveryCharge || 0,
    discountAmount: order.discount || 0,
    grandTotal: order.total,
    amountPaid: paid ? order.total : 0,
    amountDue: paid ? 0 : order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    transactionRef: order.transactionRef || "",
  };
}

function buildManufacturerSummary(orders: any[]) {
  return {
    totalOrders: orders.length,
    newOrders: orders.filter((o) => o.status === "NEW_ORDER").length,
    confirmed: orders.filter((o) => o.status === "CONFIRMED").length,
    preparing: orders.filter((o) => o.status === "PREPARING").length,
    readyForDispatch: orders.filter((o) => o.status === "READY_FOR_DISPATCH").length,
    pickedUp: orders.filter((o) => o.status === "PICKED_UP" || o.status === "DISPATCHED").length,
    inTransit: orders.filter((o) => o.status === "IN_TRANSIT" || o.status === "OUT_FOR_DELIVERY").length,
    delivered: orders.filter((o) => o.status === "DELIVERED").length,
    cancelled: orders.filter((o) => ["CANCELLED", "REJECTED", "RETURNED"].includes(o.status)).length,
    inProgress: orders.filter((o) =>
      ["CONFIRMED", "PREPARING", "READY_FOR_DISPATCH"].includes(o.status)
    ).length,
  };
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await authenticateRequestUser(req);
  if (!auth.ok) return auth.response;

  const { supabaseAdmin, user } = auth;
  const callerId = user.id;
  const url = new URL(req.url);
  const body = req.method === "GET" ? {} : await parseJsonBody<Record<string, any>>(req);
  const action = String(body.action ?? url.searchParams.get("action") ?? "my_orders")
    .trim()
    .toLowerCase();

  try {
    // 1. Place Customer Order (Single order preserving multi-manufacturer items via order_items)
    if (action === "place") {
      const rawItems = Array.isArray(body.items) ? body.items : [];
      const address = String(body.address ?? "").trim().slice(0, 600);
      const paymentMethod =
        String(body.paymentMethod ?? "Cash on Delivery").trim().slice(0, 60) || "Cash on Delivery";
      const promoCode = String(body.promoCode ?? "").trim().slice(0, 40);
      const rawDelivery = Number(body.deliveryCharge ?? 0);
      const deliveryCharge = Number.isFinite(rawDelivery)
        ? Math.max(0, Math.min(5000, Math.round(rawDelivery)))
        : 0;

      if (!address || address.length < 5) {
        return jsonResponse({ ok: false, error: "Please provide a complete delivery address." }, 400);
      }
      if (rawItems.length === 0) {
        return jsonResponse({ ok: false, error: "Your cart is empty. Please add at least one pickle." }, 400);
      }
      if (rawItems.length > 50) {
        return jsonResponse({ ok: false, error: "Order cannot exceed 50 line items." }, 400);
      }

      const productIds = Array.from(
        new Set<string>(rawItems.map((it: any) => String(it?.productId ?? "").trim()).filter(Boolean))
      );
      if (productIds.length === 0) {
        return jsonResponse({ ok: false, error: "Order items are missing valid product IDs." }, 400);
      }

      const [{ data: catalogRows }, { data: lotRows }] = await Promise.all([
        supabaseAdmin
          .from("customer_products")
          .select("*")
          .in("id", productIds),
        supabaseAdmin
          .from("finished_inventory_lots")
          .select("*")
          .in("product_id", productIds),
      ]);

      const catalogMap = new Map<string, any>((catalogRows ?? []).map((r: any) => [String(r.id), r]));
      const todayIso = new Date().toISOString().split("T")[0];
      const lotStatsByProduct = new Map<string, { hasLots: boolean; sellableJars: number }>();
      for (const lot of lotRows ?? []) {
        const pid = String(lot.product_id || "");
        if (!pid) continue;
        const entry = lotStatsByProduct.get(pid) || { hasLots: false, sellableJars: 0 };
        entry.hasLots = true;
        const published = lot.published_to_customer_shop !== false && lot.published_to_shop !== false;
        const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
        const releaseStr = String(lot.release_status ?? lot.status ?? "").toUpperCase();
        const released = !releaseStr || releaseStr === "RELEASED" || releaseStr === "PUBLISHED";
        if (published && notExpired && released) {
          const remaining = Math.max(
            0,
            Number(lot.accepted_jars || 0) - Number(lot.reserved_jars || 0) - Number(lot.sold_jars || 0)
          );
          entry.sellableJars += remaining;
        }
        lotStatsByProduct.set(pid, entry);
      }

      const { productToMfg, directory, primaryMfg } = await resolveProductManufacturerAssignments(
        supabaseAdmin,
        productIds
      );

      const allOrderItems: any[] = [];
      const itemsByMfg = new Map<string, any[]>();
      const requestedQtyByProduct = new Map<string, number>();
      const unavailableItems: Array<{ productId: string; name: string; reason: string }> = [];

      for (let idx = 0; idx < rawItems.length; idx++) {
        const it = rawItems[idx];
        const pid = String(it?.productId ?? "").trim();
        if (!pid) {
          return jsonResponse(
            { ok: false, error: `Invalid cart item at position ${idx + 1}: missing product ID.` },
            400
          );
        }

        const qty = Number(it?.quantity ?? 0);
        if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty <= 0 || qty > 500) {
          return jsonResponse(
            { ok: false, error: `Invalid quantity for item "${String(it?.name || pid)}".` },
            400
          );
        }

        const cat = catalogMap.get(pid);
        const itemName = String(cat?.name || it?.name || "Pickle").trim();
        const totalReqForProduct = (requestedQtyByProduct.get(pid) ?? 0) + qty;
        requestedQtyByProduct.set(pid, totalReqForProduct);

        if (cat && (Boolean(cat.manual_out_of_stock) || cat.is_available === false)) {
          unavailableItems.push({
            productId: pid,
            name: itemName,
            reason: "Currently marked Out of Stock",
          });
          continue;
        }

        const lotStat = lotStatsByProduct.get(pid);
        if (lotStat?.hasLots && lotStat.sellableJars < totalReqForProduct) {
          unavailableItems.push({
            productId: pid,
            name: itemName,
            reason:
              lotStat.sellableJars <= 0
                ? "Finished batch stock depleted"
                : `Only ${lotStat.sellableJars} jars available`,
          });
          continue;
        }

        const assignedMfg = productToMfg.get(pid) || primaryMfg;
        const sizeLabel = String(it?.sizeLabel || cat?.weight_label || "500 g").trim();
        const weightGrams = parseSizeWeightGrams(sizeLabel);

        let unitPrice = 0;
        if (cat && Number(cat.price) > 0) {
          const baseGrams = parseSizeWeightGrams(cat.weight_label || "500 g");
          unitPrice =
            baseGrams > 0 && weightGrams > 0 && weightGrams !== baseGrams
              ? Math.max(1, Math.round((Number(cat.price) * weightGrams) / baseGrams))
              : Math.round(Number(cat.price));
        } else {
          unitPrice = Math.round(Number(it?.unitPrice ?? 0));
        }

        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
          return jsonResponse(
            { ok: false, error: `Unable to determine a valid price for "${itemName}".` },
            400
          );
        }

        const normalizedItem = {
          productId: pid,
          name: itemName,
          maker: String(assignedMfg?.businessName || cat?.maker || it?.maker || "MA INTI PACHALLU"),
          sizeLabel,
          weightGrams,
          unitPrice,
          quantity: qty,
          lineTotal: unitPrice * qty,
          image: String(it?.image || cat?.image || cat?.image_url || ""),
          manufacturerId: assignedMfg?.userId ?? null,
          manufacturerProfileId: assignedMfg?.profileId ?? null,
        };
        allOrderItems.push(normalizedItem);

        const bucketKey = assignedMfg?.userId ?? "UNASSIGNED";
        const list = itemsByMfg.get(bucketKey) ?? [];
        list.push(normalizedItem);
        itemsByMfg.set(bucketKey, list);
      }

      if (unavailableItems.length > 0) {
        return jsonResponse(
          {
            ok: false,
            code: "PRODUCT_OUT_OF_STOCK",
            error: unavailableItems.map((u) => `${u.name}: ${u.reason}`).join("; "),
            unavailableItems,
          },
          409
        );
      }

      const customerSnap = await resolveCustomerProfileSnapshot(supabaseAdmin, user);
      const custName = String(body.customerName || customerSnap.name).trim().slice(0, 120);
      const custPhone = String(body.customerPhone || customerSnap.phone).trim().slice(0, 30);
      const custEmail = String(body.customerEmail || customerSnap.email).trim().slice(0, 160);

      const nowIso = new Date().toISOString();
      const dateLabel = nowIso.slice(0, 10);
      const expectedDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);

      const subtotal = allOrderItems.reduce((s, i) => s + i.lineTotal, 0);
      const discount = promoCode.length > 0 ? Math.round(subtotal * 0.1) : 0;
      const total = Math.max(0, subtotal - discount + deliveryCharge);
      const orderNumber = `PP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}${Math.floor(
        10 + Math.random() * 89
      )}`;
      const orderId = orderNumber;
      const invoiceNumber = generateInvoiceNumber(orderNumber);

      const firstMfgId = allOrderItems[0]?.manufacturerId ?? primaryMfg?.userId ?? null;
      const primaryOrderMfg = (firstMfgId && directory.get(firstMfgId)) || primaryMfg;

      async function rollbackCreatedOrders(adminClient: any, createdOrderIds: string[]) {
        for (const oid of createdOrderIds) {
          try {
            await adminClient.rpc("new_release_order_stock", { p_order_id: oid });
          } catch {}
          try {
            await adminClient.rpc("new_restore_fifo_allocations_on_cancel", { p_order_id: oid });
          } catch {}
          try {
            await adminClient.from("order_items").delete().eq("order_id", oid);
          } catch {}
          try {
            await adminClient.from("new_order_invoices").delete().eq("order_id", oid);
          } catch {}
          try {
            await adminClient.from("customer_orders").delete().eq("id", oid);
          } catch {}
        }
      }

      const rollbackOrder = () => rollbackCreatedOrders(supabaseAdmin, [orderId]);

      // Atomic FEFO stock reservation if RPC deployed
      try {
        const { data: resData, error: resErr } = await supabaseAdmin.rpc(
          "new_reserve_order_stock_fefo",
          {
            p_order_id: orderId,
            p_items: allOrderItems.map((i) => ({
              product_id: i.productId,
              size_label: i.sizeLabel,
              quantity: i.quantity,
            })),
          }
        );
        if (!resErr && resData && typeof resData === "object" && (resData as any).ok === false) {
          await rollbackOrder();
          return jsonResponse(
            { ok: false, code: "INSUFFICIENT_STOCK", error: String((resData as any).error || "Insufficient stock.") },
            409
          );
        }
      } catch {
        // Non-fatal if FEFO RPC not deployed
      }

      const initialTimeline = buildOrderTrackingTimeline({ status: "NEW_ORDER", createdAt: nowIso });
      const fullOrderPayload: Record<string, any> = {
        id: orderId,
        order_number: orderNumber,
        user_id: callerId,
        customer_profile_id: customerSnap.profileId,
        customer_name: custName,
        customer_phone: custPhone,
        customer_email: custEmail,
        manufacturer_id: primaryOrderMfg?.userId ?? null,
        manufacturer_profile_id: primaryOrderMfg?.profileId ?? null,
        date_label: dateLabel,
        status: "NEW_ORDER",
        expected_date: expectedDate,
        items: allOrderItems,
        subtotal,
        delivery_charge: deliveryCharge,
        discount,
        tax: 0,
        total,
        address,
        payment_method: paymentMethod,
        payment_status: "PENDING",
        invoice_number: invoiceNumber,
        timeline: initialTimeline,
      };

      let insertedRow: any = null;
      const insRes = await supabaseAdmin
        .from("customer_orders")
        .insert(fullOrderPayload)
        .select("*")
        .maybeSingle();

      if (!insRes.error && insRes.data) {
        insertedRow = insRes.data;
      } else if (insRes.error && (isIgnorableSchemaError(insRes.error) || /check constraint/i.test(insRes.error.message || ""))) {
        const fbRes = await supabaseAdmin
          .from("customer_orders")
          .insert({
            id: orderId,
            user_id: callerId,
            date_label: dateLabel,
            status: "PENDING",
            expected_date: expectedDate,
            items: allOrderItems,
            subtotal,
            discount,
            tax: 0,
            total,
            address,
            payment_method: paymentMethod,
            timeline: initialTimeline,
          })
          .select("*")
          .maybeSingle();
        if (fbRes.error) {
          await rollbackOrder();
          return jsonResponse({ ok: false, error: fbRes.error.message }, 500);
        }
        insertedRow = { ...fullOrderPayload, ...fbRes.data };
      } else if (insRes.error) {
        await rollbackOrder();
        return jsonResponse({ ok: false, error: insRes.error.message }, 500);
      }

      // Persist full normalized order_items with per-item manufacturer attribution (catalog-backed products only)
      const catalogBackedItems = allOrderItems.filter((it) => catalogMap.has(it.productId));
      const fullItemRows = catalogBackedItems.map((it) => ({
        order_id: orderId,
        product_id: it.productId,
        product_name: it.name,
        maker: it.maker,
        size_label: it.sizeLabel,
        unit_price: it.unitPrice,
        quantity: it.quantity,
        image: it.image,
        manufacturer_id: it.manufacturerId,
        manufacturer_profile_id: it.manufacturerProfileId ?? it.manufacturerId,
        weight_grams: it.weightGrams,
        item_subtotal: it.lineTotal,
        item_status: "NEW_ORDER",
      }));
      const { error: oiErr } =
        fullItemRows.length > 0
          ? await supabaseAdmin.from("order_items").insert(fullItemRows)
          : { error: null };
      if (oiErr && isIgnorableSchemaError(oiErr)) {
        const compatItemRows = catalogBackedItems.map((it) => ({
          order_id: orderId,
          product_id: it.productId,
          product_name: it.name,
          maker: it.maker,
          size_label: it.sizeLabel,
          unit_price: it.unitPrice,
          quantity: it.quantity,
          image: it.image,
          manufacturer_id: it.manufacturerId,
          weight_grams: it.weightGrams,
          item_subtotal: it.lineTotal,
        }));
        const { error: oiCompatErr } = await supabaseAdmin.from("order_items").insert(compatItemRows);
        if (oiCompatErr && isIgnorableSchemaError(oiCompatErr)) {
          await supabaseAdmin.from("order_items").insert(
            catalogBackedItems.map((it) => ({
              order_id: orderId,
              product_id: it.productId,
              product_name: it.name,
              maker: it.maker,
              size_label: it.sizeLabel,
              unit_price: it.unitPrice,
              quantity: it.quantity,
              image: it.image,
            }))
          );
        }
      }

      // Log initial status history entry
      await insertOrderStatusHistory(supabaseAdmin, {
        orderId,
        previousStatus: null,
        newStatus: "NEW_ORDER",
        changedByUserId: callerId,
        changedByRole: "customer",
        notes: `Order placed via ${paymentMethod}`,
        changedAt: nowIso,
      });

      // Atomic FIFO preservation batch allocation per manufacturer bucket
      for (const [mfgKey, bucketItems] of itemsByMfg.entries()) {
        const fifoItems = bucketItems
          .map((item) => ({
            productId: item.productId,
            productName: item.name,
            requestedKg: roundKg((item.weightGrams * item.quantity) / 1000),
          }))
          .filter((i) => i.requestedKg > 0);
        if (fifoItems.length > 0) {
          const { error: fifoErr } = await supabaseAdmin.rpc(
            "new_allocate_fifo_preservation_batches",
            {
              p_order_id: orderId,
              p_order_number: orderNumber,
              p_manufacturer_id: mfgKey !== "UNASSIGNED" ? mfgKey : null,
              p_items: fifoItems,
            }
          );
          if (fifoErr && /INSUFFICIENT_FIFO_STOCK/i.test(fifoErr.message || "")) {
            await rollbackOrder();
            return jsonResponse(
              {
                ok: false,
                code: "INSUFFICIENT_STOCK",
                error: String(fifoErr.message).replace(/^.*INSUFFICIENT_FIFO_STOCK:\s*/i, ""),
              },
              409
            );
          }
        }
      }

      const [allocMap, orderItemsMap] = await Promise.all([
        loadBatchAllocationsForOrders(supabaseAdmin, [orderId]),
        loadOrderItemsForOrders(supabaseAdmin, [orderId]),
      ]);
      const hydrated = hydrateManagedOrderRow(
        insertedRow,
        directory,
        primaryOrderMfg,
        orderItemsMap.get(orderId),
        allocMap.get(orderId)
      );
      const mfgInfo = primaryOrderMfg;
      const invSnap = buildInvoiceSnapshot(hydrated, mfgInfo);
      const canonicalInvoicePayload = {
        order_id: orderId,
        order_number: orderNumber,
        invoice_number: invoiceNumber,
        customer_user_id: callerId,
        manufacturer_user_id: mfgInfo?.userId ?? null,
        invoice_date: nowIso,
        manufacturer_snapshot: invSnap.manufacturer ?? {},
        customer_snapshot: invSnap.customer ?? {},
        items_snapshot: invSnap.items ?? [],
        subtotal,
        tax_amount: 0,
        delivery_charge: deliveryCharge,
        discount_amount: discount,
        grand_total: total,
        amount_paid: 0,
        amount_due: total,
        payment_method: paymentMethod,
        payment_status: "PENDING",
        updated_at: nowIso,
      };
      const { error: invWithSnapErr } = await supabaseAdmin
        .from("new_order_invoices")
        .upsert(
          {
            ...canonicalInvoicePayload,
            invoice_snapshot: invSnap,
          },
          { onConflict: "order_id" }
        );
      if (invWithSnapErr) {
        await supabaseAdmin
          .from("new_order_invoices")
          .upsert(canonicalInvoicePayload, { onConflict: "order_id" });
      }

      const summaryText = allOrderItems.map((i) => `${i.name} (${i.quantity}x${i.sizeLabel})`).join(", ");
      await upsertDeduplicatedNotification(supabaseAdmin, {
        userId: callerId,
        role: "customer",
        icon: "bag-check-outline",
        title: `Order ${orderNumber} Placed`,
        body: `Your order for ${summaryText} (Rs. ${total}) has been received and routed for fulfillment.`,
        targetRoute: `/customer/order/${orderId}`,
        eventKey: `order:${orderId}:customer:NEW_ORDER`,
        orderId,
        notificationType: "ORDER_PLACED",
      });

      // Notify EVERY distinct manufacturer represented in this order
      for (const [mfgKey, bucketItems] of itemsByMfg.entries()) {
        if (!mfgKey || mfgKey === "UNASSIGNED") continue;
        const mfgSummary = bucketItems.map((i) => `${i.name} (${i.quantity}x${i.sizeLabel})`).join(", ");
        const mfgSubtotal = bucketItems.reduce((s, i) => s + i.lineTotal, 0);
        await upsertDeduplicatedNotification(supabaseAdmin, {
          userId: mfgKey,
          role: "manufacturer",
          icon: "receipt-outline",
          title: `New Customer Order ${orderNumber}`,
          body: `${custName} ordered ${mfgSummary} · Rs. ${mfgSubtotal} (${paymentMethod}).`,
          targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(orderId)}`,
          eventKey: `order:${orderId}:manufacturer:${mfgKey}:NEW_ORDER`,
          orderId,
          notificationType: "ORDER_PLACED",
        });
      }

      await supabaseAdmin.from("customer_cart_items").delete().eq("user_id", callerId);

      return jsonResponse(
        { ok: true, order: hydrated, orders: [hydrated], checkoutGroupId: null },
        201
      );
    }

    // 2. Customer My Orders (includes real batch numbers & batch allocations)
    if (action === "my_orders") {
      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const { data: rows, error } = await supabaseAdmin
        .from("customer_orders")
        .select("*")
        .eq("user_id", callerId)
        .order("created_at", { ascending: false });
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);

      const orderIds = (rows ?? []).map((r: any) => String(r.id));
      const [orderItemsMap, allocMap] = await Promise.all([
        loadOrderItemsForOrders(supabaseAdmin, orderIds),
        loadBatchAllocationsForOrders(supabaseAdmin, orderIds),
      ]);

      return jsonResponse({
        ok: true,
        orders: (rows ?? []).map((row: any) =>
          hydrateManagedOrderRow(
            row,
            byUserId,
            primary,
            orderItemsMap.get(String(row.id)),
            allocMap.get(String(row.id))
          )
        ),
      });
    }

    // 3. Manufacturer Customer Orders (item-level + order-level matching, real batches, 8-state KPI summary)
    if (action === "manufacturer_orders") {
      const actor = await resolveActorContext(supabaseAdmin, user);
      if (!actor.isSuperAdmin && !actor.manufacturerApproved) {
        return jsonResponse(
          { ok: false, error: "Only approved Manufacturer accounts can access Customer Orders." },
          403
        );
      }
      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isPrimaryMfg = primary?.userId === callerId;

      let rows: any[] = [];
      if (actor.isSuperAdmin) {
        const { data, error } = await supabaseAdmin
          .from("customer_orders")
          .select("*")
          .order("created_at", { ascending: false });
        if (error) return jsonResponse({ ok: false, error: error.message }, 500);
        rows = data ?? [];
      } else {
        // Find all order_ids where caller owns at least one item in order_items
        const { data: itemOrderRows } = await supabaseAdmin
          .from("order_items")
          .select("order_id")
          .eq("manufacturer_id", callerId);
        const itemOrderIds = Array.from(
          new Set((itemOrderRows ?? []).map((r: any) => String(r.order_id)).filter(Boolean))
        );

        const qOrderLevel = isPrimaryMfg
          ? supabaseAdmin
              .from("customer_orders")
              .select("*")
              .or(`manufacturer_id.eq.${callerId},manufacturer_id.is.null`)
              .order("created_at", { ascending: false })
          : supabaseAdmin
              .from("customer_orders")
              .select("*")
              .eq("manufacturer_id", callerId)
              .order("created_at", { ascending: false });

        const [orderLevelRes, itemOrdersRes] = await Promise.all([
          qOrderLevel,
          itemOrderIds.length > 0
            ? supabaseAdmin
                .from("customer_orders")
                .select("*")
                .in("id", itemOrderIds)
                .order("created_at", { ascending: false })
            : Promise.resolve({ data: [], error: null }),
        ]);

        if (orderLevelRes.error && isIgnorableSchemaError(orderLevelRes.error) && isPrimaryMfg) {
          const fb = await supabaseAdmin
            .from("customer_orders")
            .select("*")
            .order("created_at", { ascending: false });
          rows = fb.data ?? [];
        } else if (orderLevelRes.error) {
          return jsonResponse({ ok: false, error: orderLevelRes.error.message }, 500);
        } else {
          const deduped = new Map<string, any>();
          for (const r of orderLevelRes.data ?? []) deduped.set(String(r.id), r);
          for (const r of itemOrdersRes.data ?? []) deduped.set(String(r.id), r);
          rows = Array.from(deduped.values()).sort(
            (a, b) => Date.parse(b.created_at || "") - Date.parse(a.created_at || "")
          );
        }
      }

      const orderIds = rows.map((r) => String(r.id));
      const [orderItemsMap, allocMap] = await Promise.all([
        loadOrderItemsForOrders(supabaseAdmin, orderIds),
        loadBatchAllocationsForOrders(supabaseAdmin, orderIds),
      ]);

      const allHydrated = rows.map((row) => {
        const oid = String(row.id);
        const h = hydrateManagedOrderRow(
          row,
          byUserId,
          byUserId.get(callerId) || primary,
          orderItemsMap.get(oid),
          allocMap.get(oid)
        );
        return actor.isSuperAdmin
          ? h
          : projectOrderForManufacturer(h, callerId, isPrimaryMfg, byUserId);
      });

      const statusParam = String(body.status ?? "ALL").trim().toUpperCase();
      const pickleParam = String(body.pickle ?? "").trim().toLowerCase();
      const customerParam = String(body.customer ?? "").trim().toLowerCase();

      const filtered = allHydrated.filter((ord) => {
        if (statusParam !== "ALL" && ord.status !== normalizeOrderStatus(statusParam)) return false;
        if (pickleParam && !ord.items.some((i: any) => i.name.toLowerCase().includes(pickleParam))) {
          return false;
        }
        if (
          customerParam &&
          !ord.customerName.toLowerCase().includes(customerParam) &&
          ord.customerId.toLowerCase() !== customerParam
        ) {
          return false;
        }
        return true;
      });

      const { data: catalogPickles } = await supabaseAdmin
        .from("customer_products")
        .select("id, name")
        .order("name", { ascending: true });

      const pickleOptionMap = new Map<string, { productId: string; name: string; orderCount: number }>();
      for (const p of catalogPickles ?? []) {
        pickleOptionMap.set(String(p.name).toLowerCase(), {
          productId: String(p.id),
          name: String(p.name),
          orderCount: 0,
        });
      }
      for (const ord of allHydrated) {
        const seen = new Set<string>();
        for (const item of ord.items) {
          const key = item.name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          const cur = pickleOptionMap.get(key);
          if (cur) cur.orderCount += 1;
          else pickleOptionMap.set(key, { productId: item.productId, name: item.name, orderCount: 1 });
        }
      }

      const customerOptionMap = new Map<
        string,
        { customerId: string; name: string; phone: string; orderCount: number }
      >();
      for (const ord of allHydrated) {
        const key = ord.customerId || ord.customerName.toLowerCase();
        const cur = customerOptionMap.get(key);
        if (cur) cur.orderCount += 1;
        else {
          customerOptionMap.set(key, {
            customerId: ord.customerId,
            name: ord.customerName,
            phone: ord.customerPhone,
            orderCount: 1,
          });
        }
      }

      return jsonResponse({
        ok: true,
        orders: filtered,
        pickleOptions: Array.from(pickleOptionMap.values()).sort(
          (a, b) => b.orderCount - a.orderCount || a.name.localeCompare(b.name)
        ),
        customerOptions: Array.from(customerOptionMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
        summary: buildManufacturerSummary(allHydrated),
      });
    }

    // 3b. Real Manufacturer Batches for Stage 3 (PREPARING) Assignment Picker
    if (action === "manufacturer_batches") {
      const actor = await resolveActorContext(supabaseAdmin, user);
      if (!actor.isSuperAdmin && !actor.manufacturerApproved) {
        return jsonResponse(
          { ok: false, error: "Only approved Manufacturer accounts can list batches." },
          403
        );
      }
      const batches = await loadManufacturerAvailableBatches(
        supabaseAdmin,
        callerId,
        actor.isSuperAdmin
      );
      return jsonResponse({ ok: true, batches });
    }

    // 4. Manufacturer Update Order Status &/or Assign Real Batches
    if (action === "update_status" || action === "assign_batches") {
      const actor = await resolveActorContext(supabaseAdmin, user);
      if (!actor.isSuperAdmin && !actor.manufacturerApproved) {
        return jsonResponse(
          { ok: false, error: "Only approved Manufacturers can update order fulfillment." },
          403
        );
      }
      const orderId = String(body.orderId ?? "").trim();
      if (!orderId) return jsonResponse({ ok: false, error: "Order ID is required." }, 400);

      const [{ data: existingRow, error: fetchErr }, orderItemsRes] = await Promise.all([
        supabaseAdmin.from("customer_orders").select("*").eq("id", orderId).maybeSingle(),
        supabaseAdmin.from("order_items").select("*").eq("order_id", orderId),
      ]);
      if (fetchErr || !existingRow) {
        return jsonResponse({ ok: false, error: "Customer order not found." }, 404);
      }

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isPrimaryMfg = primary?.userId === callerId;
      const rowMfgId = existingRow.manufacturer_id ? String(existingRow.manufacturer_id) : null;
      const itemRows = Array.isArray(orderItemsRes.data) ? orderItemsRes.data : [];
      const hasOwnedItems = itemRows.some((oi: any) => String(oi.manufacturer_id ?? "") === callerId);
      const isAssigned =
        actor.isSuperAdmin ||
        rowMfgId === callerId ||
        hasOwnedItems ||
        (!rowMfgId && isPrimaryMfg);

      if (!isAssigned) {
        return jsonResponse({ ok: false, error: "Forbidden: another manufacturer's order." }, 403);
      }

      // Validate and apply real batch assignments if provided
      const batchAssignments: Array<{
        productId: string;
        sizeLabel?: string;
        batchId?: string;
        batchNumber?: string;
        preservationRecordId?: string;
      }> = Array.isArray(body.batchAssignments) ? body.batchAssignments : [];

      const nowIso = new Date().toISOString();
      const linkedBatchDescriptions: string[] = [];

      if (batchAssignments.length > 0) {
        const realBatches = await loadManufacturerAvailableBatches(
          supabaseAdmin,
          callerId,
          actor.isSuperAdmin
        );
        const batchByNumber = new Map<string, typeof realBatches[0]>();
        const batchById = new Map<string, typeof realBatches[0]>();
        for (const b of realBatches) {
          if (b.batchNumber) batchByNumber.set(b.batchNumber, b);
          if (b.batchId) batchById.set(b.batchId, b);
        }

        const updatedJsonItems = Array.isArray(existingRow.items) ? [...existingRow.items] : [];

        for (const assign of batchAssignments) {
          const pid = String(assign.productId ?? "").trim();
          const requestedNumber = String(assign.batchNumber ?? "").trim();
          const requestedId = String(assign.batchId ?? "").trim();
          if (!pid) continue;

          if (!requestedNumber && !requestedId) {
            // Allow clearing/leaving unassigned? Do not assign fake values; only clear or skip
            continue;
          }

          const verifiedBatch =
            (requestedNumber && batchByNumber.get(requestedNumber)) ||
            (requestedId && batchById.get(requestedId));
          if (!verifiedBatch) {
            return jsonResponse(
              {
                ok: false,
                error: `Batch "${requestedNumber || requestedId}" was not found in your verified production/preservation records.`,
              },
              400
            );
          }

          // Update normalized order_items rows for caller's items matching this product
          let itemQ = supabaseAdmin
            .from("order_items")
            .update({
              batch_id: verifiedBatch.batchId,
              batch_number: verifiedBatch.batchNumber,
              preservation_record_id: verifiedBatch.preservationRecordId,
              updated_at: nowIso,
            })
            .eq("order_id", orderId)
            .eq("product_id", pid);

          if (!actor.isSuperAdmin) {
            itemQ = itemQ.or(`manufacturer_id.eq.${callerId},manufacturer_id.is.null`);
          }
          if (assign.sizeLabel) {
            itemQ = itemQ.eq("size_label", assign.sizeLabel);
          }
          await itemQ;

          // Sync into JSONB items mirror for older consumers
          for (let i = 0; i < updatedJsonItems.length; i++) {
            const ji = updatedJsonItems[i];
            if (
              String(ji.productId ?? ji.product_id ?? "") === pid &&
              (!assign.sizeLabel || String(ji.sizeLabel ?? ji.size_label ?? "") === assign.sizeLabel)
            ) {
              updatedJsonItems[i] = {
                ...ji,
                batchId: verifiedBatch.batchId,
                batchNumber: verifiedBatch.batchNumber,
                preservationRecordId: verifiedBatch.preservationRecordId,
              };
            }
          }

          linkedBatchDescriptions.push(`${verifiedBatch.productName}: ${verifiedBatch.batchNumber}`);
        }

        await supabaseAdmin
          .from("customer_orders")
          .update({ items: updatedJsonItems, updated_at: nowIso })
          .eq("id", orderId);

        existingRow.items = updatedJsonItems;
      }

      if (action === "assign_batches") {
        await insertOrderStatusHistory(supabaseAdmin, {
          orderId,
          previousStatus: normalizeOrderStatus(existingRow.status),
          newStatus: normalizeOrderStatus(existingRow.status),
          changedByUserId: callerId,
          changedByRole: actor.isSuperAdmin ? "admin" : "manufacturer",
          notes:
            linkedBatchDescriptions.length > 0
              ? `Batch linked: ${linkedBatchDescriptions.join("; ")}`
              : "Batch assignment updated",
          changedAt: nowIso,
        });

        if (linkedBatchDescriptions.length > 0) {
          await upsertDeduplicatedNotification(supabaseAdmin, {
            userId: String(existingRow.user_id),
            role: "customer",
            icon: "layers-outline",
            title: `Batch Assigned · Order ${existingRow.order_number || orderId}`,
            body: `Fresh batch allocated for your pickles: ${linkedBatchDescriptions.join(", ")}.`,
            targetRoute: `/customer/order/${orderId}`,
            eventKey: `order:${orderId}:customer:BATCH:${linkedBatchDescriptions.join("|")}`,
            orderId,
            notificationType: "BATCH_ASSIGNED",
          });
        }

        const [orderItemsMap, allocMap, historyList] = await Promise.all([
          loadOrderItemsForOrders(supabaseAdmin, [orderId]),
          loadBatchAllocationsForOrders(supabaseAdmin, [orderId]),
          loadOrderStatusHistoryForOrder(supabaseAdmin, orderId),
        ]);
        const hydrated = hydrateManagedOrderRow(
          existingRow,
          byUserId,
          byUserId.get(callerId) || primary,
          orderItemsMap.get(orderId),
          allocMap.get(orderId),
          historyList
        );
        return jsonResponse({
          ok: true,
          order: actor.isSuperAdmin
            ? hydrated
            : projectOrderForManufacturer(hydrated, callerId, isPrimaryMfg, byUserId),
        });
      }

      const fromStatus = normalizeOrderStatus(existingRow.status);
      const toStatus = normalizeOrderStatus(body.status);
      const validation = validateOrderStatusTransition({
        fromStatus,
        toStatus,
        actorRole: actor.isSuperAdmin ? "admin" : "manufacturer",
        deliveryConfirmationSource: body.deliveryConfirmationSource,
      });
      if (!validation.allowed) return jsonResponse({ ok: false, error: validation.error }, 400);

      const stageTsCol: Record<string, string> = {
        CONFIRMED: "confirmed_at",
        PREPARING: "preparing_at",
        READY_FOR_DISPATCH: "ready_for_dispatch_at",
        PICKED_UP: "picked_up_at",
        DISPATCHED: "dispatched_at",
        IN_TRANSIT: "out_for_delivery_at",
        OUT_FOR_DELIVERY: "out_for_delivery_at",
        DELIVERED: "delivered_at",
        CANCELLED: "cancelled_at",
        REJECTED: "rejected_at",
        RETURNED: "returned_at",
      };

      const patch: Record<string, any> = {
        status: toStatus,
        manufacturer_id: rowMfgId || callerId,
        updated_at: nowIso,
      };
      if (stageTsCol[toStatus]) patch[stageTsCol[toStatus]] = nowIso;
      if (toStatus === "PICKED_UP" && !existingRow.dispatched_at) {
        patch.dispatched_at = nowIso;
      }
      if (typeof body.courierPartner === "string" && body.courierPartner.trim()) {
        patch.courier_partner = body.courierPartner.trim();
      }
      if (typeof body.trackingId === "string" && body.trackingId.trim()) {
        patch.tracking_id = body.trackingId.trim();
      }
      if (typeof body.dispatchNotes === "string" && body.dispatchNotes.trim()) {
        patch.dispatch_notes = body.dispatchNotes.trim();
      }
      if (typeof body.deliveryConfirmationSource === "string" && body.deliveryConfirmationSource.trim()) {
        patch.delivery_confirmation_source = body.deliveryConfirmationSource.trim().toUpperCase();
      }
      if (typeof body.deliveryProofNote === "string" && body.deliveryProofNote.trim()) {
        patch.delivery_proof_note = body.deliveryProofNote.trim();
      }
      if (toStatus === "DELIVERED" && /cash|cod/i.test(String(existingRow.payment_method ?? ""))) {
        patch.payment_status = "SUCCESS";
        patch.paid_at = nowIso;
      }

      const merged = { ...existingRow, ...patch };
      patch.timeline = buildOrderTrackingTimeline({
        ...merged,
        createdAt: existingRow.created_at,
        confirmedAt: merged.confirmed_at,
        preparingAt: merged.preparing_at,
        readyForDispatchAt: merged.ready_for_dispatch_at,
        pickedUpAt: merged.picked_up_at,
        dispatchedAt: merged.dispatched_at,
        outForDeliveryAt: merged.out_for_delivery_at,
        deliveredAt: merged.delivered_at,
        cancelledAt: merged.cancelled_at,
        rejectedAt: merged.rejected_at,
        returnedAt: merged.returned_at,
        courierPartner: merged.courier_partner,
        trackingId: merged.tracking_id,
        deliveryConfirmationSource: merged.delivery_confirmation_source,
        deliveryProofNote: merged.delivery_proof_note,
      });

      let savedRow: any = null;
      const updRes = await supabaseAdmin
        .from("customer_orders")
        .update(patch)
        .eq("id", orderId)
        .select("*")
        .maybeSingle();

      if (!updRes.error && updRes.data) {
        savedRow = updRes.data;
      } else if (updRes.error && (isIgnorableSchemaError(updRes.error) || /check constraint/i.test(updRes.error.message || ""))) {
        const legacyMap: Record<string, string> = {
          NEW_ORDER: "PENDING",
          CONFIRMED: "CONFIRMED",
          PREPARING: "PACKING",
          READY_FOR_DISPATCH: "PACKING",
          PICKED_UP: "SHIPPED",
          IN_TRANSIT: "IN_TRANSIT",
          DISPATCHED: "SHIPPED",
          OUT_FOR_DELIVERY: "IN_TRANSIT",
          DELIVERED: "DELIVERED",
          CANCELLED: "CANCELLED",
          REJECTED: "CANCELLED",
          RETURNED: "CANCELLED",
        };
        const fb = await supabaseAdmin
          .from("customer_orders")
          .update({ status: legacyMap[toStatus] || "CONFIRMED", timeline: patch.timeline })
          .eq("id", orderId)
          .select("*")
          .maybeSingle();
        if (fb.error) return jsonResponse({ ok: false, error: fb.error.message }, 500);
        savedRow = { ...fb.data, ...patch };
      } else if (updRes.error) {
        return jsonResponse({ ok: false, error: updRes.error.message }, 500);
      }

      // Sync item_status & tracking on caller's order_items
      try {
        const itemPatch: Record<string, any> = { item_status: toStatus, updated_at: nowIso };
        if (patch.courier_partner) itemPatch.courier_partner = patch.courier_partner;
        if (patch.tracking_id) itemPatch.tracking_id = patch.tracking_id;
        let itemUpd = supabaseAdmin.from("order_items").update(itemPatch).eq("order_id", orderId);
        if (!actor.isSuperAdmin) {
          itemUpd = itemUpd.or(`manufacturer_id.eq.${callerId},manufacturer_id.is.null`);
        }
        await itemUpd;
      } catch {
        // Non-fatal pre-migration
      }

      // Immutable status history record
      const historyNoteParts = [
        body.dispatchNotes ? String(body.dispatchNotes).trim() : "",
        body.deliveryProofNote ? String(body.deliveryProofNote).trim() : "",
        linkedBatchDescriptions.length > 0 ? `Batches: ${linkedBatchDescriptions.join("; ")}` : "",
        patch.tracking_id ? `Tracking: ${patch.tracking_id}` : "",
      ].filter(Boolean);

      await insertOrderStatusHistory(supabaseAdmin, {
        orderId,
        previousStatus: fromStatus,
        newStatus: toStatus,
        changedByUserId: callerId,
        changedByRole: actor.isSuperAdmin ? "admin" : "manufacturer",
        notes: historyNoteParts.join(" · "),
        metadata: {
          courierPartner: patch.courier_partner ?? null,
          trackingId: patch.tracking_id ?? null,
          deliveryConfirmationSource: patch.delivery_confirmation_source ?? null,
          batchAssignments: linkedBatchDescriptions,
        },
        changedAt: nowIso,
      });

      if (validation.shouldFinalizeStock) {
        try {
          await supabaseAdmin.rpc("new_finalize_order_stock", { p_order_id: orderId });
        } catch {}
        try {
          await supabaseAdmin.rpc("new_mark_fifo_allocations_dispatched", {
            p_order_id: orderId,
            p_dispatch_ref: [patch.courier_partner, patch.tracking_id].filter(Boolean).join(" · "),
          });
        } catch {}
      } else if (validation.shouldReleaseStock) {
        try {
          await supabaseAdmin.rpc("new_release_order_stock", { p_order_id: orderId });
        } catch {}
        try {
          await supabaseAdmin.rpc("new_restore_fifo_allocations_on_cancel", { p_order_id: orderId });
        } catch {}
      }

      const [orderItemsMap, allocMap, historyList] = await Promise.all([
        loadOrderItemsForOrders(supabaseAdmin, [orderId]),
        loadBatchAllocationsForOrders(supabaseAdmin, [orderId]),
        loadOrderStatusHistoryForOrder(supabaseAdmin, orderId),
      ]);

      const hydrated = hydrateManagedOrderRow(
        savedRow,
        byUserId,
        byUserId.get(callerId) || primary,
        orderItemsMap.get(orderId),
        allocMap.get(orderId),
        historyList
      );

      // Update invoice payment status if COD Delivered
      if (toStatus === "DELIVERED" && /cash|cod/i.test(String(existingRow.payment_method ?? ""))) {
        try {
          await supabaseAdmin
            .from("new_order_invoices")
            .update({
              payment_status: "SUCCESS",
              amount_paid: hydrated.total,
              amount_due: 0,
              updated_at: nowIso,
            })
            .eq("order_id", orderId);
        } catch {}
      }

      const trackingSnippet = hydrated.trackingId
        ? ` (${hydrated.courierPartner ? `${hydrated.courierPartner} · ` : ""}Tracking: ${hydrated.trackingId})`
        : "";
      await upsertDeduplicatedNotification(supabaseAdmin, {
        userId: hydrated.customerId,
        role: "customer",
        icon: toStatus === "DELIVERED" ? "checkmark-done-circle-outline" : "notifications-outline",
        title: `Order ${hydrated.orderNumber} ${getOrderStatusLabel(toStatus)}`,
        body: `Your order status is now ${getOrderStatusLabel(toStatus)}${trackingSnippet}.`,
        targetRoute: `/customer/order/${hydrated.id}`,
        eventKey: `order:${hydrated.id}:customer:${toStatus}`,
        orderId: hydrated.id,
        notificationType: `ORDER_${toStatus}`,
      });

      if (linkedBatchDescriptions.length > 0) {
        await upsertDeduplicatedNotification(supabaseAdmin, {
          userId: hydrated.customerId,
          role: "customer",
          icon: "layers-outline",
          title: `Batch Assigned · Order ${hydrated.orderNumber}`,
          body: `Batch details linked: ${linkedBatchDescriptions.join(", ")}.`,
          targetRoute: `/customer/order/${hydrated.id}`,
          eventKey: `order:${hydrated.id}:customer:BATCH:${linkedBatchDescriptions.join("|")}`,
          orderId: hydrated.id,
          notificationType: "BATCH_ASSIGNED",
        });
      }

      return jsonResponse({
        ok: true,
        order: actor.isSuperAdmin
          ? hydrated
          : projectOrderForManufacturer(hydrated, callerId, isPrimaryMfg, byUserId),
      });
    }

    // 5. Customer Cancel Order
    if (action === "cancel") {
      const orderId = String(body.orderId ?? "").trim();
      const { data: existingRow, error: fetchErr } = await supabaseAdmin
        .from("customer_orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();
      if (fetchErr || !existingRow) return jsonResponse({ ok: false, error: "Order not found." }, 404);
      if (String(existingRow.user_id) !== callerId) {
        return jsonResponse({ ok: false, error: "You can only cancel your own orders." }, 403);
      }

      const fromStatus = normalizeOrderStatus(existingRow.status);
      const validation = validateOrderStatusTransition({
        fromStatus,
        toStatus: "CANCELLED",
        actorRole: "customer",
      });
      if (!validation.allowed) return jsonResponse({ ok: false, error: validation.error }, 400);

      const nowIso = new Date().toISOString();
      const timeline = buildOrderTrackingTimeline({
        status: "CANCELLED",
        createdAt: existingRow.created_at,
        confirmedAt: existingRow.confirmed_at,
        cancelledAt: nowIso,
      });

      const updRes = await supabaseAdmin
        .from("customer_orders")
        .update({ status: "CANCELLED", cancelled_at: nowIso, timeline, updated_at: nowIso })
        .eq("id", orderId)
        .select("*")
        .maybeSingle();

      const savedRow = updRes.data || { ...existingRow, status: "CANCELLED", cancelled_at: nowIso, timeline };
      try {
        await supabaseAdmin.from("order_items").update({ item_status: "CANCELLED", updated_at: nowIso }).eq("order_id", orderId);
      } catch {}
      try {
        await supabaseAdmin.rpc("new_release_order_stock", { p_order_id: orderId });
      } catch {}
      try {
        await supabaseAdmin.rpc("new_restore_fifo_allocations_on_cancel", { p_order_id: orderId });
      } catch {}

      await insertOrderStatusHistory(supabaseAdmin, {
        orderId,
        previousStatus: fromStatus,
        newStatus: "CANCELLED",
        changedByUserId: callerId,
        changedByRole: "customer",
        notes: "Cancelled by customer",
        changedAt: nowIso,
      });

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const [orderItemsMap, allocMap, historyList] = await Promise.all([
        loadOrderItemsForOrders(supabaseAdmin, [orderId]),
        loadBatchAllocationsForOrders(supabaseAdmin, [orderId]),
        loadOrderStatusHistoryForOrder(supabaseAdmin, orderId),
      ]);
      const hydrated = hydrateManagedOrderRow(
        savedRow,
        byUserId,
        primary,
        orderItemsMap.get(orderId),
        allocMap.get(orderId),
        historyList
      );

      // Notify every distinct manufacturer on this order
      const distinctMfgs = new Set<string>();
      if (hydrated.manufacturerId) distinctMfgs.add(String(hydrated.manufacturerId));
      for (const it of hydrated.items) {
        if (it.manufacturerId) distinctMfgs.add(String(it.manufacturerId));
      }
      for (const mfgUid of distinctMfgs) {
        await upsertDeduplicatedNotification(supabaseAdmin, {
          userId: mfgUid,
          role: "manufacturer",
          icon: "close-circle-outline",
          title: `Order ${hydrated.orderNumber} Cancelled by Customer`,
          body: `${hydrated.customerName} cancelled order ${hydrated.orderNumber}. Reserved stock released.`,
          targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(hydrated.id)}`,
          eventKey: `order:${hydrated.id}:manufacturer:${mfgUid}:CANCELLED`,
          orderId: hydrated.id,
          notificationType: "ORDER_CANCELLED",
        });
      }

      return jsonResponse({ ok: true, order: hydrated });
    }

    // 6. Get Single Order / Invoice / Invoice PDF (Batch Numbers + Status History visible to Customer & Manufacturer)
    if (action === "get_order" || action === "get_invoice" || action === "invoice_pdf") {
      const orderId = String(body.orderId ?? url.searchParams.get("orderId") ?? "").trim();
      if (!orderId) return jsonResponse({ ok: false, error: "Order ID is required." }, 400);

      const [{ data: row, error }, orderItemsMap, allocMap, historyList] = await Promise.all([
        supabaseAdmin.from("customer_orders").select("*").eq("id", orderId).maybeSingle(),
        loadOrderItemsForOrders(supabaseAdmin, [orderId]),
        loadBatchAllocationsForOrders(supabaseAdmin, [orderId]),
        loadOrderStatusHistoryForOrder(supabaseAdmin, orderId),
      ]);
      if (error || !row) return jsonResponse({ ok: false, error: "Order not found." }, 404);

      const actor = await resolveActorContext(supabaseAdmin, user);
      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isPrimaryMfg = primary?.userId === callerId;
      const isOwner = String(row.user_id) === callerId;
      const itemRows = orderItemsMap.get(orderId) ?? [];
      const hasOwnedItems = itemRows.some((oi: any) => String(oi.manufacturer_id ?? "") === callerId);
      const isAssignedMfg =
        (row.manufacturer_id && String(row.manufacturer_id) === callerId) ||
        hasOwnedItems ||
        (!row.manufacturer_id && actor.manufacturerApproved && isPrimaryMfg);

      if (!isOwner && !isAssignedMfg && !actor.isSuperAdmin) {
        return jsonResponse({ ok: false, error: "You are not authorized to access this order." }, 403);
      }

      let order = hydrateManagedOrderRow(
        row,
        byUserId,
        primary,
        itemRows,
        allocMap.get(orderId) ?? [],
        historyList
      );

      if (!isOwner && !actor.isSuperAdmin && isAssignedMfg) {
        order = projectOrderForManufacturer(order, callerId, isPrimaryMfg, byUserId);
      }

      let invRow: Record<string, any> | null = null;
      const { data: invData, error: invReadErr } = await supabaseAdmin
        .from("new_order_invoices")
        .select(
          "invoice_snapshot, invoice_number, order_number, invoice_date, manufacturer_snapshot, customer_snapshot, items_snapshot, subtotal, tax_amount, delivery_charge, discount_amount, grand_total, amount_paid, amount_due, payment_method, payment_status, transaction_ref"
        )
        .eq("order_id", orderId)
        .maybeSingle();

      if (!invReadErr && invData) {
        invRow = invData as Record<string, any>;
      } else {
        const { data: canonicalInv } = await supabaseAdmin
          .from("new_order_invoices")
          .select(
            "invoice_number, order_number, invoice_date, manufacturer_snapshot, customer_snapshot, items_snapshot, subtotal, tax_amount, delivery_charge, discount_amount, grand_total, amount_paid, amount_due, payment_method, payment_status, transaction_ref"
          )
          .eq("order_id", orderId)
          .maybeSingle();
        if (canonicalInv) invRow = canonicalInv as Record<string, any>;
      }

      const mfgInfo = (order.manufacturerId && byUserId.get(order.manufacturerId)) || primary;
      const fallbackSnapshot = buildInvoiceSnapshot(order, mfgInfo);
      const invoice =
        invRow?.invoice_snapshot &&
        typeof invRow.invoice_snapshot === "object" &&
        Object.keys(invRow.invoice_snapshot).length > 0
          ? invRow.invoice_snapshot
          : invRow && invRow.invoice_number
          ? {
              ...fallbackSnapshot,
              invoiceNumber: String(invRow.invoice_number || fallbackSnapshot.invoiceNumber),
              orderNumber: String(invRow.order_number || fallbackSnapshot.orderNumber),
              invoiceDate: String(invRow.invoice_date || fallbackSnapshot.invoiceDate),
              manufacturer:
                invRow.manufacturer_snapshot &&
                typeof invRow.manufacturer_snapshot === "object" &&
                Object.keys(invRow.manufacturer_snapshot).length > 0
                  ? invRow.manufacturer_snapshot
                  : fallbackSnapshot.manufacturer,
              customer:
                invRow.customer_snapshot &&
                typeof invRow.customer_snapshot === "object" &&
                Object.keys(invRow.customer_snapshot).length > 0
                  ? invRow.customer_snapshot
                  : fallbackSnapshot.customer,
              items:
                Array.isArray(invRow.items_snapshot) && invRow.items_snapshot.length > 0
                  ? invRow.items_snapshot
                  : fallbackSnapshot.items,
              subtotal: Number(invRow.subtotal ?? fallbackSnapshot.subtotal),
              taxAmount: Number(invRow.tax_amount ?? fallbackSnapshot.taxAmount),
              deliveryCharge: Number(invRow.delivery_charge ?? fallbackSnapshot.deliveryCharge),
              discountAmount: Number(invRow.discount_amount ?? fallbackSnapshot.discountAmount),
              grandTotal: Number(invRow.grand_total ?? fallbackSnapshot.grandTotal),
              amountPaid: Number(invRow.amount_paid ?? fallbackSnapshot.amountPaid),
              amountDue: Number(invRow.amount_due ?? fallbackSnapshot.amountDue),
              paymentMethod: String(invRow.payment_method || fallbackSnapshot.paymentMethod),
              paymentStatus: String(invRow.payment_status || fallbackSnapshot.paymentStatus),
              transactionRef: invRow.transaction_ref ?? fallbackSnapshot.transactionRef,
            }
          : fallbackSnapshot;

      if (action === "invoice_pdf") {
        const pdfBytes = await generateInvoicePdfBytes(invoice);
        const safeName = `PicklePro-Invoice-${String(invoice.invoiceNumber || orderId).replace(
          /[^A-Za-z0-9-_]/g,
          ""
        )}.pdf`;
        return binaryResponse(pdfBytes, "application/pdf", {
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Cache-Control": "private, no-store",
        });
      }

      return jsonResponse({ ok: true, order, invoice });
    }

    // 7. Notifications Inbox
    if (action === "notifications_inbox") {
      const roleFilter = String(body.role ?? "").trim().toLowerCase();
      let query = supabaseAdmin
        .from("notifications")
        .select("*")
        .eq("user_id", callerId)
        .order("created_at", { ascending: false })
        .limit(50);

      if (["customer", "manufacturer", "supplier"].includes(roleFilter)) {
        query = query.eq("role", roleFilter);
      }
      const { data, error } = await query;
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);

      return jsonResponse({
        ok: true,
        notifications: (data ?? []).map((n: any) => ({
          id: String(n.id),
          role: n.role,
          icon: String(n.icon || "notifications-outline"),
          title: String(n.title || ""),
          body: String(n.body || ""),
          time: String(n.time_label || ""),
          targetRoute: n.target_route ? String(n.target_route) : undefined,
          unread: Boolean(n.unread),
          orderId: n.order_id ? String(n.order_id) : undefined,
          notificationType: n.notification_type ? String(n.notification_type) : undefined,
          createdAt: n.created_at,
        })),
      });
    }

    // 8. Mark Notification Read
    if (action === "notification_read") {
      const notifId = String(body.notificationId ?? "").trim();
      if (!notifId) return jsonResponse({ ok: false, error: "notificationId is required." }, 400);
      const { error } = await supabaseAdmin
        .from("notifications")
        .update({ unread: false })
        .eq("id", notifId)
        .eq("user_id", callerId);
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: `Unsupported action: ${action}` }, 400);
  } catch (err: any) {
    return jsonResponse(
      { ok: false, error: err?.message || "Customer order operation failed." },
      500
    );
  }
});
