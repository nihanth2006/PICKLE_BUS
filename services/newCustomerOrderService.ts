import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  fetchSupabaseEdgeBinary,
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';
import {
  buildAuthoritativeInvoiceSnapshot,
  buildOrderTrackingTimeline,
  calculateAuthoritativeOrderTotals,
  filterManufacturerCustomerOrders,
  formatWeightFromGrams,
  generateInvoiceNumber,
  generateOrderNumber,
  getOrderStatusLabel,
  normalizeOrderStatus,
  parseSizeWeightGrams,
  validateOrderStatusTransition,
  type AuthoritativeInvoiceSnapshot,
  type CanonicalOrderStatus,
  type DeliveryConfirmationSource,
  type ManagedCustomerOrder,
  type OrderItemSnapshot,
} from './newCustomerOrderRules';

export interface PlaceCustomerOrderPayload {
  items: Array<{
    productId: string;
    name: string;
    maker?: string;
    sizeLabel: string;
    unitPrice: number;
    quantity: number;
    image?: string;
  }>;
  address: string;
  paymentMethod?: string;
  promoCode?: string;
  deliveryCharge?: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
}

export interface ManufacturerOrderListResponse {
  ok: boolean;
  orders: ManagedCustomerOrder[];
  pickleOptions: Array<{ productId: string; name: string; orderCount: number }>;
  customerOptions: Array<{ customerId: string; name: string; phone: string; orderCount: number }>;
  summary: {
    totalOrders: number;
    newOrders: number;
    inProgress: number;
    inTransit: number;
    delivered: number;
  };
  error?: string;
}

export interface PersistedNotificationItem {
  id: string;
  role: 'customer' | 'supplier' | 'manufacturer';
  icon: string;
  title: string;
  body: string;
  time: string;
  targetRoute?: string;
  unread: boolean;
  createdAt?: string;
}

function mapRawOrderRowToManaged(row: any): ManagedCustomerOrder {
  const status = normalizeOrderStatus(row.status);
  const rawItems: any[] = Array.isArray(row.items) ? row.items : [];
  const items: OrderItemSnapshot[] = rawItems.map((it: any) => {
    const sizeLabel = String(it.sizeLabel ?? it.size_label ?? '500 g');
    const qty = Math.max(1, Math.floor(Number(it.quantity ?? 1)));
    const unitPrice = Math.max(0, Math.round(Number(it.unitPrice ?? it.unit_price ?? 0)));
    const weightGrams = Number(it.weightGrams ?? it.weight_grams ?? parseSizeWeightGrams(sizeLabel));
    return {
      productId: String(it.productId ?? it.product_id ?? ''),
      name: String(it.name ?? it.product_name ?? 'Pickle Jar'),
      maker: String(it.maker ?? 'MA INTI PACHALLU'),
      sizeLabel,
      weightGrams,
      unitPrice,
      quantity: qty,
      lineTotal: Number(it.lineTotal ?? it.line_total ?? unitPrice * qty),
      image: String(it.image ?? ''),
      manufacturerId: it.manufacturerId ?? it.manufacturer_id ?? row.manufacturer_id ?? null,
    };
  });

  const totalWeightGrams = items.reduce((s, it) => s + it.weightGrams * it.quantity, 0);
  const createdAt = String(row.created_at ?? new Date().toISOString());
  const orderNumber = String(row.order_number || row.id);
  const invoiceNumber = String(row.invoice_number || generateInvoiceNumber(orderNumber));

  const timeline = buildOrderTrackingTimeline({
    status,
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
    courierPartner: row.courier_partner ?? null,
    trackingId: row.tracking_id ?? null,
    deliveryConfirmationSource: row.delivery_confirmation_source ?? null,
    deliveryProofNote: row.delivery_proof_note ?? null,
  });

  return {
    id: String(row.id),
    orderNumber,
    checkoutGroupId: row.checkout_group_id ?? null,
    customerId: String(row.user_id ?? ''),
    customerProfileId: row.customer_profile_id ?? row.user_id ?? null,
    customerName: String(row.customer_name || 'Customer'),
    customerPhone: String(row.customer_phone || ''),
    customerEmail: String(row.customer_email || ''),
    manufacturerId: row.manufacturer_id ?? null,
    manufacturerProfileId: row.manufacturer_profile_id ?? null,
    manufacturerName: String(row.manufacturer_name || items[0]?.maker || 'MA INTI PACHALLU Partner'),
    status,
    statusLabel: getOrderStatusLabel(status),
    paymentMethod: String(row.payment_method || 'Razorpay'),
    paymentStatus: String(row.payment_status || 'PENDING'),
    transactionRef: String(row.razorpay_payment_id || row.transaction_ref || ''),
    deliveryAddress: String(row.address || ''),
    dateLabel: String(row.date_label || createdAt.slice(0, 10)),
    expectedDate: String(row.expected_date || ''),
    items,
    subtotal: Number(row.subtotal ?? 0),
    deliveryCharge: Number(row.delivery_charge ?? 0),
    discount: Number(row.discount ?? 0),
    tax: Number(row.tax ?? 0),
    total: Number(row.total ?? 0),
    totalWeightGrams,
    totalWeightLabel: formatWeightFromGrams(totalWeightGrams),
    invoiceNumber,
    courierPartner: String(row.courier_partner || ''),
    trackingId: String(row.tracking_id || ''),
    dispatchNotes: String(row.dispatch_notes || ''),
    deliveryConfirmationSource: String(row.delivery_confirmation_source || ''),
    deliveryProofNote: String(row.delivery_proof_note || ''),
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
    timeline,
  };
}

