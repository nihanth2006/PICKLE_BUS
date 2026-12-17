import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import { formatINR } from '@/utils/format';
import { getProductImageSource } from '@/data/mock/images';
import { translateProductName, useTranslation } from '@/lib/i18n';
import {
  BATCH_NOT_ASSIGNED_LABEL,
  getItemBatchDisplayLabel,
  getOrderStatusLabel,
  type CanonicalOrderStatus,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';
import { fetchCustomerMyOrders } from '@/services/newCustomerOrderService';
import {
  buildRaiseTicketRouteParams,
  evaluateOrderRaiseTicketState,
} from '@/services/newReturnTicketNavigation';
import { fetchCustomerReturnsApi } from '@/services/newReturnTicketService';

function isCancelledStatus(status: CanonicalOrderStatus): boolean {
  return ['CANCELLED', 'REJECTED', 'RETURNED', 'RETURN_REQUESTED'].includes(status);
}

export default function CustomerOrdersScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const customerUser = useAppStore((s) => s.customerUser);
  const storeReturns = useAppStore((s) => s.returns);
  const setReturns = useAppStore((s) => s.setReturns);
  const [orders, setOrders] = useState<ManagedCustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState('active');

  const loadOrders = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [liveOrders, liveReturns] = await Promise.all([
        fetchCustomerMyOrders(),
        fetchCustomerReturnsApi().catch(() => null),
      ]);
      setOrders(liveOrders);
      if (liveReturns) {
        setReturns(liveReturns);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load your live orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [setReturns]);

  useFocusEffect(
    useCallback(() => {
      loadOrders(false);
    }, [loadOrders])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadOrders(true);
      }
    });
    return () => {
      sub.remove();
    };
  }, [loadOrders]);

  // Realtime status & batch sync when Manufacturer updates any of this customer's orders
  useEffect(() => {
    if (!supabase || !customerUser?.id) return;
    const channel = supabase
      .channel(createUniqueRealtimeTopic(`customer-my-orders-${customerUser.id}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_orders',
          filter: `user_id=eq.${customerUser.id}`,
        },
        () => {
          loadOrders(true);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${customerUser.id}`,
        },
        () => {
          loadOrders(true);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'order_items',
        },
        () => {
          loadOrders(true);
        }
      )
      .subscribe();
    return () => {
      try {
        supabase?.removeChannel(channel)?.catch?.(() => {});
      } catch {
        // Ignore teardown race during unmount
      }
    };
  }, [customerUser?.id, loadOrders]);

  const filtered = orders.filter((o) => {
    if (tab === 'delivered') return o.status === 'DELIVERED';
    if (tab === 'cancelled') return isCancelledStatus(o.status);
    return o.status !== 'DELIVERED' && !isCancelledStatus(o.status);
  });

  const tabLabel =
    tab === 'active'
      ? t('customer.orders.active', 'Active')
      : tab === 'delivered'
      ? t('customer.orders.delivered', 'Delivered')
      : t('customer.orders.cancelled', 'Cancelled');

  return (
    <NewCustomerThemeCanvas variant="orders" style={styles.root}>
      <TopBar
        title={t('customer.orders.title', 'My orders')}
        showBack
        showCart
        rightAction={
          <Pressable
            onPress={() => loadOrders(true)}
            accessibilityRole="button"
            accessibilityLabel="Refresh my orders"
            testID="customer-orders-refresh-btn"
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh" size={18} color={Burgundy.cream} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOrders(true)}
            tintColor={Burgundy.goldLight}
          />
        }
      >
        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'active', label: t('customer.orders.active', 'Active') },
            { key: 'delivered', label: t('customer.orders.delivered', 'Delivered') },
            { key: 'cancelled', label: t('customer.orders.cancelled', 'Cancelled') },
          ]}
        />

        {loading ? (
          <View style={[styles.stateCard, styles.centerBox]}>
            <ActivityIndicator color={Burgundy.goldLight} size="large" />
            <Text style={styles.centerText}>Loading your live orders...</Text>
          </View>
        ) : error ? (
          <View style={styles.stateCard}>
            <EmptyState
              icon="alert-circle-outline"
              title="Could not load orders"
              description={error}
              actionLabel="Try Again"
              onAction={() => loadOrders(false)}
            />
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.stateCard}>
            <EmptyState
              icon="receipt-outline"
              title={t('customer.orders.emptyTabTitle', 'No {{tab}} orders', { tab: tabLabel })}
              description={t(
                'customer.orders.emptyDesc',
                'Your pickle orders and live manufacturer delivery updates will appear here.'
              )}
              actionLabel={t('customer.orders.explorePickles', 'Browse pickles')}
              onAction={() => router.push('/customer/(tabs)/explore')}
            />
          </View>
        ) : (
          filtered.map((order) => {
            const firstItem = order.items[0];
            const isDelivered = order.status === 'DELIVERED';
            const isCancelled = isCancelledStatus(order.status);
            const ticketEvaluation = evaluateOrderRaiseTicketState(order, storeReturns);
            const handleRaiseTicket = () => {
              router.push({
                pathname: '/customer/returns',
                params: buildRaiseTicketRouteParams(order),
              });
            };
            return (
              <Pressable
                key={order.id}
                onPress={() => router.push(`/customer/order/${order.id}`)}
                style={styles.card}
              >
                <FrostedBackdrop />
                <View style={styles.cardTop}>
                  <Text style={styles.orderId}>
                    {t('customer.orders.orderPrefix', 'ORDER #{{id}}', { id: order.orderNumber })}
                  </Text>
                  <StatusBadge
                    label={getOrderStatusLabel(order.status)}
                    tone={isDelivered ? 'green' : isCancelled ? 'red' : 'amber'}
                  />
                </View>

                <Text style={styles.headline}>
                  {isDelivered
                    ? `Delivered · ${order.deliveredAt ? order.deliveredAt.slice(0, 10) : order.dateLabel}`
                    : isCancelled
                    ? `${getOrderStatusLabel(order.status)} · ${order.dateLabel}`
                    : `Expected by ${order.expectedDate || order.dateLabel}`}
                </Text>

                <View style={styles.itemRow}>
                  {firstItem && (
                    <Image
                      source={getProductImageSource(firstItem.image)}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  )}
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {order.items
                        .map(
                          (it) =>
                            `${translateProductName(it.name, language)} (${it.sizeLabel} × ${it.quantity})`
                        )
                        .join(', ')}
                    </Text>
                    <Text style={styles.itemSub}>
                      {formatINR(order.total)} · {order.paymentMethod} ({order.paymentStatus})
                    </Text>
                    <Text style={styles.makerSub}>Fulfilled by {order.manufacturerName}</Text>
                    <View style={styles.batchSummaryRow}>
                      {order.items.slice(0, 2).map((it, bIdx) => {
                        const label = getItemBatchDisplayLabel(it, order.batchAllocations);
                        const assigned = label !== BATCH_NOT_ASSIGNED_LABEL;
                        return (
                          <View
                            key={`${order.id}-batch-${bIdx}`}
                            style={[
                              styles.batchPill,
                              assigned ? styles.batchPillAssigned : styles.batchPillPending,
                            ]}
                          >
                            <Text
                              style={[
                                styles.batchPillText,
                                assigned ? styles.batchPillTextAssigned : styles.batchPillTextPending,
                              ]}
                            >
                              {assigned ? `Batch: ${label}` : label}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                </View>

                {isDelivered ? (
                  <View style={{ gap: 8 }}>
                    <View style={styles.btnRow}>
                      <View style={styles.halfBtn}>
                        <Button
                          title="View Order"
                          fullWidth
                          compact
                          onPress={() => router.push(`/customer/order/${order.id}`)}
                        />
                      </View>
                      {ticketEvaluation.eligible && (
                        <View style={styles.halfBtn}>
                          <Button
                            title={
                              ticketEvaluation.existingTicket
                                ? 'View Return Ticket'
                                : t('customer.orders.raiseTicket', 'Raise Ticket')
                            }
                            variant="secondary"
                            fullWidth
                            compact
                            onPress={handleRaiseTicket}
                            testID={`customer-order-raise-ticket-${order.id}`}
                          />
                        </View>
                      )}
                    </View>
                    <Button
                      title={t('customer.orders.shareTasteFeedback', 'Share Taste Feedback')}
                      variant="turmeric"
                      compact
                      fullWidth
                      onPress={() =>
                        router.push({
                          pathname: '/customer/taste-feedback',
                          params: { orderId: order.id },
                        })
                      }
                    />
                  </View>
                ) : isCancelled ? (
                  <Button
                    title={t('customer.orders.viewDetails', 'View details & invoice')}
                    variant="secondary"
                    fullWidth
                    compact
                    onPress={() => router.push(`/customer/order/${order.id}`)}
                  />
                ) : (
                  <View style={styles.btnRow}>
                    <View style={styles.halfBtn}>
                      <Button
                        title={t('customer.orders.track', 'Track order')}
                        fullWidth
                        compact
                        onPress={() => router.push(`/customer/tracking/${order.id}`)}
                      />
                    </View>
                    <View style={styles.halfBtn}>
                      <Button
                        title="Details & Invoice"
                        variant="secondary"
                        fullWidth
                        compact
                        onPress={() => router.push(`/customer/order/${order.id}`)}
                      />
                    </View>
                  </View>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 28 },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Burgundy.glassCapsule,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateCard: {
    marginTop: 14,
    borderRadius: Radii.xl,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 10,
    ...WebGlassStyle.card(Radii.xl),
  },
  centerBox: { paddingVertical: 48, alignItems: 'center', gap: 10 },
  centerText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamSoft },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 14,
    marginBottom: 12,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderId: { fontFamily: Fonts.sansBold, fontSize: 10.5, color: Burgundy.goldLight, letterSpacing: 0.7 },
  headline: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 12 },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: Burgundy.wineDeep },
  itemCopy: { flex: 1, gap: 3 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamSoft },
  makerSub: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight },
  batchSummaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 3 },
  batchPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  batchPillAssigned: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  batchPillPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  batchPillText: { fontFamily: Fonts.sansBold, fontSize: 10 },
  batchPillTextAssigned: { color: BrandPalette.emeraldDark },
  batchPillTextPending: { color: '#B45309' },
  btnRow: { flexDirection: 'row', gap: 8 },
  halfBtn: { flex: 1 },
});
