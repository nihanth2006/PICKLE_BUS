import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CartItem, CustomerProduct } from '@/types';
import {
  canManufacturerMarkAvailable,
  planBackInStockNotifications,
  validateCartAvailability,
} from './newOutOfStockRules';

export interface LiveStockProductSummary {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  price: number;
  weightLabel: string;
  image: string;
  isAvailable: boolean;
  manualOutOfStock: boolean;
  availabilityReason: 'AVAILABLE' | 'MANUAL_OUT_OF_STOCK' | 'STOCK_ZERO';
  hasTrackedFinishedLots: boolean;
  saleableFinishedJars: number;
  subscriberCount: number;
  availabilityUpdatedAt?: string | null;
}

export interface CustomerStockSubscription {
  id: string;
  userId: string;
  productId: string;
  status: 'SUBSCRIBED' | 'NOTIFIED';
  createdAt?: string;
  updatedAt?: string;
  productName: string;
  productPrice: number;
  productWeight: string;
  productImage: string;
  productIsAvailable: boolean;
}

function getApiBaseUrl(): string {
  const configured =
    process.env.EXPO_PUBLIC_API_URL ||
    (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ||
    '';
  if (configured.trim()) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}

async function getAccessToken(): Promise<string> {
  if (!supabase) return '';
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || '';
  } catch {
    return '';
  }
}