function buildFallbackInvoice(order: ManagedCustomerOrder, existingRow?: any): AuthoritativeInvoiceSnapshot {
  if (existingRow?.invoice_snapshot && typeof existingRow.invoice_snapshot === 'object') {
    return existingRow.invoice_snapshot as AuthoritativeInvoiceSnapshot;
  }
  return buildAuthoritativeInvoiceSnapshot({
    invoiceNumber: order.invoiceNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    invoiceDate: order.createdAt,
    manufacturer: {
      businessName: order.manufacturerName,
    },
    customer: {
      name: order.customerName,
      phone: order.customerPhone,
      email: order.customerEmail,
      deliveryAddress: order.deliveryAddress,
    },
    items: order.items,
    subtotal: order.subtotal,
    taxAmount: order.tax,
    deliveryCharge: order.deliveryCharge,
    discountAmount: order.discount,
    grandTotal: order.total,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    transactionRef: order.transactionRef,
  });
}

async function getCurrentAuthUserId(): Promise<string | null> {
  if (!supabase || !isSupabaseConfigured()) return null;
  try {
    const { data } = await supabase.auth.getUser();
    return data.user?.id ?? null;
  } catch {
    return null;
  }
}

export async function placeCustomerOrderApi(payload: PlaceCustomerOrderPayload): Promise<{
  ok: true;
  order: ManagedCustomerOrder;
  orders: ManagedCustomerOrder[];
  checkoutGroupId?: string | null;
}> {
  const edgeRes = await invokeSupabaseEdgeFunction<{
    ok: true;
    order: ManagedCustomerOrder;
    orders: ManagedCustomerOrder[];
    checkoutGroupId?: string | null;
  }>('new-customer-orders', {
    action: 'place',
    ...(payload as unknown as Record<string, any>),
  });

  if (edgeRes.ok && edgeRes.data) {
    return edgeRes.data;
  }

  if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
    const userId = await getCurrentAuthUserId();
    if (!userId) {
      throw new Error('Please sign in to your customer account to place an order.');
    }

    // Recompute authoritative prices from live customer_products catalog
    const productIds = Array.from(new Set(payload.items.map((i) => i.productId).filter(Boolean)));
    const { data: catalogRows } = await supabase
      .from('customer_products')
      .select('id, name, maker, weight_label, price, image, is_available, manual_out_of_stock')
      .in('id', productIds);

    const catMap = new Map<string, any>();
    for (const c of catalogRows ?? []) catMap.set(String(c.id), c);

    const verifiedItems = payload.items.map((item) => {
      const cat = catMap.get(item.productId);
      if (cat && (cat.is_available === false || cat.manual_out_of_stock)) {
        throw new Error(`${cat.name || item.name} is currently Out of Stock.`);
      }
      let unitPrice = Math.round(Number(item.unitPrice));
      if (cat && Number(cat.price) > 0) {
        const baseGrams = parseSizeWeightGrams(cat.weight_label || '500 g');
        const reqGrams = parseSizeWeightGrams(item.sizeLabel);
        unitPrice =
          baseGrams > 0 && reqGrams > 0 && reqGrams !== baseGrams
            ? Math.max(1, Math.round((Number(cat.price) * reqGrams) / baseGrams))
            : Math.round(Number(cat.price));
      }
      return {
        productId: item.productId,
        name: String(cat?.name || item.name),
        maker: String(cat?.maker || item.maker || 'MA INTI PACHALLU'),
        sizeLabel: item.sizeLabel || String(cat?.weight_label || '500 g'),
        unitPrice,
        quantity: item.quantity,
        image: String(item.image || cat?.image || ''),
      };
    });

    const totals = calculateAuthoritativeOrderTotals({
      items: verifiedItems,
      promoCode: payload.promoCode,
      deliveryCharge: payload.deliveryCharge ?? 0,
      taxRate: 0.085,
    });

    const nowIso = new Date().toISOString();
    const orderNumber = generateOrderNumber();
    const orderId = `PP-C-${Math.floor(290000 + Math.random() * 900000)}`;
    const expectedDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const invoiceNumber = generateInvoiceNumber(orderNumber);
    const timeline = buildOrderTrackingTimeline({ status: 'NEW_ORDER', createdAt: nowIso });

    const { data: inserted, error } = await supabase
      .from('customer_orders')
      .insert({
        id: orderId,
        user_id: userId,
        date_label: nowIso.slice(0, 10),
        status: 'NEW_ORDER',
        payment_status: 'PENDING',
        expected_date: expectedDate,
        items: totals.items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.tax,
        total: totals.total,
        address: payload.address,
        payment_method: payload.paymentMethod || 'Cash on Delivery',
        timeline,
        order_number: orderNumber,
        invoice_number: invoiceNumber,
        customer_name: payload.customerName || 'Customer',
        customer_phone: payload.customerPhone || '',
        customer_email: payload.customerEmail || '',
      })
      .select('*')
      .single();

    if (error || !inserted) {
      // Phase 4B revokes direct client INSERT on customer_orders for payment tamper protection;
      // surface a clear actionable message guiding deployment of new-customer-orders or Razorpay checkout.
      throw new Error(
        error?.message?.toLowerCase().includes('permission denied')
          ? 'Cash on Delivery order placement requires the `new-customer-orders` Supabase Edge Function to be deployed, or use Razorpay Secure Payment which is live now.'
          : error?.message || 'Unable to place customer order.'
      );
    }

    const mapped = mapRawOrderRowToManaged(inserted);
    return { ok: true, order: mapped, orders: [mapped], checkoutGroupId: null };
  }

  throw new Error(edgeRes.error || 'Customer order request failed.');
}

