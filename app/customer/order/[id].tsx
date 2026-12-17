import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { NewOrderInvoiceModal } from '@/components/orders/newOrderInvoiceModal';
import { useAppStore } from '@/store/useAppStore';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import { formatINR } from '@/utils/format';
import { getProductImageSource } from '@/data/mock/images';
import { translateProductName, translateWeight, useTranslation } from '@/lib/i18n';
import {
  BATCH_NOT_ASSIGNED_LABEL,
  getItemBatchDisplayLabel,
  getOrderStatusLabel,
  type AuthoritativeInvoiceSnapshot,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';
import {
  cancelCustomerOrderApi,
  fetchCustomerOrderById,
} from '@/services/newCustomerOrderService';
import { invokeRazorpayEdgeFunction } from '@/services/newPaymentApiClient';

export default function CustomerOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const showToast = useAppStore((s) => s.showToast);

  const [order, setOrder] = useState<ManagedCustomerOrder | null>(null);
  const [invoice, setInvoice] = useState<AuthoritativeInvoiceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [checkingPaymentStatus, setCheckingPaymentStatus] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const loadOrder = useCallback(async () => {
    const orderId = String(id ?? '').trim();
    if (!orderId) {
      setError('Order reference missing.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCustomerOrderById(orderId);
      setOrder(res.order);
      setInvoice(res.invoice);
    } catch (err: any) {
      setError(err?.message || 'We could not load this order from your account.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadOrder();
      }
    });
    return () => {
      sub.remove();
    };
  }, [loadOrder]);

  useEffect(() => {
    const orderId = String(id ?? '').trim();
    if (!supabase || !orderId) return;
    const channel = supabase
      .channel(createUniqueRealtimeTopic(`customer-order-detail-${orderId}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'customer_orders', filter: `id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items', filter: `order_id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'new_order_status_history', filter: `order_id=eq.${orderId}` },
        () => {
          loadOrder();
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
  }, [id, loadOrder]);

  const handleConfirmCancel = async () => {
    if (!order || cancelling) return;
    setConfirmCancel(false);
    setCancelling(true);
    try {
      const updated = await cancelCustomerOrderApi(order.id);
      setOrder(updated);
      showToast(`Order #${updated.orderNumber} cancelled and reserved stock released.`);
    } catch (err: any) {
      showToast(err?.message || 'Unable to cancel this order.');
    } finally {
      setCancelling(false);
    }
  };

  const handleCheckRazorpayStatus = async () => {
    if (!order || checkingPaymentStatus) return;
    setCheckingPaymentStatus(true);
    try {
      const res = await invokeRazorpayEdgeFunction<{
        ok: boolean;
        paymentStatus?: string;
        message?: string;
        error?: string;
      }>('check-payment-status', {
        scope: 'customer',
        orderId: order.id,
      });
      await loadOrder();
      if (res.ok && res.data?.paymentStatus === 'PAID') {
        showToast(`Payment confirmed via Razorpay for Order #${order.orderNumber}!`);
      } else {
        showToast(
          res.data?.message ||
            res.error ||
            `Current Razorpay status: ${res.data?.paymentStatus || order.paymentStatus}`
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'Unable to check payment status with Razorpay.');
    } finally {
      setCheckingPaymentStatus(false);
    }
  };

  if (loading) {
    return (
      <NewCustomerThemeCanvas variant="orders" style={styles.root}>
        <TopBar title={t('customer.orders.orderDetailTitle', 'Order details')} showBack />
        <View style={styles.centerBox}>
          <ActivityIndicator color={Burgundy.goldLight} size="large" />
          <Text style={styles.centerText}>Loading order & live tracking...</Text>
        </View>
      </NewCustomerThemeCanvas>
    );
  }

  if (error || !order) {
    return (
      <NewCustomerThemeCanvas variant="orders" style={styles.root}>
        <TopBar title={t('customer.orders.orderDetailTitle', 'Order details')} showBack />
        <EmptyState
          icon="receipt-outline"
          title={t('customer.orders.orderNotFound', 'Order not found')}
          description={error || t('customer.orders.orderNotFoundDesc', 'We could not locate that order reference in your account.')}
          actionLabel={t('customer.orders.backToOrders', 'Back to my orders')}
          onAction={() => router.replace('/customer/orders')}
        />
      </NewCustomerThemeCanvas>
    );
  }

  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = ['CANCELLED', 'REJECTED', 'RETURNED'].includes(order.status);
  const canCancel = order.status === 'NEW_ORDER' || order.status === 'CONFIRMED';
  const badgeTone = isDelivered ? 'green' : isCancelled ? 'red' : 'amber';
  const canCheckRazorpayStatus =
    order.paymentMethod.toLowerCase().includes('razorpay') &&
    ['PENDING', 'AUTHORIZED', 'FAILED'].includes(order.paymentStatus.toUpperCase());

  return (
    <NewCustomerThemeCanvas variant="orders" style={styles.root}>
      <TopBar
        title={t('customer.orders.orderDetailTitle', 'Order details')}
        showBack
        rightAction={
          <Pressable
            onPress={loadOrder}
            accessibilityRole="button"
            accessibilityLabel="Refresh order details"
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh" size={18} color={BrandPalette.white} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderId}>
              {t('customer.orders.orderPrefix', 'ORDER #{{id}}', { id: order.orderNumber })}
            </Text>
            <Text style={styles.date}>
              Placed {order.dateLabel} · Fulfilled by {order.manufacturerName}
            </Text>
          </View>
          <StatusBadge label={getOrderStatusLabel(order.status)} tone={badgeTone} />
        </View>

        {/* Authoritative Shared Invoice Action */}
        <Pressable
          onPress={() => setInvoiceOpen(true)}
          accessibilityRole="button"
          testID="customer-open-invoice-btn"
          style={styles.invoiceBannerBtn}
        >
          <Ionicons name="document-text-outline" size={18} color={BrandPalette.white} />
          <Text style={styles.invoiceBannerText}>
            View & Download Order Invoice ({order.invoiceNumber})
          </Text>
        </Pressable>

        {/* Live 7-Stage Delivery Tracking Timeline */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>Live Delivery Tracking</Text>
          {Boolean(order.courierPartner || order.trackingId) && (
            <View style={styles.courierBox}>
              {Boolean(order.courierPartner) && (
                <Text style={styles.courierText}>Courier Partner: {order.courierPartner}</Text>
              )}
              {Boolean(order.trackingId) && (
                <Text style={styles.courierText}>Tracking ID: {order.trackingId}</Text>
              )}
            </View>
          )}
          <View style={styles.timelineWrap}>
            {order.timeline.map((step, idx) => (
              <View key={`${step.key || step.label || 'step'}-${idx}`} style={styles.tlRow}>
                <View style={styles.tlLeft}>
                  <View
                    style={[
                      styles.tlDot,
                      step.completed && styles.tlDotDone,
                      step.current && styles.tlDotCurrent,
                    ]}
                  />
                  {idx < order.timeline.length - 1 && (
                    <View style={[styles.tlLine, step.completed && styles.tlLineDone]} />
                  )}
                </View>
                <View style={styles.tlBody}>
                  <Text style={[styles.tlLabel, step.completed && { color: Burgundy.cream }]}>
                    {step.label}
                  </Text>
                  <Text style={styles.tlTime}>{step.timestamp}</Text>
                  {Boolean(step.note) && <Text style={styles.tlNote}>{step.note}</Text>}
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Items */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>
            {t('customer.orders.itemsHeading', 'Items ({{count}})', { count: order.items.length })} ·{' '}
            {order.totalWeightLabel}
          </Text>
          {order.items.map((item, idx) => {
            const batchLabel = getItemBatchDisplayLabel(item, order.batchAllocations);
            const hasRealBatch = batchLabel !== BATCH_NOT_ASSIGNED_LABEL;
            return (
              <View key={`${item.productId}-${item.sizeLabel}-${idx}`} style={styles.itemRow}>
                <Image
                  source={getProductImageSource(item.image)}
                  style={styles.thumb}
                  contentFit="cover"
                />
                <View style={styles.itemCopy}>
                  <Text style={styles.itemName}>{translateProductName(item.name, language)}</Text>
                  <Text style={styles.itemMeta}>
                    {translateWeight(item.sizeLabel, language)} ·{' '}
                    {t('customer.orders.qtyShort', 'Qty {{count}}', { count: item.quantity })} ×{' '}
                    {formatINR(item.unitPrice)}
                  </Text>
                  <View style={styles.itemBatchRow}>
                    <View
                      style={[
                        styles.itemBatchPill,
                        hasRealBatch ? styles.itemBatchPillAssigned : styles.itemBatchPillPending,
                      ]}
                    >
                      <Text
                        style={[
                          styles.itemBatchText,
                          hasRealBatch ? styles.itemBatchTextAssigned : styles.itemBatchTextPending,
                        ]}
                      >
                        {hasRealBatch ? `Batch: ${batchLabel}` : batchLabel}
                      </Text>
                    </View>
                  </View>
                </View>
                <Text style={styles.itemPrice}>{formatINR(item.lineTotal)}</Text>
              </View>
            );
          })}
        </View>

        {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.cardTitle}>Order Updates Log</Text>
            {order.statusHistory.map((entry, idx) => (
              <View key={entry.id || `cust-hist-${idx}`} style={styles.histRow}>
                <Text style={styles.histStatus}>
                  {entry.fromStatus ? `${entry.fromStatus} -> ` : ''}
                  {entry.toStatus}
                </Text>
                {Boolean(entry.notes) && <Text style={styles.histNotes}>{entry.notes}</Text>}
                <Text style={styles.histTs}>
                  {new Date(entry.createdAt).toLocaleString('en-IN')}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Payment & Delivery */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>
            {t('customer.orders.paymentAndDelivery', 'Payment & delivery')}
          </Text>
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.checkout.paymentMethod', 'Payment method')}</Text>
            <Text style={styles.val}>
              {order.paymentMethod} ({order.paymentStatus})
            </Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.checkout.deliverTo', 'Delivery address')}</Text>
            <Text style={styles.val}>{order.deliveryAddress}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.cart.subtotal', 'Subtotal')}</Text>
            <Text style={styles.val}>{formatINR(order.subtotal)}</Text>
          </View>
          {order.discount > 0 && (
            <View style={styles.line}>
              <Text style={styles.label}>{t('customer.orders.promoDiscount', 'Promo discount')}</Text>
              <Text style={[styles.val, styles.discountVal]}>−{formatINR(order.discount)}</Text>
            </View>
          )}
          {order.deliveryCharge > 0 && (
            <View style={styles.line}>
              <Text style={styles.label}>Delivery charges</Text>
              <Text style={styles.val}>{formatINR(order.deliveryCharge)}</Text>
            </View>
          )}
          {order.tax > 0 && (
            <View style={styles.line}>
              <Text style={styles.label}>{t('customer.orders.taxLabel', 'Tax')}</Text>
              <Text style={styles.val}>{formatINR(order.tax)}</Text>
            </View>
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Grand Total</Text>
            <Text style={styles.totalVal}>{formatINR(order.total)}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          {canCheckRazorpayStatus && (
            <Button
              title={
                checkingPaymentStatus
                  ? 'Checking Razorpay Status...'
                  : 'Check Payment Status'
              }
              variant="secondary"
              fullWidth
              loading={checkingPaymentStatus}
              onPress={handleCheckRazorpayStatus}
            />
          )}
          {isDelivered && (
            <Button
              title={t('customer.orders.shareTasteFeedback', 'Share Taste Feedback')}
              variant="turmeric"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: '/customer/taste-feedback',
                  params: { orderId: order.id },
                })
              }
            />
          )}
          {isDelivered && (
            <Button
              title={t('customer.orders.raiseTicket', 'Raise Ticket (Return & Refund)')}
              variant="secondary"
              fullWidth
              onPress={() =>
                router.push({
                  pathname: '/customer/returns',
                  params: { orderId: order.id, orderNumber: order.orderNumber },
                })
              }
            />
          )}
          {canCancel && (
            <Button
              title={cancelling ? 'Cancelling...' : t('customer.orders.cancelOrder', 'Cancel order')}
              variant="danger"
              fullWidth
              loading={cancelling}
              onPress={() => setConfirmCancel(true)}
            />
          )}
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmCancel}
        title={t('customer.orders.cancelConfirmTitle', 'Cancel this order?')}
        message={`Order #${order.orderNumber} will be cancelled, the manufacturer will be notified, and reserved stock will be released.`}
        confirmLabel={t('customer.orders.cancelOrder', 'Cancel order')}
        cancelLabel={t('customer.orders.keepOrder', 'Keep order')}
        danger
        onCancel={() => setConfirmCancel(false)}
        onConfirm={handleConfirmCancel}
      />

      <NewOrderInvoiceModal
        visible={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        invoice={invoice}
      />
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 14 },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  centerText: { fontFamily: Fonts.sans, fontSize: 13.5, color: Burgundy.creamSoft },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 14,
  },
  orderId: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  date: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 3 },
  invoiceBannerBtn: {
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.purple,
    borderWidth: 1,
    borderColor: BrandPalette.purpleDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  invoiceBannerText: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.white },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  courierBox: {
    backgroundColor: BrandPalette.blueSoft,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    gap: 3,
  },
  courierText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blueDark },
  timelineWrap: { marginTop: 4 },
  tlRow: { flexDirection: 'row', gap: 12 },
  tlLeft: { alignItems: 'center', width: 18 },
  tlDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E5E7EB',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    marginTop: 4,
  },
  tlDotDone: { backgroundColor: BrandPalette.emerald, borderColor: BrandPalette.emeraldDark },
  tlDotCurrent: { backgroundColor: BrandPalette.blue, borderColor: BrandPalette.blueDark, width: 14, height: 14, borderRadius: 7 },
  tlLine: { width: 2, flex: 1, minHeight: 22, backgroundColor: '#E5E7EB', marginVertical: 2 },
  tlLineDone: { backgroundColor: BrandPalette.emerald },
  tlBody: { flex: 1, paddingBottom: 12 },
  tlLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textMuted },
  tlTime: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textMuted, marginTop: 1 },
  tlNote: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: BrandPalette.blue, marginTop: 2 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 52, height: 52, borderRadius: 9, backgroundColor: Burgundy.wineDeep },
  itemCopy: { flex: 1, gap: 2 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  itemBatchRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 },
  itemBatchPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  itemBatchPillAssigned: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  itemBatchPillPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  itemBatchText: { fontFamily: Fonts.sansBold, fontSize: 10 },
  itemBatchTextAssigned: { color: BrandPalette.emeraldDark },
  itemBatchTextPending: { color: '#B45309' },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  histRow: {
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
  },
  histStatus: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  histNotes: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamSoft, marginTop: 2 },
  histTs: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted, marginTop: 2 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  label: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  val: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, flex: 1, textAlign: 'right' },
  discountVal: { color: Burgundy.mintText },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorder,
    paddingTop: 10,
    marginTop: 2,
  },
  totalLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  totalVal: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.goldLight },
  actions: { gap: 10 },
});
