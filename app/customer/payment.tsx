import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';

export default function CustomerPaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const cart = useAppStore((s) => s.cart);
  const promoCode = useAppStore((s) => s.promoCode);
  const placeCustomerOrder = useAppStore((s) => s.placeCustomerOrder);

  const methods = [
    {
      key: 'UPI · ananya@upi',
      title: t('customer.checkout.upi', 'UPI (GPay, PhonePe, Paytm)'),
      sub: t('customer.checkout.upiSub', 'ananya@upi · Instant verification (simulated)'),
      icon: 'phone-portrait-outline' as const,
    },
    {
      key: 'Card · •••• 4821',
      title: t('customer.checkout.card', 'Debit / Credit Card'),
      sub: t('customer.checkout.cardSub', 'HDFC Visa •••• 4821 (simulated)'),
      icon: 'card-outline' as const,
    },
    {
      key: 'Cash on Delivery',
      title: t('customer.checkout.cod', 'Cash on Delivery'),
      sub: t('customer.checkout.codSub', 'Pay on doorstep delivery'),
      icon: 'cash-outline' as const,
    },
  ];

  const [method, setMethod] = useState(methods[0].key);
  const [processing, setProcessing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
  const tax = Math.round((subtotal - discount) * 0.085);
  const total = subtotal - discount + tax;

  if (cart.length === 0 && !processing) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title={t('customer.checkout.simulatedPaymentTitle', 'Simulated payment')} showBack />
        <EmptyState
          icon="cart-outline"
          title={t('customer.checkout.noPayItemsTitle', 'No items to pay for')}
          description={t('customer.checkout.noPayItemsDesc', 'Your cart is currently empty. Add pickle jars before completing payment.')}
          actionLabel={t('customer.cart.browsePickles', 'Explore pickles')}
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </BurgundyCanvas>
    );
  }

  const handlePay = () => {
    if (processing) return;
    setProcessing(true);
    timerRef.current = setTimeout(() => {
      const order = placeCustomerOrder(method);
      setProcessing(false);
      if (!order) return;
      router.replace({
        pathname: '/customer/order-confirmation',
        params: { orderId: order.id, total: String(order.total) },
      });
    }, 650);
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={t('customer.checkout.simulatedPaymentTitle', 'Simulated payment')} showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.protoBanner, WebGlassStyle.card(18)]}>
          <FrostedBackdrop intensity={20} variant="default" highlightOpacity={0.18} />
          <Ionicons name="information-circle-outline" size={20} color={Burgundy.goldLight} />
          <View style={styles.protoCopy}>
            <Text style={styles.protoTitle}>{t('customer.checkout.protoBannerTitle', 'SIMULATED PROTOTYPE PAYMENT')}</Text>
            <Text style={styles.protoSub}>
              {t('customer.checkout.protoBannerSub', 'No real payment gateway is connected. Confirmation happens only after you tap Confirm & pay.')}
            </Text>
          </View>
        </View>

        <View style={[styles.amountBox, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.amountLabel}>{t('customer.checkout.amountPayable', 'AMOUNT PAYABLE')}</Text>
          <Text style={styles.amountValue}>{formatINR(total)}</Text>
        </View>

        <Text style={styles.sectionTitle}>{t('customer.checkout.selectMethod', 'Select payment method')}</Text>

        <View style={styles.list}>
          {methods.map((m) => {
            const active = m.key === method;
            return (
              <Pressable
                key={m.key}
                onPress={() => setMethod(m.key)}
                style={[
                  styles.methodCard,
                  WebGlassStyle.card(20),
                  active && styles.methodActive,
                ]}
              >
                <FrostedBackdrop
                  intensity={active ? 28 : 22}
                  variant={active ? 'elevated' : 'default'}
                  highlightOpacity={active ? 0.24 : 0.18}
                />
                <View style={styles.iconBox}>
                  <Ionicons name={m.icon} size={20} color={Burgundy.goldLight} />
                </View>
                <View style={styles.methodCopy}>
                  <Text style={styles.methodTitle}>{m.title}</Text>
                  <Text style={styles.methodSub}>{m.sub}</Text>
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={active ? Burgundy.goldLight : Burgundy.creamMuted}
                />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }, WebGlassStyle.capsule(26)]}>
        <FrostedBackdrop intensity={36} variant="capsule" highlightOpacity={0.2} />
        <View style={styles.footerInner}>
          <Button
            title={t('customer.checkout.payNow', 'Confirm & pay · {{amount}}', { amount: formatINR(total) })}
            loading={processing}
            fullWidth
            onPress={handlePay}
          />
        </View>
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 108,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  protoBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 13,
    borderRadius: Radii.lg,
    backgroundColor: Burgundy.amberBg,
    borderWidth: 1,
    borderColor: Burgundy.amberBorder,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  protoCopy: { flex: 1, gap: 3 },
  protoTitle: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.6, color: '#F8D070' },
  protoSub: { fontFamily: Fonts.sans, fontSize: 11, color: '#FFF3DF', lineHeight: 16 },
  amountBox: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
  },
  amountLabel: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: '#F8D070' },
  amountValue: { fontFamily: Fonts.serif, fontSize: 34, color: '#FFF3DF', marginTop: 4 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: '#FFF3DF', marginBottom: 10 },
  list: { gap: 10 },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  methodActive: {
    borderWidth: 1.5,
    borderColor: '#F8D070',
    backgroundColor: 'rgba(182, 28, 30, 0.44)',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(242, 181, 58, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodCopy: { flex: 1, gap: 2 },
  methodTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: '#FFF3DF' },
  methodSub: { fontFamily: Fonts.sans, fontSize: 11, color: 'rgba(255, 243, 223, 0.76)' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Burgundy.glassCapsule,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorderBright,
    paddingHorizontal: 18,
    paddingTop: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
  },
});
