import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';

export default function OrderConfirmationScreen() {
  const { orderId, total } = useLocalSearchParams<{ orderId?: string; total?: string }>();
  const router = useRouter();
  const { t } = useTranslation();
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
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title={t('customer.checkout.orderConfirmedTitle', 'Order confirmed')}
        showBack
        onBack={() => router.replace('/customer/(tabs)')}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.checkCircle}>
          <Ionicons name="checkmark" size={34} color={Burgundy.cream} />
        </View>

        <Text style={styles.kicker}>
          {t('customer.checkout.confirmBanner', 'PAYMENT CONFIRMED · SIMULATED PROTOTYPE')}
        </Text>
        <Text style={styles.title}>
          {t('customer.checkout.orderPlacedHeadline', 'Your pickles are on their way.')}
        </Text>
        <Text style={styles.subtitle}>
          {t('customer.checkout.confirmSub', 'Order #{{id}} has been recorded. Fulfilment updates will appear in your order timeline.', { id: idLabel })}
        </Text>

        <View style={styles.summaryCard}>
          <View style={styles.row}>
            <Text style={styles.label}>{t('customer.checkout.orderRef', 'Order reference')}</Text>
            <Text style={styles.val}>#{idLabel}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{t('customer.checkout.totalPaid', 'Total paid')}</Text>
            <Text style={styles.val}>{formatINR(totalAmount)}</Text>
          </View>
          {matchedOrder?.paymentMethod && (
            <View style={styles.row}>
              <Text style={styles.label}>{t('customer.checkout.paymentMethod', 'Payment method')}</Text>
              <Text style={styles.val}>{matchedOrder.paymentMethod}</Text>
            </View>
          )}
          <View style={styles.row}>
            <Text style={styles.label}>{t('customer.checkout.deliverTo', 'Delivery address')}</Text>
            <Text style={styles.val} numberOfLines={2}>
              {deliveryAddr}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{t('customer.checkout.expectedDelivery', 'Expected delivery')}</Text>
            <Text style={styles.val}>{expectedDate}</Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Button
            title={t('customer.checkout.trackOrder', 'Track order')}
            fullWidth
            onPress={() => router.replace(`/customer/tracking/${idLabel}`)}
          />
          <Button
            title={t('customer.checkout.viewAllOrders', 'View my orders')}
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/customer/(tabs)/orders')}
          />
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 44,
    paddingBottom: 34,
    alignItems: 'center',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  checkCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#A8161A',
    borderWidth: 2,
    borderColor: 'rgba(242, 181, 58, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: '#F8D070',
    textAlign: 'center',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    color: '#FFF3DF',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: 'rgba(255, 243, 223, 0.78)',
    textAlign: 'center',
  },
  summaryCard: {
    width: '100%',
    backgroundColor: 'rgba(104, 22, 18, 0.54)',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 190, 0.24)',
    borderRadius: Radii.xl,
    padding: 16,
    marginVertical: 22,
    gap: 10,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  label: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 243, 223, 0.72)' },
  val: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#FFF3DF', textAlign: 'right', flex: 1 },
  actions: { width: '100%', gap: 10 },
});