export async function fetchCustomerMyOrders(): Promise<ManagedCustomerOrder[]> {
  const edgeRes = await invokeSupabaseEdgeFunction<{
    ok: true;
    orders: ManagedCustomerOrder[];
  }>('new-customer-orders', { action: 'my_orders' });

  if (edgeRes.ok && Array.isArray(edgeRes.data?.orders)) {
    return edgeRes.data.orders;
  }

  if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
    const userId = await getCurrentAuthUserId();
    if (!userId) return [];
    const { data, error } = await supabase
      .from('customer_orders')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) {
      throw new Error(error.message || 'Unable to load your orders.');
    }
    return (data ?? []).map(mapRawOrderRowToManaged);
  }

  throw new Error(edgeRes.error || 'Unable to load your orders.');
}

export async function fetchCustomerOrderById(orderId: string): Promise<{
  order: ManagedCustomerOrder;
  invoice: AuthoritativeInvoiceSnapshot;
}> {
  const edgeRes = await invokeSupabaseEdgeFunction<{
    ok: true;
    order: ManagedCustomerOrder;
    invoice: AuthoritativeInvoiceSnapshot;
  }>('new-customer-orders', { action: 'get_order', orderId });

  if (edgeRes.ok && edgeRes.data?.order) {
    return { order: edgeRes.data.order, invoice: edgeRes.data.invoice };
  }

  if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
    const [{ data: row, error }, { data: invRow }] = await Promise.all([
      supabase.from('customer_orders').select('*').eq('id', orderId).maybeSingle(),
      supabase.from('new_order_invoices').select('*').eq('order_id', orderId).maybeSingle(),
    ]);
    if (error || !row) {
      throw new Error(error?.message || 'Order not found.');
    }
    const order = mapRawOrderRowToManaged(row);
    const invoice = buildFallbackInvoice(order, invRow);
    return { order, invoice };
  }

  throw new Error(edgeRes.error || 'Unable to load order details.');
}

