import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { translateProductName, translateWeight, useTranslation } from '@/lib/i18n';
import { getComboOffer } from '@/data/mock/comboOffers';
import { validateCartAvailability } from '@/services/newOutOfStockRules';
import { newOutOfStockService } from '@/services/newOutOfStockService';

export default function CustomerCheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const cart = useAppStore((s) => s.cart);
  const products = useAppStore((s) => s.customerProducts);
  const promoCode = useAppStore((s) => s.promoCode);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const addresses = useAppStore((s) => s.addresses);
  const customerUser = useAppStore((s) => s.customerUser);
  const setDefaultAddress = useAppStore((s) => s.setDefaultAddress);
  const syncLiveProductAvailability = useAppStore((s) => s.syncLiveProductAvailability);
  const showToast = useAppStore((s) => s.showToast);

  const [editingAddr, setEditingAddr] = useState(false);
  const [addrInput, setAddrInput] = useState(selectedAddress);
  const [slotId, setSlotId] = useState<'morning' | 'evening'>('morning');
  const [checkingStock, setCheckingStock] = useState(false);

  useEffect(() => {
    setAddrInput(selectedAddress);
  }, [selectedAddress]);

  useEffect(() => {
    if (cart.length === 0) return;
    newOutOfStockService.validateCartLive(cart, products, (pid) => {
      const offer = getComboOffer(pid);
      return offer ? offer.items.map((i) => i.productId) : null;
    }).then((res) => {
      if (res.liveProducts && res.liveProducts.length > 0) {
        syncLiveProductAvailability(
          res.liveProducts.map((p) => ({
            id: p.id,
            isAvailable: p.isAvailable,
            manualOutOfStock: p.manualOutOfStock,
          }))
        );
      }
    });
  }, [cart.length, syncLiveProductAvailability]);

  const stockCheck = useMemo(
    () =>
      validateCartAvailability(
        cart.map((c) => ({
          productId: c.productId,
          name: c.name,
          sizeLabel: c.sizeLabel,
          quantity: c.quantity,
        })),
        products.map((p) => ({
          id: p.id,
          name: p.name,
          isAvailable: p.isAvailable,
          manualOutOfStock: p.manualOutOfStock,
          sizeStockMap: p.sizeStockMap,
          activeBatchStockJars: p.activeBatchStockJars,
        })),
        (pid) => {
          const offer = getComboOffer(pid);
          return offer ? offer.items.map((i) => i.productId) : null;
        }
      ),
    [cart, products]
  );

  const handleContinueToPayment = async () => {
    if (checkingStock) return;
    setCheckingStock(true);
    const liveRes = await newOutOfStockService.validateCartLive(cart, products, (pid) => {
      const offer = getComboOffer(pid);
      return offer ? offer.items.map((i) => i.productId) : null;
    });
    setCheckingStock(false);
    if (liveRes.liveProducts && liveRes.liveProducts.length > 0) {
      syncLiveProductAvailability(
        liveRes.liveProducts.map((p) => ({
          id: p.id,
          isAvailable: p.isAvailable,
          manualOutOfStock: p.manualOutOfStock,
        }))
      );
    }
    if (!liveRes.validation.valid) {
      showToast(
        liveRes.validation.summaryMessage ||
          'One or more items in your cart are Out of Stock.'
      );
      return;
    }
    router.push('/customer/payment');
  };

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
      <NewCustomerThemeCanvas variant="shopping" style={styles.root}>
        <TopBar title={t('customer.checkout.title', 'Checkout')} showBack />
        <EmptyState
          icon="cart-outline"
          title={t('customer.checkout.emptyTitle', 'Your cart is empty')}
          description={t('customer.checkout.emptyDesc', 'Add pickle jars to your cart before proceeding to checkout.')}
          actionLabel={t('customer.cart.browsePickles', 'Explore pickles')}
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </NewCustomerThemeCanvas>
    );
  }

  return (
    <NewCustomerThemeCanvas variant="shopping" style={styles.root}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.root}
      >
        <TopBar title={t('customer.checkout.title', 'Checkout')} showBack />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {!stockCheck.valid && (
            <View style={styles.stockBlockerCard} testID="checkout-out-of-stock-blocker">
              <View style={styles.stockBlockerRow}>
                <Ionicons name="alert-circle" size={20} color="#DC2626" />
                <Text style={styles.stockBlockerTitle}>Checkout Blocked · Out of Stock</Text>
              </View>
              <Text style={styles.stockBlockerBody}>{stockCheck.summaryMessage}</Text>
              <Button
                title="Return to Cart"
                variant="secondary"
                compact
                onPress={() => router.replace('/customer/cart')}
              />
            </View>
          )}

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
                : 'Sign in to link your customer profile'}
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
              title={
                !stockCheck.valid
                  ? 'Unavailable items in cart'
                  : checkingStock
                  ? 'Verifying live stock...'
                  : t('customer.checkout.continuePayAmount', 'Continue to payment · {{amount}}', { amount: formatINR(total) })
              }
              disabled={!stockCheck.valid || checkingStock}
              loading={checkingStock}
              fullWidth
              testID="checkout-continue-payment-btn"
              onPress={handleContinueToPayment}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </NewCustomerThemeCanvas>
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
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  editLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue },
  buyerName: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark },
  addrText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 18 },
  editBox: { gap: 8 },
  selectAddrTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textSecondary, marginBottom: 2 },
  addrChoice: {
    padding: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: '#F8FAFC',
    gap: 2,
    marginBottom: 4,
  },
  addrChoiceActive: {
    borderColor: BrandPalette.blue,
    backgroundColor: BrandPalette.blueSoft,
  },
  addrChoiceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addrChoiceLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blueDark },
  addrChoiceSelected: { fontFamily: Fonts.sansBold, fontSize: 10, color: BrandPalette.emeraldDark },
  addrChoiceText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textDark },
  addrInput: {
    minHeight: 62,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: Radii.md,
    padding: 10,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textDark,
    backgroundColor: BrandPalette.white,
  },
  slotList: { gap: 8, marginTop: 4 },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: '#F8FAFC',
  },
  slotActive: {
    borderColor: BrandPalette.blue,
    backgroundColor: BrandPalette.blueSoft,
  },
  slotText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.textDark },
  slotTextActive: { fontFamily: Fonts.sansBold, color: BrandPalette.blueDark },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, flex: 1 },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark },
  discountVal: { color: BrandPalette.emeraldDark },
  divider: { height: 1, backgroundColor: BrandPalette.borderLight, marginVertical: 4 },
  totalLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  totalVal: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.blue },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BrandPalette.purple,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 18,
    paddingTop: 12,
    alignItems: 'center',
    overflow: 'hidden',
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
  },
  stockBlockerCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    borderRadius: Radii.xl,
    padding: 15,
    gap: 8,
  },
  stockBlockerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stockBlockerTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#991B1B',
  },
  stockBlockerBody: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: '#7F1D1D',
  },
});
