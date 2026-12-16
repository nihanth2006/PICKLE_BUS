import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { CartItem, CustomerProduct } from '@/types';
import {
  canManufacturerMarkAvailable,
  planBackInStockNotifications,
  validateCartAvailability,
} from './newOutOfStockRules';
import {
  getActiveSupabaseAccessToken,
  invokeSupabaseEdgeFunction,
  isEdgeFunctionUnavailable,
} from './newSupabaseEdgeClient';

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

export const newOutOfStockService = {
  async fetchLiveProducts(): Promise<{ ok: boolean; products: LiveStockProductSummary[]; error?: string }> {
    if (isSupabaseConfigured()) {
      const edgeRes = await invokeSupabaseEdgeFunction<{
        ok: boolean;
        products?: LiveStockProductSummary[];
      }>('new-stock-availability', { action: 'products' }, { requireAuth: false });
      if (edgeRes.ok && Array.isArray(edgeRes.data?.products)) {
        return { ok: true, products: edgeRes.data.products };
      }

      if (supabase && isEdgeFunctionUnavailable(edgeRes)) {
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

    const token = await getActiveSupabaseAccessToken();

    if (isSupabaseConfigured() && token) {
      const edgeRes = await invokeSupabaseEdgeFunction<{
        ok: boolean;
        message?: string;
        notifiedCount?: number;
        error?: string;
      }>('new-stock-availability', {
        action: 'manufacturer_update',
        productId: input.productId,
        isAvailable: input.isAvailable,
        reason: input.reason,
      });

      if (edgeRes.ok && edgeRes.data?.ok) {
        return {
          ok: true,
          message:
            edgeRes.data.message ||
            `${input.productName} availability updated.`,
          notifiedCount: Number(edgeRes.data.notifiedCount || 0),
          persistedToSupabase: true,
        };
      }

      if (edgeRes.status === 401 || edgeRes.status === 403 || edgeRes.status === 409) {
        return {
          ok: false,
          message: edgeRes.error || 'Action denied by server.',
          error: edgeRes.error || 'Action denied by server.',
          notifiedCount: 0,
          persistedToSupabase: false,
        };
      }

      if (supabase && isEdgeFunctionUnavailable(edgeRes)) {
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
    const token = await getActiveSupabaseAccessToken();

    if (isSupabaseConfigured() && token) {
      const edgeRes = await invokeSupabaseEdgeFunction<{
        ok: boolean;
        subscriptions?: CustomerStockSubscription[];
      }>('new-stock-availability', { action: 'customer_subscriptions' });
      if (edgeRes.ok && Array.isArray(edgeRes.data?.subscriptions)) {
        return { ok: true, subscriptions: edgeRes.data.subscriptions };
      }

      if (supabase && isEdgeFunctionUnavailable(edgeRes)) {
        const { data: userRes } = await supabase.auth.getUser();
        const userId = userRes.user?.id;
        if (!userId) return { ok: false, subscriptions: [] };

        const { data: subs, error } = await supabase
          .from('new_customer_stock_notifications')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(subs)) {
          const productIds = Array.from(
            new Set(subs.map((s: any) => String(s.product_id || '')).filter(Boolean))
          );
          const prodMap = new Map<string, any>();
          if (productIds.length > 0) {
            const { data: prodRows } = await supabase
              .from('customer_products')
              .select('id, name, price, weight_label, image, is_available, manual_out_of_stock')
              .in('id', productIds);
            for (const p of prodRows ?? []) {
              prodMap.set(String(p.id), p);
            }
          }

          return {
            ok: true,
            subscriptions: subs.map((row: any) => {
              const p = prodMap.get(String(row.product_id));
              return {
                id: String(row.id),
                userId: String(row.user_id),
                productId: String(row.product_id),
                status: row.status === 'NOTIFIED' ? 'NOTIFIED' : 'SUBSCRIBED',
                createdAt: row.created_at ? String(row.created_at) : undefined,
                updatedAt: row.updated_at ? String(row.updated_at) : undefined,
                productName: String(p?.name || row.product_id),
                productPrice: Number(p?.price || 0),
                productWeight: String(p?.weight_label || '250 g'),
                productImage: String(p?.image || ''),
                productIsAvailable: p ? p.is_available !== false && !p.manual_out_of_stock : false,
              };
            }),
          };
        }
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
    const token = await getActiveSupabaseAccessToken();

    if (isSupabaseConfigured() && !token) {
      return {
        ok: false,
        requiresAuth: true,
        message: 'Please sign in to your customer account to receive restock notifications.',
      };
    }

    if (isSupabaseConfigured() && token) {
      const edgeRes = await invokeSupabaseEdgeFunction<{
        ok: boolean;
        alreadySubscribed?: boolean;
        message?: string;
        subscription?: { id?: string };
      }>('new-stock-availability', {
        action: 'notify_me_subscribe',
        productId: product.id,
      });

      if (edgeRes.ok && edgeRes.data?.ok) {
        return {
          ok: true,
          alreadySubscribed: Boolean(edgeRes.data.alreadySubscribed),
          message:
            edgeRes.data.message || `We'll notify you when ${product.name} is available again.`,
          subscriptionId: edgeRes.data.subscription?.id,
        };
      }

      if (supabase && isEdgeFunctionUnavailable(edgeRes)) {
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

      return {
        ok: false,
        message: edgeRes.error || 'Unable to save notification subscription.',
      };
    }

    return {
      ok: true,
      message: `We'll notify you when ${product.name} is available again.`,
      subscriptionId: `local-sub-${product.id}`,
    };
  },

  async unsubscribeNotifyMe(productId: string): Promise<{ ok: boolean }> {
    const token = await getActiveSupabaseAccessToken();

    if (isSupabaseConfigured() && token) {
      const edgeRes = await invokeSupabaseEdgeFunction('new-stock-availability', {
        action: 'notify_me_unsubscribe',
        productId,
      });
      if (edgeRes.ok) return { ok: true };

      if (supabase && isEdgeFunctionUnavailable(edgeRes)) {
        const { data: userRes } = await supabase.auth.getUser();
        const userId = userRes.user?.id;
        if (userId) {
          const { error } = await supabase
            .from('new_customer_stock_notifications')
            .delete()
            .eq('user_id', userId)
            .eq('product_id', productId);
          return { ok: !error };
        }
      }
    }
    return { ok: true };
  },

  async validateCartLive(
    cart: CartItem[],
    fallbackProducts: CustomerProduct[],
    resolveComboProductIds?: (productId: string) => string[] | null
  ) {
    if (isSupabaseConfigured() && cart.length > 0) {
      const edgeRes = await invokeSupabaseEdgeFunction<{
        ok: boolean;
        products?: LiveStockProductSummary[];
      }>(
        'new-stock-availability',
        {
          action: 'validate_cart',
          items: cart.map((c) => ({
            productId: c.productId,
            name: c.name,
            sizeLabel: c.sizeLabel,
            quantity: c.quantity,
          })),
        },
        { requireAuth: false }
      );
      if (edgeRes.ok && Array.isArray(edgeRes.data?.products)) {
        const products = edgeRes.data.products;
        return {
          validation: validateCartAvailability(
            cart.map((c) => ({
              productId: c.productId,
              name: c.name,
              sizeLabel: c.sizeLabel,
              quantity: c.quantity,
            })),
            products.map((p: any) => ({
              id: p.id,
              name: p.name,
              isAvailable: p.isAvailable,
              manualOutOfStock: p.manualOutOfStock,
              activeBatchStockJars: p.hasTrackedFinishedLots ? p.saleableFinishedJars : undefined,
            })),
            resolveComboProductIds
          ),
          liveProducts: products,
        };
      }

      // Direct Supabase live catalog availability fallback when Edge Function is undeployed
      if (supabase && isEdgeFunctionUnavailable(edgeRes)) {
        const idsToFetch = new Set<string>();
        for (const item of cart) {
          idsToFetch.add(item.productId);
          const comboIds = resolveComboProductIds ? resolveComboProductIds(item.productId) : null;
          if (comboIds) comboIds.forEach((id) => idsToFetch.add(id));
        }
        const { data: liveRows, error } = await supabase
          .from('customer_products')
          .select('id, name, subtitle, category, price, weight_label, image, is_available, manual_out_of_stock')
          .in('id', Array.from(idsToFetch));
        if (!error && Array.isArray(liveRows) && liveRows.length > 0) {
          const liveProducts: LiveStockProductSummary[] = liveRows.map((row: any) => ({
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
          }));
          return {
            validation: validateCartAvailability(
              cart.map((c) => ({
                productId: c.productId,
                name: c.name,
                sizeLabel: c.sizeLabel,
                quantity: c.quantity,
              })),
              liveProducts.map((p) => ({
                id: p.id,
                name: p.name,
                isAvailable: p.isAvailable,
                manualOutOfStock: p.manualOutOfStock,
              })),
              resolveComboProductIds
            ),
            liveProducts,
          };
        }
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
