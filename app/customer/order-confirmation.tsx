import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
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
    <NewCustomerThemeCanvas variant="shopping" style={styles.root}>
      <TopBar
        title={t('customer.checkout.orderConfirmedTitle', 'Order confirmed')}
        showBack
        onBack={() => router.replace('/customer/(tabs)')}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
          <View style={styles.checkCircle}>
            <Ionicons name="checkmark" size={34} color={BrandPalette.white} />
          </View>

          <Text style={styles.kicker}>
            {t('customer.checkout.confirmBanner', 'ORDER CONFIRMED · MA INTI PACHALLU')}
          </Text>
          <Text style={styles.title}>
            {t('customer.checkout.orderPlacedHeadline', 'Your pickles are on their way.')}
          </Text>
          <Text style={styles.subtitle}>
            {t('customer.checkout.confirmSub', 'Order #{{id}} has been saved and routed to the manufacturer. Track live updates and download your invoice anytime.', { id: idLabel })}
          </Text>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.row}>
            <Text style={styles.label}>{t('customer.checkout.orderRef', 'Order reference')}</Text>
            <Text style={styles.val}>#{idLabel}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{t('customer.checkout.totalPaid', 'Order total')}</Text>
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
            title={t('customer.checkout.trackOrder', 'View order & invoice')}
            fullWidth
            onPress={() => router.replace(`/customer/order/${idLabel}`)}
          />
          <Button
            title={t('customer.checkout.viewAllOrders', 'View my orders')}
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/customer/orders')}
          />
        </View>
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heroCard: {
    width: '100%',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 28,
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
    backgroundColor: BrandPalette.emerald,
    borderWidth: 2,
    borderColor: BrandPalette.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: BrandPalette.emeraldDark,
    textAlign: 'center',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    color: BrandPalette.textDark,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: BrandPalette.textSecondary,
    textAlign: 'center',
  },
  summaryCard: {
    width: '100%',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 16,
    marginVertical: 18,
    gap: 10,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 14 },
  label: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  val: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, textAlign: 'right', flex: 1 },
  actions: { width: '100%', gap: 10 },
});
