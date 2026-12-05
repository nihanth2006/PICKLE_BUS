import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

const METHODS = [
  { key: 'UPI · ananya@upi', title: 'UPI', sub: 'ananya@upi · Instant verification (simulated)', icon: 'phone-portrait-outline' as const },
  { key: 'Card · •••• 4821', title: 'Credit / Debit Card', sub: 'HDFC Visa •••• 4821 (simulated)', icon: 'card-outline' as const },
  { key: 'Cash on Delivery', title: 'Cash on Delivery', sub: 'Pay on doorstep delivery', icon: 'cash-outline' as const },
];

export default function CustomerPaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const cart = useAppStore((s) => s.cart);
  const promoCode = useAppStore((s) => s.promoCode);
  const placeCustomerOrder = useAppStore((s) => s.placeCustomerOrder);

  const [method, setMethod] = useState(METHODS[0].key);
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
      <View style={styles.root}>
        <TopBar title="Simulated payment" showBack />
        <EmptyState
          icon="cart-outline"
          title="No items to pay for"
          description="Your cart is currently empty. Add pickle jars before completing payment."
          actionLabel="Explore pickles"
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </View>
    );
  }

  const handlePay = () => {
    if (processing) return;
    setProcessing(true);
    timerRef.current = setTimeout(() => {
      const order = placeCustomerOrder(method);
      setProcessing(false);
      router.replace({
        pathname: '/customer/order-confirmation',
        params: { orderId: order.id, total: String(order.total) },
      });
    }, 650);
  };

  return (
    <View style={styles.root}>
      <TopBar title="Simulated payment" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.protoBanner}>
          <Ionicons name="information-circle-outline" size={20} color={Colors.turmericText} />
          <View style={styles.protoCopy}>
            <Text style={styles.protoTitle}>SIMULATED PROTOTYPE PAYMENT</Text>
            <Text style={styles.protoSub}>
              No real payment gateway is connected. Confirmation happens only after you tap Confirm & pay.
            </Text>
          </View>
        </View>

        <View style={styles.amountBox}>
          <Text style={styles.amountLabel}>AMOUNT PAYABLE</Text>
          <Text style={styles.amountValue}>{formatINR(total)}</Text>
        </View>

        <Text style={styles.sectionTitle}>Select payment method</Text>

        <View style={styles.list}>
          {METHODS.map((m) => {
            const active = m.key === method;
            return (
              <Pressable
                key={m.key}
                onPress={() => setMethod(m.key)}
                style={[styles.methodCard, active && styles.methodActive]}
              >
                <View style={styles.iconBox}>
                  <Ionicons name={m.icon} size={20} color={Colors.primaryGreen} />
                </View>
                <View style={styles.methodCopy}>
                  <Text style={styles.methodTitle}>{m.title}</Text>
                  <Text style={styles.methodSub}>{m.sub}</Text>
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={active ? Colors.primaryGreen : Colors.line}
                />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button
          title={`Confirm & pay · ${formatINR(total)}`}
          loading={processing}
          fullWidth
          onPress={handlePay}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 100 },
  protoBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.turmericSoft,
    marginBottom: 16,
  },
  protoCopy: { flex: 1, gap: 3 },
  protoTitle: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.6, color: Colors.turmericText },
  protoSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.turmericText, lineHeight: 16 },
  amountBox: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    marginBottom: 20,
  },
  amountLabel: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: Colors.goldLight },
  amountValue: { fontFamily: Fonts.serif, fontSize: 34, color: Colors.white, marginTop: 4 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink, marginBottom: 10 },
  list: { gap: 10 },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
  },
  methodActive: {
    borderWidth: 2,
    borderColor: Colors.primaryGreen,
    backgroundColor: Colors.paleGreen,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodCopy: { flex: 1, gap: 2 },
  methodTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  methodSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
});
