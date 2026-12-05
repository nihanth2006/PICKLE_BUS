import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function OrderConfirmationScreen() {
  const { orderId, total } = useLocalSearchParams<{ orderId?: string; total?: string }>();
  const router = useRouter();
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const customerOrders = useAppStore((s) => s.customerOrders);

  const matchedOrder = orderId
    ? customerOrders.find((o) => o.id === orderId)
    : customerOrders[0];

  const idLabel = matchedOrder?.id ?? orderId ?? 'PP-C-284910';
  const totalAmount = matchedOrder?.total ?? (total ? Number(total) : 486);
  const deliveryAddr = matchedOrder?.address ?? selectedAddress;
  const expectedDate = matchedOrder?.expectedDate ?? '21 June 2026';

  return (
    <View style={styles.root}>
      <TopBar title="Order confirmed" showBack onBack={() => router.replace('/customer/(tabs)')} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.checkCircle}>
          <Ionicons name="checkmark" size={34} color={Colors.white} />
        </View>

        <Text style={styles.kicker}>PAYMENT CONFIRMED · SIMULATED PROTOTYPE</Text>
        <Text style={styles.title}>Your pickles are on their way.</Text>
        <Text style={styles.subtitle}>
          Order #{idLabel} has been recorded. Fulfilment updates will appear in your order timeline.
        </Text>

        <View style={styles.summaryCard}>
          <View style={styles.row}>
            <Text style={styles.label}>Order reference</Text>
            <Text style={styles.val}>#{idLabel}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Total paid</Text>
            <Text style={styles.val}>{formatINR(totalAmount)}</Text>
          </View>
          {matchedOrder?.paymentMethod && (
            <View style={styles.row}>
              <Text style={styles.label}>Payment method</Text>
              <Text style={styles.val}>{matchedOrder.paymentMethod}</Text>
            </View>
          )}
          <View style={styles.row}>
            <Text style={styles.label}>Delivery address</Text>
            <Text style={styles.val} numberOfLines={2}>
              {deliveryAddr}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Expected delivery</Text>
            <Text style={styles.val}>{expectedDate}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Button
            title="Track order"
            fullWidth
            onPress={() => router.replace(`/customer/tracking/${idLabel}`)}
          />
          <Button
            title="View my orders"
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/customer/(tabs)/orders')}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 22, paddingTop: 44, paddingBottom: 34, alignItems: 'center' },
  checkCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: Colors.primaryGreen,
    textAlign: 'center',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    color: Colors.ink,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Colors.muted,
    textAlign: 'center',
  },
  summaryCard: {
    width: '100%',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 16,
    marginVertical: 22,
    gap: 10,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  label: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  val: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink, textAlign: 'right', flex: 1 },
  actions: { width: '100%', gap: 10 },
});
