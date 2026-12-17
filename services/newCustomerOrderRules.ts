// Pure, deterministic Customer–Manufacturer Order Workflow, Lifecycle,
// Sorting/Filtering, Multi-Manufacturer Routing, and Shared Invoice Rules.

export type CanonicalOrderStatus =
  | 'NEW_ORDER'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_DISPATCH'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'DELIVERY_FAILED'
  | 'RETURN_REQUESTED'
  | 'RETURNED';

export type OrderActorRole = 'customer' | 'manufacturer' | 'admin';

export type DeliveryConfirmationSource = 'MANUFACTURER_DIRECT' | 'COURIER_CONFIRMED';

export const BATCH_NOT_ASSIGNED_LABEL = 'Batch not assigned yet';

export interface OrderItemSnapshot {
  productId: string;
  name: string;
  maker: string;
  sizeLabel: string;
  weightGrams: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  image: string;
  manufacturerId?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  preservationRecordId?: string | null;
  itemStatus?: string | null;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  fromStatus: string | null;
  toStatus: string;
  actorRole: string;
  actorUserId?: string | null;
  notes?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface OrderTimelineStep {
  key: string;
  label: string;
  timestamp: string;
  completed: boolean;
  current: boolean;
  note?: string;
}

export interface AuthoritativeInvoiceSnapshot {
  invoiceNumber: string;
  orderId: string;
  orderNumber: string;
  invoiceDate: string;
  manufacturer: {
    businessName: string;
    address: string;
    contactPhone: string;
    contactEmail: string;
    gstin: string;
    fssai: string;
  };
  customer: {
    name: string;
    phone: string;
    email: string;
    deliveryAddress: string;
  };
  items: Array<{
    productId: string;
    productName: string;
    sizeLabel: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    batchNumber?: string | null;
  }>;
  subtotal: number;
  taxAmount: number;
  taxLabel: string;
  deliveryCharge: number;
  discountAmount: number;
  grandTotal: number;
  amountPaid: number;
  amountDue: number;
  paymentMethod: string;
  paymentStatus: string;
  transactionRef: string;
}

export interface OrderBatchAllocationSummary {
  id: string;
  orderId: string;
  orderNumber: string;
  preservationRecordId: string;
  batchCode: string;
  productionBatchId: string | null;
  productId: string;
  productName: string;
  preservationStartDate: string;
  allocatedQuantityKg: number;
  unit: string;
  allocationStatus: 'ALLOCATED' | 'DISPATCHED' | 'RESTORED' | 'CANCELLED';
  dispatchReference: string;
  allocatedAt: string;
  dispatchedAt: string | null;
  restoredAt: string | null;
}

export interface ManagedCustomerOrder {
  id: string;
  orderNumber: string;
  checkoutGroupId?: string | null;
  customerId: string;
  customerProfileId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  manufacturerId?: string | null;
  manufacturerProfileId?: string | null;
  manufacturerName: string;
  status: CanonicalOrderStatus;
  statusLabel: string;
  paymentMethod: string;
  paymentStatus: string;
  transactionRef: string;
  deliveryAddress: string;
  dateLabel: string;
  expectedDate: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryCharge: number;
  discount: number;
  tax: number;
  total: number;
  totalWeightGrams: number;
  totalWeightLabel: string;
  invoiceNumber: string;
  courierPartner: string;
  trackingId: string;
  dispatchNotes: string;
  deliveryConfirmationSource: string;
  deliveryProofNote: string;
  createdAt: string;
  confirmedAt: string | null;
  preparingAt: string | null;
  readyForDispatchAt: string | null;
  pickedUpAt?: string | null;
  dispatchedAt: string | null;
  outForDeliveryAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  rejectedAt: string | null;
  returnedAt: string | null;
  timeline: OrderTimelineStep[];
  batchAllocations?: OrderBatchAllocationSummary[];
  statusHistory?: OrderStatusHistoryEntry[];
}

export const ORDER_STATUS_LABELS: Record<CanonicalOrderStatus, string> = {
  NEW_ORDER: 'New Order',
  CONFIRMED: 'Confirmed',
  PREPARING: 'Preparing',
  READY_FOR_DISPATCH: 'Ready for Dispatch',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  DISPATCHED: 'Dispatched',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
  DELIVERY_FAILED: 'Delivery Failed',
  RETURN_REQUESTED: 'Return Requested',
  RETURNED: 'Returned',
};

export function normalizeOrderStatus(raw: unknown): CanonicalOrderStatus {
  const rawUpper = String(raw ?? '').trim().toUpperCase();
  if (rawUpper === 'IN TRANSIT') {
    return 'OUT_FOR_DELIVERY';
  }
  const s = rawUpper.replace(/\s+/g, '_');

  switch (s) {
    case 'NEW_ORDER':
    case 'NEW':
    case 'PENDING':
    case 'PLACED':
      return 'NEW_ORDER';
    case 'CONFIRMED':
    case 'SUCCESS':
    case 'ACCEPTED':
      return 'CONFIRMED';
    case 'PREPARING':
    case 'PACKING':
    case 'PACKED':
      return 'PREPARING';
    case 'READY_FOR_DISPATCH':
    case 'READY':
      return 'READY_FOR_DISPATCH';
    case 'PICKED_UP':
    case 'PICKEDUP':
      return 'PICKED_UP';
    case 'IN_TRANSIT':
      return 'IN_TRANSIT';
    case 'DISPATCHED':
    case 'SHIPPED':
      return 'DISPATCHED';
    case 'OUT_FOR_DELIVERY':
      return 'OUT_FOR_DELIVERY';
    case 'DELIVERED':
    case 'COMPLETED':
      return 'DELIVERED';
    case 'CANCELLED':
    case 'CANCELED':
      return 'CANCELLED';
    case 'REJECTED':
      return 'REJECTED';
    case 'DELIVERY_FAILED':
      return 'DELIVERY_FAILED';
    case 'RETURN_REQUESTED':
      return 'RETURN_REQUESTED';
    case 'RETURNED':
      return 'RETURNED';
    default:
      return 'NEW_ORDER';
  }
}

export function getOrderStatusLabel(status: CanonicalOrderStatus): string {
  return ORDER_STATUS_LABELS[status] || status;
}

export function getItemBatchDisplayLabel(
  item: Pick<OrderItemSnapshot, 'productId' | 'name' | 'batchNumber'>,
  allocations?: OrderBatchAllocationSummary[]
): string {
  const direct = String(item.batchNumber ?? '').trim();
  if (direct) return direct;
  if (Array.isArray(allocations) && allocations.length > 0) {
    const match = allocations.find(
      (a) =>
        (a.productId && item.productId && a.productId === item.productId) ||
        (a.productName &&
          item.name &&
          a.productName.trim().toLowerCase() === item.name.trim().toLowerCase())
    );
    if (match?.batchCode?.trim()) {
      return match.batchCode.trim();
    }
  }
  return BATCH_NOT_ASSIGNED_LABEL;
}

const MANUFACTURER_ALLOWED_TRANSITIONS: Record<CanonicalOrderStatus, CanonicalOrderStatus[]> = {
  NEW_ORDER: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_DISPATCH'],
  READY_FOR_DISPATCH: ['PICKED_UP', 'DISPATCHED'],
  PICKED_UP: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED'],
  DISPATCHED: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED'],
  IN_TRANSIT: ['DELIVERED', 'DELIVERY_FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'RETURNED'],
  DELIVERED: ['RETURN_REQUESTED'],
  RETURN_REQUESTED: ['RETURNED'],
  CANCELLED: [],
  REJECTED: [],
  RETURNED: [],
};

const CUSTOMER_ALLOWED_TRANSITIONS: Record<CanonicalOrderStatus, CanonicalOrderStatus[]> = {
  NEW_ORDER: ['CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  PREPARING: [],
  READY_FOR_DISPATCH: [],
  PICKED_UP: [],
  IN_TRANSIT: [],
  DISPATCHED: [],
  OUT_FOR_DELIVERY: [],
  DELIVERED: ['RETURN_REQUESTED'],
  CANCELLED: [],
  REJECTED: [],
  DELIVERY_FAILED: [],
  RETURN_REQUESTED: [],
  RETURNED: [],
};

export interface StatusTransitionValidationResult {
  allowed: boolean;
  error?: string;
  shouldFinalizeStock?: boolean;
  shouldReleaseStock?: boolean;
}

export function validateOrderStatusTransition(params: {
  fromStatus: CanonicalOrderStatus;
  toStatus: CanonicalOrderStatus;
  actorRole: OrderActorRole;
  deliveryConfirmationSource?: string;
}): StatusTransitionValidationResult {
  const { fromStatus, toStatus, actorRole, deliveryConfirmationSource } = params;

  if (fromStatus === toStatus) {
    return { allowed: false, error: `Order is already in ${getOrderStatusLabel(toStatus)} status.` };
  }

  if (actorRole === 'customer') {
    const allowedTargets = CUSTOMER_ALLOWED_TRANSITIONS[fromStatus] || [];
    if (!allowedTargets.includes(toStatus)) {
      return {
        allowed: false,
        error:
          toStatus === 'CANCELLED'
            ? `Order cannot be cancelled once it is ${getOrderStatusLabel(fromStatus)}.`
            : 'Customers cannot modify fulfillment or delivery status.',
      };
    }
    return {
      allowed: true,
      shouldReleaseStock: toStatus === 'CANCELLED',
    };
  }

  // Manufacturer or Admin transition matrix
  const allowedTargets = MANUFACTURER_ALLOWED_TRANSITIONS[fromStatus] || [];
  if (!allowedTargets.includes(toStatus)) {
    return {
      allowed: false,
      error: `Invalid status transition from ${getOrderStatusLabel(fromStatus)} to ${getOrderStatusLabel(toStatus)}.`,
    };
  }

  if (toStatus === 'DELIVERED') {
    const src = String(deliveryConfirmationSource ?? '').trim().toUpperCase();
    if (src !== 'MANUFACTURER_DIRECT' && src !== 'COURIER_CONFIRMED') {
      return {
        allowed: false,
        error: 'Explicit delivery confirmation source (Manufacturer Direct or Courier Confirmed) is required to mark an order Delivered.',
      };
    }
  }

  return {
    allowed: true,
    // Finalize reserved stock into sold stock on Picked Up / Dispatch (and idempotently on Delivered if skipped)
    shouldFinalizeStock:
      toStatus === 'PICKED_UP' || toStatus === 'DISPATCHED' || toStatus === 'DELIVERED',
    // Release reserved stock when cancelled or rejected before dispatch
    shouldReleaseStock: toStatus === 'CANCELLED' || toStatus === 'REJECTED',
  };
}

export function parseSizeWeightGrams(sizeLabel: unknown): number {
  const text = String(sizeLabel ?? '').trim().toLowerCase();
  const kgMatch = text.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kgMatch) return Math.round(Number(kgMatch[1]) * 1000);
  const gMatch = text.match(/(\d+(?:\.\d+)?)\s*g/);
  if (gMatch) return Math.round(Number(gMatch[1]));
  return 500;
}

export function formatWeightFromGrams(totalGrams: number): string {
  if (!Number.isFinite(totalGrams) || totalGrams <= 0) return '0 g';
  if (totalGrams >= 1000) {
    const kg = totalGrams / 1000;
    return `${Number.isInteger(kg) ? kg : Number(kg.toFixed(2))} kg`;
  }
  return `${Math.round(totalGrams)} g`;
}

export function generateOrderNumber(sequenceHint?: number): string {
  const num =
    typeof sequenceHint === 'number' && Number.isFinite(sequenceHint)
      ? Math.floor(sequenceHint)
      : Math.floor(10000 + Math.random() * 89999);
  return `PP-${num}`;
}

export function generateInvoiceNumber(orderNumber: string): string {
  const clean = String(orderNumber || 'ORDER').replace(/[^A-Za-z0-9-]/g, '');
  return `INV-${clean}`;
}

export interface AuthoritativeTotalsInput {
  items: Array<{
    productId: string;
    name: string;
    maker: string;
    sizeLabel: string;
    unitPrice: number;
    quantity: number;
    image?: string;
    manufacturerId?: string | null;
  }>;
  promoCode?: string;
  deliveryCharge?: number;
  taxRate?: number; // Pass 0 when no tax rate is configured — never invent arbitrary GST
}

export interface AuthoritativeTotalsResult {
  items: OrderItemSnapshot[];
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  tax: number;
  total: number;
  totalWeightGrams: number;
  totalWeightLabel: string;
}

export function calculateAuthoritativeOrderTotals(
  input: AuthoritativeTotalsInput
): AuthoritativeTotalsResult {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Order must contain at least one pickle item.');
  }

  const normalizedItems: OrderItemSnapshot[] = [];
  let subtotal = 0;
  let totalWeightGrams = 0;

  for (const raw of input.items) {
    const qty = Math.floor(Number(raw.quantity));
    const unitPrice = Math.round(Number(raw.unitPrice));
    if (!raw.productId || !raw.name) {
      throw new Error('Each order item must specify product ID and product name.');
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Invalid quantity for ${raw.name}.`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Invalid unit price for ${raw.name}.`);
    }
    const weightGrams = parseSizeWeightGrams(raw.sizeLabel);
    const lineTotal = unitPrice * qty;
    subtotal += lineTotal;
    totalWeightGrams += weightGrams * qty;

    normalizedItems.push({
      productId: String(raw.productId),
      name: String(raw.name),
      maker: String(raw.maker || 'MA INTI PACHALLU'),
      sizeLabel: String(raw.sizeLabel || '500 g'),
      weightGrams,
      unitPrice,
      quantity: qty,
      lineTotal,
      image: String(raw.image || ''),
      manufacturerId: raw.manufacturerId ?? null,
    });
  }