export const newOutOfStockService = {
  async fetchLiveProducts(): Promise<{ ok: boolean; products: LiveStockProductSummary[]; error?: string }> {
    const baseUrl = getApiBaseUrl();
    if (isSupabaseConfigured()) {
      try {
        const res = await fetch(`${baseUrl}/api/stock-availability/products`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok && Array.isArray(data.products)) {
          return { ok: true, products: data.products };
        }
      } catch {
        // Fallback to direct Supabase read below if Express API is unreachable
      }

      if (supabase) {
        const { data, error } = await supabase
          .from('customer_products')
          .select('*')
          .order('name', { ascending: true });
        if (!error && Array.isArray(data)) {
          return {
            ok: true,
            products: data.map((row: any) => ({
              id: String(row.id),
              name: String(row.name || ''),
              subtitle: String(row.subtitle || ''),
              category: String(row.category || ''),
              price: Number(row.price || 0),
              weightLabel: String(row.weight_label || '250 g'),
              image: String(row.image || ''),
              isAvailable: row.is_available !== false && !row.manual_out_of_stock,
              manualOutOfStock: Boolean(row.manual_out_of_stock),
              availabilityReason:
                row.is_available === false || row.manual_out_of_stock
                  ? 'MANUAL_OUT_OF_STOCK'
                  : 'AVAILABLE',
              hasTrackedFinishedLots: false,
              saleableFinishedJars: 0,
              subscriberCount: 0,
              availabilityUpdatedAt: row.availability_updated_at || null,
            })),
          };
        }
        return { ok: false, products: [], error: error?.message || 'Unable to load products.' };
      }
    }

    return { ok: false, products: [] };
  },

  async updateProductAvailability(input: {
    productId: string;
    productName: string;
    isAvailable: boolean;
    reason?: string;
    hasTrackedFinishedLots?: boolean;
    saleableFinishedJars?: number;
  }): Promise<{
    ok: boolean;
    message: string;
    notifiedCount: number;
    error?: string;
    persistedToSupabase: boolean;
  }> {
    if (input.isAvailable) {
      const preCheck = canManufacturerMarkAvailable({
        productName: input.productName,
        hasTrackedFinishedLots: Boolean(input.hasTrackedFinishedLots),
        saleableFinishedJars: Number(input.saleableFinishedJars ?? 0),
      });
      if (!preCheck.allowed) {
        return {
          ok: false,
          message: preCheck.error || 'Cannot mark Available with zero finished stock.',
          error: preCheck.error,
          notifiedCount: 0,
          persistedToSupabase: false,
        };
      }
    }

    const token = await getAccessToken();
    const baseUrl = getApiBaseUrl();

    if (isSupabaseConfigured() && token) {
      try {
        const res = await fetch(`${baseUrl}/api/stock-availability/manufacturer/update`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            productId: input.productId,
            isAvailable: input.isAvailable,
            reason: input.reason,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          return {
            ok: true,
            message: data.message,
            notifiedCount: Number(data.notifiedCount || 0),
            persistedToSupabase: true,
          };
        }
        if (res.status === 401 || res.status === 403 || res.status === 409) {
          return {
            ok: false,
            message: data.error || 'Action denied by server.',
            error: data.error || 'Action denied by server.',
            notifiedCount: 0,
            persistedToSupabase: false,
          };
        }
      } catch {
        // Fallback to authenticated Supabase client update if Express endpoint is unavailable
      }

      if (supabase) {
        const { error } = await supabase
          .from('customer_products')
          .update({ is_available: input.isAvailable })
          .eq('id', input.productId);
        if (error) {
          return {
            ok: false,
            message: error.message || 'Failed to update product availability in Supabase.',
            error: error.message,
            notifiedCount: 0,
            persistedToSupabase: false,
          };
        }

        let notifiedCount = 0;
        if (input.isAvailable) {
          const { data: subs } = await supabase
            .from('new_customer_stock_notifications')
            .select('id, user_id, product_id, status')
            .eq('product_id', input.productId)
            .eq('status', 'SUBSCRIBED');
          if (subs && subs.length > 0) {
            const plan = planBackInStockNotifications(
              subs.map((s: any) => ({
                id: String(s.id),
                userId: String(s.user_id),
                productId: String(s.product_id),
                status: s.status === 'NOTIFIED' ? 'NOTIFIED' : 'SUBSCRIBED',
              })),
              input.productId,
              input.productName
            );
            for (const notif of plan.notifications) {
              await supabase.from('notifications').insert({
                id: `stock-notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                user_id: notif.userId,
                role: 'customer',
                icon: 'basket-outline',
                title: notif.title,
                body: notif.body,
                time_label: 'Just now',
                target_route: `/customer/product/${input.productId}`,
                unread: true,
              });
              notifiedCount += 1;
            }
            if (plan.subscriptionIdsToMarkNotified.length > 0) {
              await supabase
                .from('new_customer_stock_notifications')
                .update({ status: 'NOTIFIED' })
                .in('id', plan.subscriptionIdsToMarkNotified);
            }
          }
        }

        return {
          ok: true,
          message: input.isAvailable
            ? `${input.productName} has been marked Available.${notifiedCount > 0 ? ` ${notifiedCount} customer(s) notified.` : ''}`
            : `${input.productName} has been marked Out of Stock. Customers will no longer be able to purchase it.`,
          notifiedCount,
          persistedToSupabase: true,
        };
      }
    }

    // Local demo session fallback (when Supabase auth session is not active)
    return {
      ok: true,
      message: input.isAvailable
        ? `${input.productName} has been marked Available.`
        : `${input.productName} has been marked Out of Stock. Customers will no longer be able to purchase it.`,
      notifiedCount: 0,
      persistedToSupabase: false,
    };
  },

  async fetchCustomerSubscriptions(): Promise<{ ok: boolean; subscriptions: CustomerStockSubscription[] }> {
    const token = await getAccessToken();
    const baseUrl = getApiBaseUrl();

    if (isSupabaseConfigured() && token) {
      try {
        const res = await fetch(`${baseUrl}/api/stock-availability/customer/subscriptions`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok && Array.isArray(data.subscriptions)) {
          return { ok: true, subscriptions: data.subscriptions };
        }
      } catch {
        // Fallback below
      }
    }

    return { ok: false, subscriptions: [] };
  },

  async subscribeNotifyMe(
    product: Pick<CustomerProduct, 'id' | 'name'>
  ): Promise<{
    ok: boolean;
    requiresAuth?: boolean;
    alreadySubscribed?: boolean;
    message: string;
    subscriptionId?: string;
  }> {
    const token = await getAccessToken();
    const baseUrl = getApiBaseUrl();

    if (isSupabaseConfigured() && !token) {
      return {
        ok: false,
        requiresAuth: true,
        message: 'Please sign in to your customer account to receive restock notifications.',
      };
    }

    if (isSupabaseConfigured() && token) {
      try {
        const res = await fetch(`${baseUrl}/api/stock-availability/customer/notify-me`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ productId: product.id }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          return {
            ok: true,
            alreadySubscribed: Boolean(data.alreadySubscribed),
            message:
              data.message || `We'll notify you when ${product.name} is available again.`,
            subscriptionId: data.subscription?.id,
          };
        }
        return {
          ok: false,
          message: data.error || 'Unable to save notification subscription.',
        };
      } catch {
        // Fallback to direct authenticated Supabase upsert
      }

      if (supabase) {
        const { data: userRes } = await supabase.auth.getUser();
        const userId = userRes.user?.id;
        if (!userId) {
          return {
            ok: false,
            requiresAuth: true,
            message: 'Please sign in to your customer account to receive restock notifications.',
          };
        }
        const subId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const { error } = await supabase.from('new_customer_stock_notifications').upsert(
          {
            id: subId,
            user_id: userId,
            product_id: product.id,
            status: 'SUBSCRIBED',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,product_id' }
        );
        if (error) {
          return { ok: false, message: error.message || 'Could not subscribe for restock alerts.' };
        }
        return {
          ok: true,
          message: `We'll notify you when ${product.name} is available again.`,
          subscriptionId: subId,
        };
      }
    }

    // Local/demo mode
    return {
      ok: true,
      message: `We'll notify you when ${product.name} is available again.`,
      subscriptionId: `local-sub-${product.id}`,
    };
  },

  async unsubscribeNotifyMe(productId: string): Promise<{ ok: boolean }> {
    const token = await getAccessToken();
    const baseUrl = getApiBaseUrl();

    if (isSupabaseConfigured() && token) {
      try {
        const res = await fetch(
          `${baseUrl}/api/stock-availability/customer/notify-me/${encodeURIComponent(productId)}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );
        if (res.ok) return { ok: true };
      } catch {
        // ignore
      }
    }
    return { ok: true };
  },

  async validateCartLive(
    cart: CartItem[],
    fallbackProducts: CustomerProduct[],
    resolveComboProductIds?: (productId: string) => string[] | null
  ) {
    const baseUrl = getApiBaseUrl();
    if (isSupabaseConfigured() && cart.length > 0) {
      try {
        const res = await fetch(`${baseUrl}/api/stock-availability/customer/validate-cart`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: cart.map((c) => ({
              productId: c.productId,
              name: c.name,
              sizeLabel: c.sizeLabel,
              quantity: c.quantity,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok && Array.isArray(data.products)) {
          return {
            validation: validateCartAvailability(
              cart.map((c) => ({
                productId: c.productId,
                name: c.name,
                sizeLabel: c.sizeLabel,
                quantity: c.quantity,
              })),
              data.products.map((p: any) => ({
                id: p.id,
                name: p.name,
                isAvailable: p.isAvailable,
                manualOutOfStock: p.manualOutOfStock,
                activeBatchStockJars: p.hasTrackedFinishedLots ? p.saleableFinishedJars : undefined,
              })),
              resolveComboProductIds
            ),
            liveProducts: data.products as LiveStockProductSummary[],
          };
        }
      } catch {
        // Fall back to local store validation
      }
    }

    return {
      validation: validateCartAvailability(
        cart.map((c) => ({
          productId: c.productId,
          name: c.name,
          sizeLabel: c.sizeLabel,
          quantity: c.quantity,
        })),
        fallbackProducts.map((p) => ({
          id: p.id,
          name: p.name,
          isAvailable: p.isAvailable,
          manualOutOfStock: p.manualOutOfStock,
          sizeStockMap: p.sizeStockMap,
          activeBatchStockJars: p.activeBatchStockJars,
        })),
        resolveComboProductIds
      ),
      liveProducts: null,
    };
  },
};
