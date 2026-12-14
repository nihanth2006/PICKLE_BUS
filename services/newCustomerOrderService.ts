import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import type {
  AuthoritativeInvoiceSnapshot,
  CanonicalOrderStatus,
  DeliveryConfirmationSource,
  ManagedCustomerOrder,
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

function resolveApiUrl(path: string): string {
  const configured = (process.env.EXPO_PUBLIC_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (configured) return `${configured}${path}`;
  return path;
}

async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) return null;
  return data.session.access_token;
}

async function authenticatedJsonFetch<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}
): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Please sign in to continue.');
  }

  const res = await fetch(resolveApiUrl(path), {
    method: options.method ?? 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.ok) {
    throw new Error(payload?.error || `Request failed (${res.status}).`);
  }
  return payload as T;
}

export async function placeCustomerOrderApi(payload: PlaceCustomerOrderPayload): Promise<{
  ok: true;
  order: ManagedCustomerOrder;
  orders: ManagedCustomerOrder[];
  checkoutGroupId?: string | null;
}> {
  return authenticatedJsonFetch('/api/customer-orders/place', {
    method: 'POST',
    body: payload,
  });
}

export async function fetchCustomerMyOrders(): Promise<ManagedCustomerOrder[]> {
  const res = await authenticatedJsonFetch<{ ok: true; orders: ManagedCustomerOrder[] }>(
    '/api/customer-orders/my-orders'
  );
  return Array.isArray(res.orders) ? res.orders : [];
}

export async function fetchCustomerOrderById(orderId: string): Promise<{
  order: ManagedCustomerOrder;
  invoice: AuthoritativeInvoiceSnapshot;
}> {
  const res = await authenticatedJsonFetch<{
    ok: true;
    order: ManagedCustomerOrder;
    invoice: AuthoritativeInvoiceSnapshot;
  }>(`/api/customer-orders/${encodeURIComponent(orderId)}`);
  return { order: res.order, invoice: res.invoice };
}

export async function cancelCustomerOrderApi(orderId: string): Promise<ManagedCustomerOrder> {
  const res = await authenticatedJsonFetch<{ ok: true; order: ManagedCustomerOrder }>(
    `/api/customer-orders/${encodeURIComponent(orderId)}/cancel`,
    { method: 'POST' }
  );
  return res.order;
}

export async function fetchManufacturerCustomerOrders(filters?: {
  status?: 'ALL' | CanonicalOrderStatus;
  pickle?: string;
  customer?: string;
}): Promise<ManufacturerOrderListResponse> {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'ALL') params.set('status', filters.status);
  if (filters?.pickle?.trim()) params.set('pickle', filters.pickle.trim());
  if (filters?.customer?.trim()) params.set('customer', filters.customer.trim());
  const qs = params.toString();
  return authenticatedJsonFetch<ManufacturerOrderListResponse>(
    `/api/manufacturer/customer-orders${qs ? `?${qs}` : ''}`
  );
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
  const res = await authenticatedJsonFetch<{ ok: true; order: ManagedCustomerOrder }>(
    `/api/manufacturer/customer-orders/${encodeURIComponent(orderId)}/status`,
    { method: 'PATCH', body: payload }
  );
  return res.order;
}

export async function fetchOrderInvoiceApi(orderId: string): Promise<{
  invoice: AuthoritativeInvoiceSnapshot;
  order: ManagedCustomerOrder;
}> {
  const res = await authenticatedJsonFetch<{
    ok: true;
    invoice: AuthoritativeInvoiceSnapshot;
    order: ManagedCustomerOrder;
  }>(`/api/customer-orders/${encodeURIComponent(orderId)}/invoice`);
  return { invoice: res.invoice, order: res.order };
}

/**
 * Downloads the authoritative PicklePro PDF invoice for either Customer or Manufacturer.
 * Uses authenticated fetch + Blob <a download> on web (no window.open / window.alert)
 * and returns a clear result object so the UI can display inline confirmation.
 */
export async function downloadOrderInvoicePdf(
  orderId: string,
  invoiceNumber?: string
): Promise<{ ok: boolean; fileName?: string; error?: string }> {
  try {
    const token = await getAccessToken();
    if (!token) {
      return { ok: false, error: 'Please sign in to download the invoice PDF.' };
    }

    const url = resolveApiUrl(`/api/customer-orders/${encodeURIComponent(orderId)}/invoice.pdf`);
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/pdf',
      },
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => null);
      return { ok: false, error: errJson?.error || `Unable to download PDF (${res.status}).` };
    }

    const safeFileName = `PicklePro-Invoice-${String(invoiceNumber || orderId).replace(/[^A-Za-z0-9-_]/g, '')}.pdf`;

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = await res.blob();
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
    const qs = role ? `?role=${encodeURIComponent(role)}` : '';
    const res = await authenticatedJsonFetch<{ ok: true; notifications: PersistedNotificationItem[] }>(
      `/api/notifications/inbox${qs}`
    );
    return Array.isArray(res.notifications) ? res.notifications : [];
  } catch {
    return [];
  }
}

export async function markPersistedNotificationRead(notificationId: string): Promise<void> {
  try {
    await authenticatedJsonFetch(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'PATCH',
    });
  } catch {
    // non-fatal
  }
}