  const promo = String(input.promoCode ?? '').trim();
  const discount = promo ? Math.round(subtotal * 0.1) : 0;
  const deliveryCharge = Math.max(0, Math.round(Number(input.deliveryCharge ?? 0)));
  const safeTaxRate =
    typeof input.taxRate === 'number' && Number.isFinite(input.taxRate) && input.taxRate >= 0
      ? input.taxRate
      : 0;
  const taxableBase = Math.max(0, subtotal - discount);
  const tax = safeTaxRate > 0 ? Math.round(taxableBase * safeTaxRate) : 0;
  const total = Math.max(0, taxableBase + tax + deliveryCharge);

  return {
    items: normalizedItems,
    subtotal,
    discount,
    deliveryCharge,
    tax,
    total,
    totalWeightGrams,
    totalWeightLabel: formatWeightFromGrams(totalWeightGrams),
  };
}

export interface ManufacturerOrderBucket {
  manufacturerId: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  tax: number;
  total: number;
}

/**
 * Splits a multi-manufacturer checkout cleanly into separate manufacturer-specific
 * fulfillment buckets whose totals sum EXACTLY to the customer's single checkout total
 * (zero double-charging, zero lost rupees to rounding).
 */
export function groupCheckoutItemsByManufacturer(
  totals: AuthoritativeTotalsResult,
  fallbackManufacturerId: string
): ManufacturerOrderBucket[] {
  const byMfg = new Map<string, OrderItemSnapshot[]>();
  for (const item of totals.items) {
    const key = String(item.manufacturerId || fallbackManufacturerId || 'UNASSIGNED');
    const arr = byMfg.get(key) ?? [];
    arr.push(item);
    byMfg.set(key, arr);
  }

  const entries = Array.from(byMfg.entries());
  if (entries.length === 1) {
    const [manufacturerId, items] = entries[0];
    return [
      {
        manufacturerId,
        items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        deliveryCharge: totals.deliveryCharge,
        tax: totals.tax,
        total: totals.total,
      },
    ];
  }

  let remDiscount = totals.discount;
  let remDelivery = totals.deliveryCharge;
  let remTax = totals.tax;

  return entries.map(([manufacturerId, items], idx) => {
    const sub = items.reduce((s, i) => s + i.lineTotal, 0);
    const ratio = totals.subtotal > 0 ? sub / totals.subtotal : 1 / entries.length;
    const isLast = idx === entries.length - 1;

    const disc = isLast ? remDiscount : Math.round(totals.discount * ratio);
    const deliv = isLast ? remDelivery : Math.round(totals.deliveryCharge * ratio);
    const tx = isLast ? remTax : Math.round(totals.tax * ratio);

    remDiscount -= disc;
    remDelivery -= deliv;
    remTax -= tx;

    return {
      manufacturerId,
      items,
      subtotal: sub,
      discount: disc,
      deliveryCharge: deliv,
      tax: tx,
      total: Math.max(0, sub - disc + tx + deliv),
    };
  });
}

