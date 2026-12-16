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
  loadApprovedManufacturerDirectory,
  parseSizeWeightGrams,
  resolveCustomerProfileSnapshot,
  resolveProductManufacturerAssignments,
} from "../_shared/customerOrders.ts";

type OrderStatus =
  | "NEW_ORDER"
  | "CONFIRMED"
  | "PREPARING"
  | "READY_FOR_DISPATCH"
  | "DISPATCHED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED"
  | "RETURNED";

const STATUS_LABELS: Record<OrderStatus, string> = {
  NEW_ORDER: "New Order",
  CONFIRMED: "Confirmed",
  PREPARING: "Preparing",
  READY_FOR_DISPATCH: "Ready for Dispatch",
  DISPATCHED: "Dispatched",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REJECTED: "Rejected",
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
      return "CONFIRMED";
    case "PREPARING":
    case "PACKING":
    case "PROCESSING":
      return "PREPARING";
    case "READY":
    case "READY_FOR_DISPATCH":
      return "READY_FOR_DISPATCH";
    case "DISPATCHED":
    case "SHIPPED":
      return "DISPATCHED";
    case "OUT_FOR_DELIVERY":
    case "IN_TRANSIT":
      return "OUT_FOR_DELIVERY";
    case "DELIVERED":
    case "COMPLETED":
      return "DELIVERED";
    case "CANCELLED":
    case "CANCELED":
      return "CANCELLED";
    case "REJECTED":
      return "REJECTED";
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
  const { fromStatus, toStatus, actorRole } = params;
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
    READY_FOR_DISPATCH: ["DISPATCHED", "CANCELLED"],
    DISPATCHED: ["OUT_FOR_DELIVERY", "DELIVERED"],
    OUT_FOR_DELIVERY: ["DELIVERED"],
    DELIVERED: [],
    CANCELLED: [],
    REJECTED: [],
    RETURNED: [],
  };

  if (!allowedMap[fromStatus]?.includes(toStatus)) {
    return {
      allowed: false,
      error: `Invalid status transition from ${getOrderStatusLabel(fromStatus)} to ${getOrderStatusLabel(toStatus)}.`,
    };
  }

  return {
    allowed: true,
    shouldFinalizeStock: toStatus === "DISPATCHED" || toStatus === "DELIVERED",
    shouldReleaseStock: toStatus === "CANCELLED" || toStatus === "REJECTED",
  };
}

function buildOrderTrackingTimeline(input: Record<string, any>) {
  const status = normalizeOrderStatus(input.status);
  const steps = [
    { key: "NEW_ORDER", label: "Order Placed", ts: input.createdAt },
    { key: "CONFIRMED", label: "Confirmed by Manufacturer", ts: input.confirmedAt },
    { key: "PREPARING", label: "Preparing & Packing", ts: input.preparingAt },
    { key: "READY_FOR_DISPATCH", label: "Ready for Dispatch", ts: input.readyForDispatchAt },
    { key: "DISPATCHED", label: "Dispatched", ts: input.dispatchedAt },
    { key: "OUT_FOR_DELIVERY", label: "Out for Delivery", ts: input.outForDeliveryAt },
    { key: "DELIVERED", label: "Delivered", ts: input.deliveredAt },
  ];
  const orderIndex = steps.findIndex((s) => s.key === status);
  if (status === "CANCELLED" || status === "REJECTED" || status === "RETURNED") {
    return [
      { label: "Order Placed", timestamp: String(input.createdAt || "").slice(0, 16), completed: true, current: false },
      {
        label: getOrderStatusLabel(status),
        timestamp: String(input.cancelledAt || input.rejectedAt || input.returnedAt || "").slice(0, 16),
        completed: true,
        current: true,
      },
    ];
  }
  return steps.map((s, idx) => ({
    label: s.label,
    timestamp: s.ts ? String(s.ts).slice(0, 16) : "",
    completed: orderIndex >= idx,
    current: orderIndex === idx,
  }));
}