export async function cancelCustomerOrderApi(orderId: string): Promise<ManagedCustomerOrder> {
  const edgeRes = await invokeSupabaseEdgeFunction<{ ok: true; order: ManagedCustomerOrder }>(
    'new-customer-orders',
    { action: 'cancel', orderId }
  );

  if (edgeRes.ok && edgeRes.data?.order) {
    return edgeRes.data.order;
  }

  if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
    const userId = await getCurrentAuthUserId();
    if (!userId) throw new Error('Please sign in to cancel an order.');

    const { data: existing, error: fetchErr } = await supabase
      .from('customer_orders')
      .select('*')
      .eq('id', orderId)
      .eq('user_id', userId)
      .maybeSingle();
    if (fetchErr || !existing) throw new Error(fetchErr?.message || 'Order not found.');

    const check = validateOrderStatusTransition({
      fromStatus: normalizeOrderStatus(existing.status),
      toStatus: 'CANCELLED',
      actorRole: 'customer',
    });
    if (!check.allowed) {
      throw new Error(check.error || 'Order cannot be cancelled at this stage.');
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updErr } = await supabase
      .from('customer_orders')
      .update({ status: 'CANCELLED', cancelled_at: nowIso })
      .eq('id', orderId)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (updErr || !updated) {
      throw new Error(
        updErr?.message?.toLowerCase().includes('permission denied')
          ? 'Order cancellation requires the `new-customer-orders` Supabase Edge Function to be deployed.'
          : updErr?.message || 'Unable to cancel order.'
      );
    }
    return mapRawOrderRowToManaged(updated);
  }

  throw new Error(edgeRes.error || 'Unable to cancel order.');
}

export async function fetchManufacturerCustomerOrders(filters?: {
  status?: 'ALL' | CanonicalOrderStatus;
  pickle?: string;
  customer?: string;
}): Promise<ManufacturerOrderListResponse> {
  const edgeRes = await invokeSupabaseEdgeFunction<ManufacturerOrderListResponse>(
    'new-customer-orders',
    {
      action: 'manufacturer_orders',
      status: filters?.status && filters.status !== 'ALL' ? filters.status : undefined,
      pickle: filters?.pickle?.trim() || undefined,
      customer: filters?.customer?.trim() || undefined,
    }
  );

  if (edgeRes.ok && edgeRes.data) {
    return edgeRes.data;
  }

  if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
    const userId = await getCurrentAuthUserId();
    if (!userId) {
      return {
        ok: false,
        orders: [],
        pickleOptions: [],
        customerOptions: [],
        summary: { totalOrders: 0, newOrders: 0, inProgress: 0, inTransit: 0, delivered: 0 },
        error: 'Please sign in as an approved Manufacturer.',
      };
    }

    const { data, error } = await supabase
      .from('customer_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(error.message || 'Unable to load customer orders.');
    }

    const allOrders = (data ?? []).map(mapRawOrderRowToManaged);
    const filtered = filterManufacturerCustomerOrders(allOrders, {
      status: filters?.status,
      pickleFilter: filters?.pickle,
      customerFilter: filters?.customer,
    });

    const pickleCount = new Map<string, { productId: string; name: string; orderCount: number }>();
    const customerCount = new Map<string, { customerId: string; name: string; phone: string; orderCount: number }>();

    for (const o of allOrders) {
      const custKey = o.customerId || o.customerName;
      const existingCust = customerCount.get(custKey) ?? {
        customerId: o.customerId,
        name: o.customerName,
        phone: o.customerPhone,
        orderCount: 0,
      };
      existingCust.orderCount += 1;
      customerCount.set(custKey, existingCust);

      const seenPickles = new Set<string>();
      for (const item of o.items) {
        const key = item.productId || item.name;
        if (seenPickles.has(key)) continue;
        seenPickles.add(key);
        const existingP = pickleCount.get(key) ?? {
          productId: item.productId,
          name: item.name,
          orderCount: 0,
        };
        existingP.orderCount += 1;
        pickleCount.set(key, existingP);
      }
    }

    return {
      ok: true,
      orders: filtered,
      pickleOptions: Array.from(pickleCount.values()).sort((a, b) => b.orderCount - a.orderCount),
      customerOptions: Array.from(customerCount.values()).sort((a, b) => b.orderCount - a.orderCount),
      summary: {
        totalOrders: allOrders.length,
        newOrders: allOrders.filter((o) => o.status === 'NEW_ORDER').length,
        inProgress: allOrders.filter((o) =>
          ['CONFIRMED', 'PREPARING', 'READY_FOR_DISPATCH'].includes(o.status)
        ).length,
        inTransit: allOrders.filter((o) =>
          ['DISPATCHED', 'OUT_FOR_DELIVERY'].includes(o.status)
        ).length,
        delivered: allOrders.filter((o) => o.status === 'DELIVERED').length,
      },
    };
  }

  throw new Error(edgeRes.error || 'Unable to load manufacturer orders.');
}