function formatShortTs(iso: string | null | undefined): string {
  if (!iso) return 'Pending';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildOrderTrackingTimeline(order: {
  status: CanonicalOrderStatus;
  createdAt?: string | null;
  confirmedAt?: string | null;
  preparingAt?: string | null;
  readyForDispatchAt?: string | null;
  pickedUpAt?: string | null;
  dispatchedAt?: string | null;
  outForDeliveryAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  rejectedAt?: string | null;
  returnedAt?: string | null;
  courierPartner?: string | null;
  trackingId?: string | null;
  deliveryConfirmationSource?: string | null;
  deliveryProofNote?: string | null;
}): OrderTimelineStep[] {
  const useLegacyDispatchLabel =
    order.status === 'DISPATCHED' || (Boolean(order.dispatchedAt) && !order.pickedUpAt && order.status !== 'PICKED_UP');

  const stageDefs: Array<{
    key: CanonicalOrderStatus;
    matchStatuses: CanonicalOrderStatus[];
    label: string;
    rawTs: string | null | undefined;
  }> = [
    {
      key: 'NEW_ORDER',
      matchStatuses: ['NEW_ORDER'],
      label: 'Order Placed',
      rawTs: order.createdAt,
    },
    {
      key: 'CONFIRMED',
      matchStatuses: ['CONFIRMED'],
      label: 'Order Confirmed',
      rawTs: order.confirmedAt,
    },
    {
      key: 'PREPARING',
      matchStatuses: ['PREPARING'],
      label: 'Preparing',
      rawTs: order.preparingAt,
    },
    {
      key: 'READY_FOR_DISPATCH',
      matchStatuses: ['READY_FOR_DISPATCH'],
      label: 'Ready for Dispatch',
      rawTs: order.readyForDispatchAt,
    },
    {
      key: useLegacyDispatchLabel ? 'DISPATCHED' : 'PICKED_UP',
      matchStatuses: ['PICKED_UP', 'DISPATCHED'],
      label: useLegacyDispatchLabel ? 'Dispatched' : 'Picked Up',
      rawTs: order.pickedUpAt || order.dispatchedAt,
    },
    {
      key: order.status === 'OUT_FOR_DELIVERY' ? 'OUT_FOR_DELIVERY' : 'IN_TRANSIT',
      matchStatuses: ['IN_TRANSIT', 'OUT_FOR_DELIVERY'],
      label: order.status === 'OUT_FOR_DELIVERY' ? 'Out for Delivery' : 'In Transit',
      rawTs: order.outForDeliveryAt,
    },
    {
      key: 'DELIVERED',
      matchStatuses: ['DELIVERED'],
      label: 'Delivered',
      rawTs: order.deliveredAt,
    },
  ];

  const coreIdx = stageDefs.findIndex((s) => s.matchStatuses.includes(order.status));
  const isExceptional = coreIdx === -1;

  const steps: OrderTimelineStep[] = stageDefs.map((stage, idx) => {
    const rawTs = stage.rawTs;
    const completed = isExceptional ? Boolean(rawTs) || idx === 0 : idx <= coreIdx;
    const current = !isExceptional && idx === coreIdx;

    let note: string | undefined;
    if (
      (stage.key === 'DISPATCHED' || stage.key === 'PICKED_UP') &&
      (order.courierPartner || order.trackingId)
    ) {
      note = [
        order.courierPartner ? `Courier: ${order.courierPartner}` : '',
        order.trackingId ? `Tracking ID: ${order.trackingId}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    if (stage.key === 'DELIVERED' && completed) {
      const srcLabel =
        order.deliveryConfirmationSource === 'COURIER_CONFIRMED'
          ? 'Confirmed by Courier'
          : order.deliveryConfirmationSource === 'MANUFACTURER_DIRECT'
          ? 'Confirmed by Manufacturer Delivery'
          : '';
      note = [srcLabel, order.deliveryProofNote || ''].filter(Boolean).join(' · ') || undefined;
    }

    return {
      key: stage.key,
      label: stage.label,
      timestamp: rawTs ? formatShortTs(rawTs) : completed ? 'Completed' : 'Pending',
      completed,
      current,
      note,
    };
  });

  if (isExceptional) {
    const exceptTs =
      order.status === 'CANCELLED'
        ? order.cancelledAt
        : order.status === 'REJECTED'
        ? order.rejectedAt
        : order.status === 'RETURNED'
        ? order.returnedAt
        : null;
    steps.push({
      key: order.status,
      label: getOrderStatusLabel(order.status),
      timestamp: exceptTs ? formatShortTs(exceptTs) : 'Recorded',
      completed: true,
      current: true,
    });
  }

  return steps;
}

export interface ManufacturerOrderFilterOptions {
  status?: 'ALL' | CanonicalOrderStatus;
  pickleFilter?: string; // Exact product ID or product name substring ("Sort by Pickle")
  customerFilter?: string; // Customer profile name search ("Sort by Customer")
  searchQuery?: string; // Order #, customer name/phone, pickle name, batch #, tracking ID
  sortBy?: 'latest' | 'oldest' | 'order_id' | 'status' | 'pickle' | 'customer';
}

const STATUS_SORT_ORDER: Record<string, number> = {
  NEW_ORDER: 1,
  CONFIRMED: 2,
  PREPARING: 3,
  READY_FOR_DISPATCH: 4,
  PICKED_UP: 5,
  DISPATCHED: 5,
  IN_TRANSIT: 6,
  OUT_FOR_DELIVERY: 6,
  DELIVERED: 7,
  DELIVERY_FAILED: 8,
  RETURN_REQUESTED: 9,
  RETURNED: 10,
  CANCELLED: 11,
  REJECTED: 12,
};

/**
 * Filters & sorts Manufacturer customer orders (newest-first by default).
 * Supports:
 * 1. Sort by Pickle (matches any order containing that pickle, including multi-pickle orders)
 * 2. Sort by Customer (matches customer profile name)
 * 3. Search across Order ID, Customer, Pickle, Batch Number, and Tracking ID
 * 4. Explicit sort modes (latest, oldest, order_id, status, pickle, customer)
 */
export function filterManufacturerCustomerOrders(
  orders: ManagedCustomerOrder[],
  filters: ManufacturerOrderFilterOptions
): ManagedCustomerOrder[] {
  const statusFilter = filters.status && filters.status !== 'ALL' ? filters.status : null;
  const pickleNeedle = String(filters.pickleFilter ?? '').trim().toLowerCase();
  const customerNeedle = String(filters.customerFilter ?? '').trim().toLowerCase();
  const searchNeedle = String(filters.searchQuery ?? '').trim().toLowerCase();
  const sortBy = filters.sortBy || 'latest';

  return orders
    .filter((order) => {
      if (statusFilter) {
        if (statusFilter === 'IN_TRANSIT') {
          if (
            order.status !== 'IN_TRANSIT' &&
            order.status !== 'OUT_FOR_DELIVERY' &&
            order.status !== 'DISPATCHED'
          ) {
            return false;
          }
        } else if (order.status !== statusFilter) {
          return false;
        }
      }
      if (pickleNeedle) {
        const hasPickle = order.items.some(
          (item) =>
            item.productId.toLowerCase() === pickleNeedle ||
            item.name.toLowerCase() === pickleNeedle ||
            item.name.toLowerCase().includes(pickleNeedle)
        );
        if (!hasPickle) return false;
      }
      if (customerNeedle) {
        const matchesCustomer =
          order.customerName.toLowerCase().includes(customerNeedle) ||
          order.customerPhone.toLowerCase().includes(customerNeedle) ||
          order.orderNumber.toLowerCase().includes(customerNeedle);
        if (!matchesCustomer) return false;
      }
      if (searchNeedle) {
        const matchesOrder =
          order.orderNumber.toLowerCase().includes(searchNeedle) ||
          order.id.toLowerCase().includes(searchNeedle) ||
          order.customerName.toLowerCase().includes(searchNeedle) ||
          order.customerPhone.toLowerCase().includes(searchNeedle) ||
          order.trackingId.toLowerCase().includes(searchNeedle) ||
          order.courierPartner.toLowerCase().includes(searchNeedle) ||
          order.items.some(
            (it) =>
              it.name.toLowerCase().includes(searchNeedle) ||
              String(it.batchNumber ?? '').toLowerCase().includes(searchNeedle)
          ) ||
          (order.batchAllocations ?? []).some((a) =>
            a.batchCode.toLowerCase().includes(searchNeedle)
          );
        if (!matchesOrder) return false;
      }
      return true;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '');
        case 'order_id':
          return a.orderNumber.localeCompare(b.orderNumber);
        case 'status': {
          const rankDiff = (STATUS_SORT_ORDER[a.status] ?? 99) - (STATUS_SORT_ORDER[b.status] ?? 99);
          return rankDiff !== 0
            ? rankDiff
            : Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
        }
        case 'pickle': {
          const nameDiff = (a.items[0]?.name || '').localeCompare(b.items[0]?.name || '');
          return nameDiff !== 0
            ? nameDiff
            : Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
        }
        case 'customer': {
          const custDiff = a.customerName.localeCompare(b.customerName);
          return custDiff !== 0
            ? custDiff
            : Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
        }
        case 'latest':
        default:
          return Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
      }
    });
}

export function buildAuthoritativeInvoiceSnapshot(params: {
  invoiceNumber: string;
  orderId: string;
  orderNumber: string;
  invoiceDate: string;
  manufacturer: {
    businessName?: string;
    address?: string;
    contactPhone?: string;
    contactEmail?: string;
    gstin?: string;
    fssai?: string;
  };
  customer: {
    name?: string;
    phone?: string;
    email?: string;
    deliveryAddress?: string;
  };
  items: OrderItemSnapshot[];
  subtotal: number;
  taxAmount: number;
  deliveryCharge: number;
  discountAmount: number;
  grandTotal: number;
  paymentMethod: string;
  paymentStatus: string;
  transactionRef?: string;
}): AuthoritativeInvoiceSnapshot {
  const isPaid =
    String(params.paymentStatus || '').toUpperCase() === 'SUCCESS' ||
    String(params.paymentStatus || '').toUpperCase() === 'PAID';
  const amountPaid = isPaid ? params.grandTotal : 0;
  const amountDue = isPaid ? 0 : params.grandTotal;

  return {
    invoiceNumber: params.invoiceNumber,
    orderId: params.orderId,
    orderNumber: params.orderNumber,
    invoiceDate: params.invoiceDate,
    manufacturer: {
      businessName: params.manufacturer.businessName?.trim() || 'MA INTI PACHALLU Partner',
      address: params.manufacturer.address?.trim() || 'Authorized Manufacturing Unit',
      contactPhone: params.manufacturer.contactPhone?.trim() || '',
      contactEmail: params.manufacturer.contactEmail?.trim() || '',
      gstin: params.manufacturer.gstin?.trim() || '',
      fssai: params.manufacturer.fssai?.trim() || '',
    },
    customer: {
      name: params.customer.name?.trim() || 'Customer',
      phone: params.customer.phone?.trim() || '',
      email: params.customer.email?.trim() || '',
      deliveryAddress: params.customer.deliveryAddress?.trim() || '',
    },
    items: params.items.map((item) => ({
      productId: item.productId,
      productName: item.name,
      sizeLabel: item.sizeLabel,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      batchNumber: item.batchNumber ?? null,
    })),
    subtotal: params.subtotal,
    taxAmount: params.taxAmount,
    taxLabel: params.taxAmount > 0 ? 'Applicable Tax' : 'Tax (Not Configured / Exempt)',
    deliveryCharge: params.deliveryCharge,
    discountAmount: params.discountAmount,
    grandTotal: params.grandTotal,
    amountPaid,
    amountDue,
    paymentMethod: params.paymentMethod || 'Cash on Delivery',
    paymentStatus: params.paymentStatus || 'PENDING',
    transactionRef: params.transactionRef?.trim() || '',
  };
}