function roundKg(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function hydrateManagedOrderRow(row: any, mfgDirectory: Map<string, any>, fallbackMfg?: any) {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items = rawItems.map((it: any) => {
    const qty = Math.max(1, Math.floor(Number(it.quantity ?? 1)));
    const unitPrice = Math.max(0, Math.round(Number(it.unitPrice ?? it.unit_price ?? 0)));
    const sizeLabel = String(it.sizeLabel ?? it.size_label ?? "500 g");
    const weightGrams = Number(it.weightGrams ?? it.weight_grams ?? parseSizeWeightGrams(sizeLabel));
    return {
      productId: String(it.productId ?? it.product_id ?? ""),
      name: String(it.name ?? it.product_name ?? "Pickle"),
      maker: String(it.maker ?? "MA INTI PACHALLU"),
      sizeLabel,
      weightGrams,
      unitPrice,
      quantity: qty,
      lineTotal: Number(it.lineTotal ?? it.item_subtotal ?? unitPrice * qty),
      image: String(it.image ?? ""),
      manufacturerId: it.manufacturerId ?? it.manufacturer_id ?? row.manufacturer_id ?? null,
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
      dispatchedAt: row.dispatched_at,
      outForDeliveryAt: row.out_for_delivery_at,
      deliveredAt: row.delivered_at,
      cancelledAt: row.cancelled_at,
      rejectedAt: row.rejected_at,
      returnedAt: row.returned_at,
    }),
  };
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
  const paid = String(order.paymentStatus || "").toUpperCase() === "SUCCESS" || String(order.paymentStatus || "").toUpperCase() === "PAID";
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

async function upsertNotification(
  supabaseAdmin: any,
  payload: {
    userId: string;
    role: string;
    icon: string;
    title: string;
    body: string;
    targetRoute: string;
    eventKey: string;
  }
) {
  if (!payload.userId) return;
  const nowLabel = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload.eventKey));
  const hex = Array.from(new Uint8Array(digestBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 14);
  const fullRow = {
    id: `N-${hex}`,
    user_id: payload.userId,
    role: payload.role,
    icon: payload.icon,
    title: payload.title,
    body: payload.body,
    time_label: nowLabel,
    target_route: payload.targetRoute,
    unread: true,
    event_key: payload.eventKey,
  };
  const { error } = await supabaseAdmin
    .from("notifications")
    .upsert(fullRow, { onConflict: "id", ignoreDuplicates: true });
  if (error && isIgnorableSchemaError(error)) {
    const { event_key: _ignored, ...legacyRow } = fullRow;
    await supabaseAdmin.from("notifications").upsert(legacyRow, { onConflict: "id", ignoreDuplicates: true });
  }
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
    // 1. Place Customer Order (COD / Direct)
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
          .select("id, name, maker, weight_label, price, image, image_url, is_available, manual_out_of_stock")
          .in("id", productIds),
        supabaseAdmin
          .from("finished_inventory_lots")
          .select("product_id, accepted_jars, reserved_jars, sold_jars, published_to_customer_shop, expiry_date, release_status")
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
        const published = lot.published_to_customer_shop !== false;
        const notExpired = !lot.expiry_date || String(lot.expiry_date) >= todayIso;
        const released = !lot.release_status || String(lot.release_status).toUpperCase() === "RELEASED";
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

        // Strictly prefer authoritative server-side catalog pricing over client-submitted unitPrice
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

        const bucketKey = assignedMfg?.userId ?? "UNASSIGNED";
        const list = itemsByMfg.get(bucketKey) ?? [];
        list.push({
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
        });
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
      const checkoutGroupId =
        itemsByMfg.size > 1 ? `GRP-${Date.now()}-${Math.floor(100 + Math.random() * 899)}` : null;

      const createdOrders: any[] = [];
      let bucketIdx = 0;

      const rollbackCreatedOrders = async (extraOrderId?: string) => {
        const idsToRollback = [
          ...createdOrders.map((o) => String(o.id)),
          ...(extraOrderId ? [extraOrderId] : []),
        ];
        for (const rid of idsToRollback) {
          try {
            await supabaseAdmin.rpc("new_release_order_stock", { p_order_id: rid });
          } catch {}
          try {
            await supabaseAdmin.rpc("new_restore_fifo_allocations_on_cancel", { p_order_id: rid });
          } catch {}
          try {
            await supabaseAdmin.from("order_items").delete().eq("order_id", rid);
          } catch {}
          try {
            await supabaseAdmin.from("new_order_invoices").delete().eq("order_id", rid);
          } catch {}
          try {
            await supabaseAdmin.from("customer_orders").delete().eq("id", rid);
          } catch {}
        }
      };

      for (const [mfgKey, bucketItems] of itemsByMfg.entries()) {
        const subtotal = bucketItems.reduce((s, i) => s + i.lineTotal, 0);
        const discount = promoCode.length > 0 ? Math.round(subtotal * 0.1) : 0;
        const bucketDelivery = bucketIdx === 0 ? deliveryCharge : 0;
        bucketIdx += 1;
        const total = Math.max(0, subtotal - discount + bucketDelivery);
        const orderNumber = `PP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}${Math.floor(
          10 + Math.random() * 89
        )}`;
        const orderId = orderNumber;
        const invoiceNumber = generateInvoiceNumber(orderNumber);
        const mfgInfo = mfgKey !== "UNASSIGNED" ? directory.get(mfgKey) || primaryMfg : primaryMfg;

        // Atomic FEFO stock reservation if RPC deployed
        try {
          const { data: resData, error: resErr } = await supabaseAdmin.rpc(
            "new_reserve_order_stock_fefo",
            {
              p_order_id: orderId,
              p_items: bucketItems.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
            }
          );
          if (!resErr && resData && typeof resData === "object" && (resData as any).ok === false) {
            await rollbackCreatedOrders();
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
          checkout_group_id: checkoutGroupId,
          user_id: callerId,
          customer_profile_id: callerId,
          customer_name: custName,
          customer_phone: custPhone,
          customer_email: custEmail,
          manufacturer_id: mfgInfo?.userId ?? null,
          manufacturer_profile_id: mfgInfo?.profileId ?? null,
          date_label: dateLabel,
          status: "NEW_ORDER",
          expected_date: expectedDate,
          items: bucketItems,
          subtotal,
          delivery_charge: bucketDelivery,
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
              items: bucketItems,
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
            await rollbackCreatedOrders(orderId);
            return jsonResponse({ ok: false, error: fbRes.error.message }, 500);
          }
          insertedRow = { ...fullOrderPayload, ...fbRes.data };
        } else if (insRes.error) {
          await rollbackCreatedOrders(orderId);
          return jsonResponse({ ok: false, error: insRes.error.message }, 500);
        }

        // Persist normalized order_items rows (non-fatal if schema differs)
        try {
          await supabaseAdmin.from("order_items").insert(
            bucketItems.map((it) => ({
              order_id: orderId,
              product_id: it.productId,
              product_name: it.name,
              size_label: it.sizeLabel,
              unit_price: it.unitPrice,
              quantity: it.quantity,
              item_subtotal: it.lineTotal,
            }))
          );
        } catch {
          // Non-fatal schema tolerance
        }

        // Atomic FIFO preservation batch allocation via RPC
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
              p_manufacturer_id: mfgInfo?.userId ?? null,
              p_items: fifoItems,
            }
          );
          if (fifoErr && /INSUFFICIENT_FIFO_STOCK/i.test(fifoErr.message || "")) {
            await rollbackCreatedOrders(orderId);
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

        const hydrated = hydrateManagedOrderRow(insertedRow, directory, mfgInfo);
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
          delivery_charge: bucketDelivery,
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
          // Graceful fallback before Phase 4A adds invoice_snapshot column to live DB
          const { error: invFallbackErr } = await supabaseAdmin
            .from("new_order_invoices")
            .upsert(canonicalInvoicePayload, { onConflict: "order_id" });
          if (invFallbackErr) {
            console.warn(
              "[new-customer-orders] Failed to persist new_order_invoices:",
              invFallbackErr.message
            );
          }
        }

        const summaryText = bucketItems.map((i) => `${i.name} (${i.quantity}x${i.sizeLabel})`).join(", ");
        await upsertNotification(supabaseAdmin, {
          userId: callerId,
          role: "customer",
          icon: "bag-check-outline",
          title: `Order ${orderNumber} Placed`,
          body: `Your order for ${summaryText} (Rs. ${total}) has been sent to ${mfgInfo?.businessName || "your manufacturer"}.`,
          targetRoute: `/customer/order/${orderId}`,
          eventKey: `order:${orderId}:customer:NEW_ORDER`,
        });
        if (mfgInfo?.userId) {
          await upsertNotification(supabaseAdmin, {
            userId: mfgInfo.userId,
            role: "manufacturer",
            icon: "receipt-outline",
            title: `New Customer Order ${orderNumber}`,
            body: `${custName} ordered ${summaryText} · Total Rs. ${total} (${paymentMethod}).`,
            targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(orderId)}`,
            eventKey: `order:${orderId}:manufacturer:NEW_ORDER`,
          });
        }

        createdOrders.push(hydrated);
      }

      await supabaseAdmin.from("customer_cart_items").delete().eq("user_id", callerId);

      return jsonResponse(
        { ok: true, order: createdOrders[0], orders: createdOrders, checkoutGroupId },
        201
      );
    }

    // 2. Customer My Orders
    if (action === "my_orders") {
      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const { data: rows, error } = await supabaseAdmin
        .from("customer_orders")
        .select("*")
        .eq("user_id", callerId)
        .order("created_at", { ascending: false });
      if (error) return jsonResponse({ ok: false, error: error.message }, 500);
      return jsonResponse({
        ok: true,
        orders: (rows ?? []).map((row: any) => hydrateManagedOrderRow(row, byUserId, primary)),
      });
    }

    // 3. Manufacturer Customer Orders (strictly approved Manufacturer / Super Admin)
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
        const q = isPrimaryMfg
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
        const { data, error } = await q;
        if (!error) rows = data ?? [];
        else if (isIgnorableSchemaError(error) && isPrimaryMfg) {
          const fb = await supabaseAdmin
            .from("customer_orders")
            .select("*")
            .order("created_at", { ascending: false });
          rows = fb.data ?? [];
        } else if (error) {
          return jsonResponse({ ok: false, error: error.message }, 500);
        }
      }

      const allHydrated = rows.map((row) =>
        hydrateManagedOrderRow(row, byUserId, byUserId.get(callerId) || primary)
      );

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

      const allocMap = await loadBatchAllocationsForOrders(
        supabaseAdmin,
        filtered.map((o) => o.id)
      );

      return jsonResponse({
        ok: true,
        orders: filtered.map((o) => ({ ...o, batchAllocations: allocMap.get(o.id) ?? [] })),
        pickleOptions: Array.from(pickleOptionMap.values()).sort(
          (a, b) => b.orderCount - a.orderCount || a.name.localeCompare(b.name)
        ),
        customerOptions: Array.from(customerOptionMap.values()).sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
        summary: {
          totalOrders: allHydrated.length,
          newOrders: allHydrated.filter((o) => o.status === "NEW_ORDER").length,
          inProgress: allHydrated.filter((o) =>
            ["CONFIRMED", "PREPARING", "READY_FOR_DISPATCH"].includes(o.status)
          ).length,
          inTransit: allHydrated.filter((o) =>
            ["DISPATCHED", "OUT_FOR_DELIVERY"].includes(o.status)
          ).length,
          delivered: allHydrated.filter((o) => o.status === "DELIVERED").length,
        },
      });
    }

    // 4. Manufacturer Update Order Status
    if (action === "update_status") {
      const actor = await resolveActorContext(supabaseAdmin, user);
      if (!actor.isSuperAdmin && !actor.manufacturerApproved) {
        return jsonResponse(
          { ok: false, error: "Only approved Manufacturers can update order fulfillment status." },
          403
        );
      }
      const orderId = String(body.orderId ?? "").trim();
      if (!orderId) return jsonResponse({ ok: false, error: "Order ID is required." }, 400);

      const { data: existingRow, error: fetchErr } = await supabaseAdmin
        .from("customer_orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();
      if (fetchErr || !existingRow) return jsonResponse({ ok: false, error: "Customer order not found." }, 404);

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isPrimaryMfg = primary?.userId === callerId;
      const rowMfgId = existingRow.manufacturer_id ? String(existingRow.manufacturer_id) : null;
      if (!actor.isSuperAdmin && rowMfgId && rowMfgId !== callerId) {
        return jsonResponse({ ok: false, error: "Forbidden: another manufacturer's order." }, 403);
      }
      if (!actor.isSuperAdmin && !rowMfgId && !isPrimaryMfg) {
        return jsonResponse({ ok: false, error: "This order is not assigned to your account." }, 403);
      }

      const fromStatus = normalizeOrderStatus(existingRow.status);
      const toStatus = normalizeOrderStatus(body.status);
      const validation = validateOrderStatusTransition({
        fromStatus,
        toStatus,
        actorRole: actor.isSuperAdmin ? "admin" : "manufacturer",
      });
      if (!validation.allowed) return jsonResponse({ ok: false, error: validation.error }, 400);

      const nowIso = new Date().toISOString();
      const stageTsCol: Record<string, string> = {
        CONFIRMED: "confirmed_at",
        PREPARING: "preparing_at",
        READY_FOR_DISPATCH: "ready_for_dispatch_at",
        DISPATCHED: "dispatched_at",
        OUT_FOR_DELIVERY: "out_for_delivery_at",
        DELIVERED: "delivered_at",
        CANCELLED: "cancelled_at",
        REJECTED: "rejected_at",
        RETURNED: "returned_at",
      };

      const patch: Record<string, any> = { status: toStatus, manufacturer_id: rowMfgId || callerId };
      if (stageTsCol[toStatus]) patch[stageTsCol[toStatus]] = nowIso;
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
      patch.timeline = buildOrderTrackingTimeline(merged);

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

      const hydrated = hydrateManagedOrderRow(savedRow, byUserId, byUserId.get(callerId) || primary);
      const allocMap = await loadBatchAllocationsForOrders(supabaseAdmin, [hydrated.id]);
      (hydrated as any).batchAllocations = allocMap.get(hydrated.id) ?? [];

      await upsertNotification(supabaseAdmin, {
        userId: hydrated.customerId,
        role: "customer",
        icon: "notifications-outline",
        title: `Order ${hydrated.orderNumber} ${getOrderStatusLabel(toStatus)}`,
        body: `Your order status is now ${getOrderStatusLabel(toStatus)}.`,
        targetRoute: `/customer/order/${hydrated.id}`,
        eventKey: `order:${hydrated.id}:customer:${toStatus}`,
      });

      return jsonResponse({ ok: true, order: hydrated });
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
        .update({ status: "CANCELLED", cancelled_at: nowIso, timeline })
        .eq("id", orderId)
        .select("*")
        .maybeSingle();

      const savedRow = updRes.data || { ...existingRow, status: "CANCELLED", cancelled_at: nowIso, timeline };
      try {
        await supabaseAdmin.rpc("new_release_order_stock", { p_order_id: orderId });
      } catch {}
      try {
        await supabaseAdmin.rpc("new_restore_fifo_allocations_on_cancel", { p_order_id: orderId });
      } catch {}

      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const hydrated = hydrateManagedOrderRow(savedRow, byUserId, primary);

      if (hydrated.manufacturerId) {
        await upsertNotification(supabaseAdmin, {
          userId: hydrated.manufacturerId,
          role: "manufacturer",
          icon: "close-circle-outline",
          title: `Order ${hydrated.orderNumber} Cancelled by Customer`,
          body: `${hydrated.customerName} cancelled order ${hydrated.orderNumber}. Reserved stock released.`,
          targetRoute: `/manufacturer/newCustomerOrderDetails?orderId=${encodeURIComponent(hydrated.id)}`,
          eventKey: `order:${hydrated.id}:manufacturer:CANCELLED`,
        });
      }

      return jsonResponse({ ok: true, order: hydrated });
    }

    // 6. Get Single Order / Invoice / Invoice PDF
    if (action === "get_order" || action === "get_invoice" || action === "invoice_pdf") {
      const orderId = String(body.orderId ?? url.searchParams.get("orderId") ?? "").trim();
      if (!orderId) return jsonResponse({ ok: false, error: "Order ID is required." }, 400);

      const { data: row, error } = await supabaseAdmin
        .from("customer_orders")
        .select("*")
        .eq("id", orderId)
        .maybeSingle();
      if (error || !row) return jsonResponse({ ok: false, error: "Order not found." }, 404);

      const actor = await resolveActorContext(supabaseAdmin, user);
      const { byUserId, primary } = await loadApprovedManufacturerDirectory(supabaseAdmin);
      const isOwner = String(row.user_id) === callerId;
      const isAssignedMfg =
        (row.manufacturer_id && String(row.manufacturer_id) === callerId) ||
        (!row.manufacturer_id && actor.manufacturerApproved && primary?.userId === callerId);

      if (!isOwner && !isAssignedMfg && !actor.isSuperAdmin) {
        return jsonResponse({ ok: false, error: "You are not authorized to access this order." }, 403);
      }

      const order = hydrateManagedOrderRow(row, byUserId, primary);
      if (isAssignedMfg || actor.isSuperAdmin) {
        const allocMap = await loadBatchAllocationsForOrders(supabaseAdmin, [order.id]);
        (order as any).batchAllocations = allocMap.get(order.id) ?? [];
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
        invRow?.invoice_snapshot && typeof invRow.invoice_snapshot === "object"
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
