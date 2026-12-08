import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { translateProductName, translateWeight, useTranslation } from '@/lib/i18n';

export default function CustomerCheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const cart = useAppStore((s) => s.cart);
  const promoCode = useAppStore((s) => s.promoCode);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const addresses = useAppStore((s) => s.addresses);
  const customerUser = useAppStore((s) => s.customerUser);
  const setDefaultAddress = useAppStore((s) => s.setDefaultAddress);
  const showToast = useAppStore((s) => s.showToast);

  const [editingAddr, setEditingAddr] = useState(false);
  const [addrInput, setAddrInput] = useState(selectedAddress);
  const [slotId, setSlotId] = useState<'morning' | 'evening'>('morning');

  useEffect(() => {
    setAddrInput(selectedAddress);
  }, [selectedAddress]);

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
  const tax = Math.round((subtotal - discount) * 0.085);
  const total = subtotal - discount + tax;

  const slots = [
    { id: 'morning' as const, label: t('customer.checkout.slotMorning', 'Morning · 9 AM – 1 PM') },
    { id: 'evening' as const, label: t('customer.checkout.slotEvening', 'Evening · 4 PM – 8 PM') },
  ];

  if (cart.length === 0) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title={t('customer.checkout.title', 'Checkout')} showBack />
        <EmptyState
          icon="cart-outline"
          title={t('customer.checkout.emptyTitle', 'Your cart is empty')}
          description={t('customer.checkout.emptyDesc', 'Add pickle jars to your cart before proceeding to checkout.')}
          actionLabel={t('customer.cart.browsePickles', 'Explore pickles')}
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </BurgundyCanvas>
    );
  }

  return (
    <BurgundyCanvas style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.root}
      >
        <TopBar title={t('customer.checkout.title', 'Checkout')} showBack />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={[styles.card, WebGlassStyle.card(22)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />
            <View style={styles.cardTop}>
              <Text style={styles.cardTitle}>{t('customer.checkout.deliverTo', 'Deliver to')}</Text>
              <Pressable
                onPress={() => {
                  setAddrInput(selectedAddress);
                  setEditingAddr(!editingAddr);
                }}
              >
                <Text style={styles.editLink}>
                  {editingAddr ? t('common.actions.cancel', 'Cancel') : t('customer.checkout.change', 'Change')}
                </Text>
              </Pressable>
            </View>
            <Text style={styles.buyerName}>
              {customerUser
                ? `${customerUser.fullName} · ${customerUser.mobile || customerUser.email}`
                : 'Ananya Reddy · +91 98765 43210'}
            </Text>
            {editingAddr ? (
              <View style={styles.editBox}>
                <Text style={styles.selectAddrTitle}>{t('customer.checkout.selectAddrTitle', 'Select delivery address:')}</Text>
                {addresses.map((a) => {
                  const full = `${a.line1}, ${a.line2}`;
                  const isSelected = selectedAddress === full || a.isDefault;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => {
                        setDefaultAddress(a.id);
                        setEditingAddr(false);
                        showToast(t('customer.checkout.selectedAddrToast', 'Selected {{label}} address', { label: a.label }));
                      }}
                      style={[styles.addrChoice, isSelected && styles.addrChoiceActive]}
                    >
                      <View style={styles.addrChoiceTop}>
                        <Text style={styles.addrChoiceLabel}>{a.label}</Text>
                        {isSelected && <Text style={styles.addrChoiceSelected}>{t('customer.checkout.selectedBadge', 'Selected')}</Text>}
                      </View>
                      <Text style={styles.addrChoiceText}>{full}</Text>
                    </Pressable>
                  );
                })}
                <Button
                  title={t('customer.checkout.manageAddresses', 'Manage saved addresses')}
                  variant="secondary"
                  compact
                  onPress={() => {
                    setEditingAddr(false);
                    router.push('/customer/addresses');
                  }}
                />
              </View>
            ) : (
              <Text style={styles.addrText}>{selectedAddress}</Text>
            )}
          </View>

          <View style={[styles.card, WebGlassStyle.card(22)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />
            <Text style={styles.cardTitle}>{t('customer.checkout.deliveryWindow', 'Delivery window')}</Text>
            <View style={styles.slotList}>
              {slots.map((s) => {
                const active = slotId === s.id;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setSlotId(s.id)}
                    style={[styles.slotRow, active && styles.slotActive]}
                  >
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={active ? Burgundy.goldLight : Burgundy.creamMuted}
                    />
                    <Text style={[styles.slotText, active && styles.slotTextActive]}>{s.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.card, WebGlassStyle.elevated(24)]}>
            <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.22} />
            <Text style={styles.cardTitle}>
              {t('customer.checkout.orderSummary', 'Order summary ({{count}} items)', { count: cart.length })}
            </Text>
            {cart.map((item) => (
              <View key={`${item.productId}-${item.sizeLabel}`} style={styles.itemLine}>
                <Text style={styles.itemText}>
                  {translateProductName(item.name, language)} ({translateWeight(item.sizeLabel, language)}) × {item.quantity}
                </Text>
                <Text style={styles.itemPrice}>
                  {formatINR(item.unitPrice * item.quantity)}
                </Text>
              </View>
            ))}
            <View style={styles.divider} />
            <View style={styles.itemLine}>
              <Text style={styles.itemText}>{t('customer.cart.subtotal', 'Subtotal')}</Text>
              <Text style={styles.itemPrice}>{formatINR(subtotal)}</Text>
            </View>
            {discount > 0 && (
              <View style={styles.itemLine}>
                <Text style={styles.itemText}>
                  {t('customer.checkout.promoLine', 'Promo ({{code}})', { code: promoCode })}
                </Text>
                <Text style={[styles.itemPrice, styles.discountVal]}>−{formatINR(discount)}</Text>
              </View>
            )}
            <View style={styles.itemLine}>
              <Text style={styles.itemText}>{t('customer.cart.gstLabel', 'Applicable GST')}</Text>
              <Text style={styles.itemPrice}>{formatINR(tax)}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.itemLine}>
              <Text style={styles.totalLabel}>{t('customer.cart.total', 'Total payable')}</Text>
              <Text style={styles.totalVal}>{formatINR(total)}</Text>
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }, WebGlassStyle.capsule(26)]}>
          <FrostedBackdrop intensity={36} variant="capsule" highlightOpacity={0.2} />
          <View style={styles.footerInner}>
            <Button
              title={t('customer.checkout.continuePayAmount', 'Continue to payment · {{amount}}', { amount: formatINR(total) })}
              fullWidth
              onPress={() => router.push('/customer/payment')}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 108,
    gap: 12,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: '#FFF3DF' },
  editLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#F8D070' },
  buyerName: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#FFF3DF' },
  addrText: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 243, 223, 0.78)', lineHeight: 18 },
  editBox: { gap: 8 },
  selectAddrTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: 'rgba(255, 243, 223, 0.78)', marginBottom: 2 },
  addrChoice: {
    padding: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 190, 0.20)',
    backgroundColor: 'rgba(42, 8, 7, 0.68)',
    gap: 2,
    marginBottom: 4,
  },
  addrChoiceActive: {
    borderColor: '#F8D070',
    backgroundColor: 'rgba(168, 22, 26, 0.48)',
  },
  addrChoiceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addrChoiceLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#F8D070' },
  addrChoiceSelected: { fontFamily: Fonts.sansBold, fontSize: 10, color: '#A7E3B8' },
  addrChoiceText: { fontFamily: Fonts.sans, fontSize: 11, color: '#FFF3DF' },
  addrInput: {
    minHeight: 62,
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 190, 0.22)',
    borderRadius: Radii.md,
    padding: 10,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#FFF3DF',
  },
  slotList: { gap: 8, marginTop: 4 },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 190, 0.20)',
    backgroundColor: 'rgba(42, 8, 7, 0.55)',
  },
  slotActive: {
    borderColor: '#F8D070',
    backgroundColor: 'rgba(168, 22, 26, 0.48)',
  },
  slotText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#FFF3DF' },
  slotTextActive: { fontFamily: Fonts.sansBold, color: '#F8D070' },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemText: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 243, 223, 0.78)', flex: 1 },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#FFF3DF' },
  discountVal: { color: '#A7E3B8' },
  divider: { height: 1, backgroundColor: 'rgba(255, 224, 190, 0.20)', marginVertical: 4 },
  totalLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: '#FFF3DF' },
  totalVal: { fontFamily: Fonts.serif, fontSize: 20, color: '#F8D070' },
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
