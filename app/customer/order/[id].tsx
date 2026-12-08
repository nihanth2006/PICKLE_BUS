import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { getProductImageSource } from '@/data/mock/images';
import { translateProductName, translateWeight, useTranslation } from '@/lib/i18n';

export default function CustomerOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const orders = useAppStore((s) => s.customerOrders);
  const cancelCustomerOrder = useAppStore((s) => s.cancelCustomerOrder);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const order = id ? orders.find((o) => o.id === id) : orders[0];

  if (!order) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title={t('customer.orders.orderDetailTitle', 'Order details')} showBack />
        <EmptyState
          icon="receipt-outline"
          title={t('customer.orders.orderNotFound', 'Order not found')}
          description={t('customer.orders.orderNotFoundDesc', 'We could not locate that order reference in your account.')}
          actionLabel={t('customer.orders.backToOrders', 'Back to my orders')}
          onAction={() => router.replace('/customer/(tabs)/orders')}
        />
      </BurgundyCanvas>
    );
  }

  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = order.status === 'CANCELLED';
  const canCancel = !isDelivered && !isCancelled;

  const badgeTone = isDelivered ? 'green' : isCancelled ? 'red' : 'blue';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={t('customer.orders.orderDetailTitle', 'Order details')} showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.head}>
          <View>
            <Text style={styles.orderId}>
              {t('customer.orders.orderPrefix', 'ORDER #{{id}}', { id: order.id })}
            </Text>
            <Text style={styles.date}>
              {t('customer.orders.placedOn', 'Placed on {{date}}', { date: order.date })}
            </Text>
          </View>
          <StatusBadge label={order.status} tone={badgeTone} />
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>
            {t('customer.orders.itemsHeading', 'Items ({{count}})', { count: order.items.length })}
          </Text>
          {order.items.map((item) => (
            <View key={`${item.productId}-${item.sizeLabel}`} style={styles.itemRow}>
              <Image source={getProductImageSource(item.image)} style={styles.thumb} contentFit="cover" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemName}>{translateProductName(item.name, language)}</Text>
                <Text style={styles.itemMeta}>
                  {translateWeight(item.sizeLabel, language)} · {t('customer.orders.qtyShort', 'Qty {{count}}', { count: item.quantity })}
                </Text>
              </View>
              <Text style={styles.itemPrice}>
                {formatINR(item.unitPrice * item.quantity)}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>
            {t('customer.orders.paymentAndDelivery', 'Payment & delivery')}
          </Text>
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.checkout.paymentMethod', 'Payment method')}</Text>
            <Text style={styles.val}>{order.paymentMethod}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.checkout.deliverTo', 'Delivery address')}</Text>
            <Text style={styles.val}>{order.address}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.cart.subtotal', 'Subtotal')}</Text>
            <Text style={styles.val}>{formatINR(order.subtotal)}</Text>
          </View>
          {order.discount > 0 && (
            <View style={styles.line}>
              <Text style={styles.label}>{t('customer.orders.promoDiscount', 'Promo discount')}</Text>
              <Text style={[styles.val, styles.discountVal]}>
                −{formatINR(order.discount)}
              </Text>
            </View>
          )}
          <View style={styles.line}>
            <Text style={styles.label}>{t('customer.orders.taxLabel', 'Tax')}</Text>
            <Text style={styles.val}>{formatINR(order.tax)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('customer.orders.totalPaid', 'Total paid')}</Text>
            <Text style={styles.totalVal}>{formatINR(order.total)}</Text>
          </View>
        </View>

        <View style={styles.actions}>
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
          <Button
            title={t('customer.orders.trackTimeline', 'Track order timeline')}
            fullWidth
            onPress={() => router.push(`/customer/tracking/${order.id}`)}
          />
          <Button
            title={t('customer.orders.returnsOrComplaints', 'Returns or complaints')}
            variant="secondary"
            fullWidth
            onPress={() =>
              router.push({
                pathname: '/customer/returns',
                params: { orderId: order.id },
              })
            }
          />
          {canCancel && (
            <Button
              title={t('customer.orders.cancelOrder', 'Cancel order')}
              variant="danger"
              fullWidth
              onPress={() => setConfirmCancel(true)}
            />
          )}
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmCancel}
        title={t('customer.orders.cancelConfirmTitle', 'Cancel this order?')}
        message={t('customer.orders.cancelConfirmMessage', 'Order #{{id}} will be marked as Cancelled in your demo order history.', { id: order.id })}
        confirmLabel={t('customer.orders.cancelOrder', 'Cancel order')}
        cancelLabel={t('customer.orders.keepOrder', 'Keep order')}
        danger
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          cancelCustomerOrder(order.id);
        }}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 14 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  date: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 3 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 52, height: 52, borderRadius: 9, backgroundColor: Burgundy.wineDeep },
  itemCopy: { flex: 1, gap: 2 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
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
