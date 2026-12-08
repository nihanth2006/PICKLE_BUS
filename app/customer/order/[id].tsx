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

export default function CustomerOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orders = useAppStore((s) => s.customerOrders);
  const cancelCustomerOrder = useAppStore((s) => s.cancelCustomerOrder);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const order = id ? orders.find((o) => o.id === id) : orders[0];

  if (!order) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Order details" showBack />
        <EmptyState
          icon="receipt-outline"
          title="Order not found"
          description="We could not locate that order reference in your account."
          actionLabel="Back to my orders"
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
      <TopBar title="Order details" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.head}>
          <View>
            <Text style={styles.orderId}>ORDER #{order.id}</Text>
            <Text style={styles.date}>Placed on {order.date}</Text>
          </View>
          <StatusBadge label={order.status} tone={badgeTone} />
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>Items ({order.items.length})</Text>
          {order.items.map((item) => (
            <View key={`${item.productId}-${item.sizeLabel}`} style={styles.itemRow}>
              <Image source={getProductImageSource(item.image)} style={styles.thumb} contentFit="cover" />
              <View style={styles.itemCopy}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemMeta}>
                  {item.sizeLabel} · Qty {item.quantity}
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
          <Text style={styles.cardTitle}>Payment & delivery</Text>
          <View style={styles.line}>
            <Text style={styles.label}>Payment method</Text>
            <Text style={styles.val}>{order.paymentMethod}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Delivery address</Text>
            <Text style={styles.val}>{order.address}</Text>
          </View>
          <View style={styles.line}>
            <Text style={styles.label}>Subtotal</Text>
            <Text style={styles.val}>{formatINR(order.subtotal)}</Text>
          </View>
          {order.discount > 0 && (
            <View style={styles.line}>
              <Text style={styles.label}>Promo discount</Text>
              <Text style={[styles.val, styles.discountVal]}>
                −{formatINR(order.discount)}
              </Text>
            </View>
          )}
          <View style={styles.line}>
            <Text style={styles.label}>Tax</Text>
            <Text style={styles.val}>{formatINR(order.tax)}</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total paid</Text>
            <Text style={styles.totalVal}>{formatINR(order.total)}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Button
            title="Share Taste Feedback"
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
            title="Track order timeline"
            fullWidth
            onPress={() => router.push(`/customer/tracking/${order.id}`)}
          />
          <Button
            title="Returns or complaints"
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
              title="Cancel order"
              variant="danger"
              fullWidth
              onPress={() => setConfirmCancel(true)}
            />
          )}
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmCancel}
        title="Cancel this order?"
        message={`Order #${order.id} will be marked as Cancelled in your demo order history.`}
        confirmLabel="Cancel order"
        cancelLabel="Keep order"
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