export async function updateManufacturerOrderStatusApi(
  orderId: string,
  payload: {
    status: CanonicalOrderStatus;
    courierPartner?: string;
    trackingId?: string;
    dispatchNotes?: string;
    deliveryConfirmationSource?: DeliveryConfirmationSource;
    deliveryProofNote?: string;
  }
): Promise<ManagedCustomerOrder> {
  const edgeRes = await invokeSupabaseEdgeFunction<{ ok: true; order: ManagedCustomerOrder }>(
    'new-customer-orders',
    { action: 'update_status', orderId, ...payload }
  );

  if (edgeRes.ok && edgeRes.data?.order) {
    return edgeRes.data.order;
  }

  throw new Error(
    edgeRes.error ||
      'Order fulfillment status updates require the `new-customer-orders` Supabase Edge Function.'
  );
}

export async function fetchOrderInvoiceApi(orderId: string): Promise<{
  invoice: AuthoritativeInvoiceSnapshot;
  order: ManagedCustomerOrder;
}> {
  const edgeRes = await invokeSupabaseEdgeFunction<{
    ok: true;
    invoice: AuthoritativeInvoiceSnapshot;
    order: ManagedCustomerOrder;
  }>('new-customer-orders', { action: 'get_invoice', orderId });

  if (edgeRes.ok && edgeRes.data?.invoice && edgeRes.data?.order) {
    return { invoice: edgeRes.data.invoice, order: edgeRes.data.order };
  }

  if (isEdgeFunctionUnavailable(edgeRes)) {
    return fetchCustomerOrderById(orderId);
  }

  throw new Error(edgeRes.error || 'Unable to load order invoice.');
}

/**
 * Downloads the authoritative PicklePro PDF invoice directly from the
 * `new-customer-orders` Supabase Edge Function.
 */
export async function downloadOrderInvoicePdf(
  orderId: string,
  invoiceNumber?: string
): Promise<{ ok: boolean; fileName?: string; error?: string }> {
  try {
    const res = await fetchSupabaseEdgeBinary('new-customer-orders', {
      method: 'GET',
      queryParams: {
        action: 'invoice_pdf',
        orderId,
      },
    });

    if (!res.ok || !res.response) {
      return { ok: false, error: res.error || `Unable to download PDF (${res.status}).` };
    }

    const safeFileName = `PicklePro-Invoice-${String(invoiceNumber || orderId).replace(/[^A-Za-z0-9-_]/g, '')}.pdf`;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = await res.response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = safeFileName;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      setTimeout(() => {
        try {
          document.body.removeChild(anchor);
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore cleanup errors
        }
      }, 1500);
      return { ok: true, fileName: safeFileName };
    }

    return {
      ok: true,
      fileName: safeFileName,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Unable to download PDF invoice.' };
  }
}

export async function fetchNotificationInbox(
  role?: 'customer' | 'manufacturer' | 'supplier'
): Promise<PersistedNotificationItem[]> {
  try {
    const edgeRes = await invokeSupabaseEdgeFunction<{
      ok: true;
      notifications: PersistedNotificationItem[];
    }>('new-customer-orders', { action: 'notifications_inbox', role });
    if (edgeRes.ok && Array.isArray(edgeRes.data?.notifications)) {
      return edgeRes.data.notifications;
    }

    if (isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
      const userId = await getCurrentAuthUserId();
      if (!userId) return [];
      let query = supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (role) {
        query = query.eq('role', role);
      }
      const { data } = await query;
      return (data ?? []).map((n: any) => ({
        id: String(n.id),
        role: (n.role === 'manufacturer' || n.role === 'supplier' ? n.role : 'customer') as
          | 'customer'
          | 'supplier'
          | 'manufacturer',
        icon: String(n.icon || 'notifications-outline'),
        title: String(n.title || 'Notification'),
        body: String(n.body || n.message || ''),
        time: String(n.time_label || 'Recent'),
        targetRoute: n.target_route ? String(n.target_route) : undefined,
        unread: n.unread !== false && n.read !== true,
        createdAt: n.created_at ? String(n.created_at) : undefined,
      }));
    }
    return [];
  } catch {
    return [];
  }
}

export async function markPersistedNotificationRead(notificationId: string): Promise<void> {
  try {
    const edgeRes = await invokeSupabaseEdgeFunction('new-customer-orders', {
      action: 'notification_read',
      notificationId,
    });
    if (!edgeRes.ok && isEdgeFunctionUnavailable(edgeRes) && supabase && isSupabaseConfigured()) {
      const userId = await getCurrentAuthUserId();
      if (!userId) return;
      await supabase
        .from('notifications')
        .update({ unread: false })
        .eq('id', notificationId)
        .eq('user_id', userId);
    }
  } catch {
    // non-fatal
  }
}
