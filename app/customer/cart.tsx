import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { CustomerRoyalPalette } from '@/constants/newCustomerRoyalTheme';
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
import { getProductImageSource, IMAGES } from '@/data/mock/images';
import { getComboOffer } from '@/data/mock/comboOffers';
import { CartItem, CustomerProduct } from '@/types';
import { translateCombo, translateProductName, translateWeight, useTranslation } from '@/lib/i18n';
import { validateCartAvailability } from '@/services/newOutOfStockRules';
import { newOutOfStockService } from '@/services/newOutOfStockService';

interface ComboCartRowProps {
  item: CartItem;
  offer: NonNullable<ReturnType<typeof getComboOffer>>;
  products: CustomerProduct[];
  language: string;
  onRemove: () => void;
  onChangeQuantity: (delta: number) => void;
}

function ComboCartRow({
  item,
  offer,
  products,
  language,
  onRemove,
  onChangeQuantity,
}: ComboCartRowProps) {
  const { t } = useTranslation();
  const comboInfo = translateCombo(offer.id, language) || { title: offer.title, description: offer.description };
  return (
    <View style={[styles.comboCartRow, WebGlassStyle.card(22)]}>
      <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />
      <View style={styles.comboCartImages}>
        {offer.items.map((offerItem, index) => {
          const product = products.find((candidate) => candidate.id === offerItem.productId);
          return (
            <Image
              key={offerItem.productId}
              source={getProductImageSource(product?.image ?? IMAGES.pickleJar)}
              style={[styles.comboCartImage, { left: index * 17, zIndex: offer.items.length - index }]}
              contentFit="contain"
            />
          );
        })}
      </View>

      <View style={styles.comboCartCopy}>
        <View style={styles.comboCartBadges}>
          <Text style={styles.comboCartBadge}>{t('customer.comboBadge', 'Combo Pack')}</Text>
          <Text style={styles.comboSavingsBadge}>{t('customer.savePercent', 'Save {{pct}}%', { pct: offer.savingsPercent })}</Text>
        </View>
        <Text style={styles.comboCartTitle}>{comboInfo.title}</Text>
        <Text style={styles.comboCartDescription}>{comboInfo.description}</Text>
        {offer.items.map((offerItem) => (
          <Text key={offerItem.productId} style={styles.comboCartIncluded} numberOfLines={1}>
            ✓ {translateProductName(offerItem.name, language)} ({translateWeight('250 g', language)})
          </Text>
        ))}
        <View style={styles.comboCartPrices}>
          <Text style={styles.comboOriginalPrice}>{formatINR(offer.originalPrice)}</Text>
          <Text style={styles.comboOfferPrice}>{formatINR(item.unitPrice)}</Text>
        </View>
      </View>

      <View style={styles.comboCartActions}>
        <Pressable onPress={onRemove} hitSlop={8} accessibilityLabel={`Remove ${comboInfo.title}`}>
          <Ionicons name="trash-outline" size={17} color={Burgundy.redText} />
        </Pressable>
        <View style={styles.stepper}>
          <Pressable
            onPress={() => onChangeQuantity(-1)}
            style={styles.stepBtn}
            accessibilityLabel="Decrease combo quantity"
          >
            <Text style={styles.stepSymbol}>−</Text>
          </Pressable>
          <Text style={styles.qtyText}>{item.quantity}</Text>
          <Pressable
            onPress={() => onChangeQuantity(1)}
            style={styles.stepBtn}
            accessibilityLabel="Increase combo quantity"
          >
            <Text style={styles.stepSymbol}>+</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function CustomerCartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const cart = useAppStore((s) => s.cart);
  const products = useAppStore((s) => s.customerProducts);
  const promoCode = useAppStore((s) => s.promoCode);
  const language = useAppStore((s) => s.language);
  const updateCartQty = useAppStore((s) => s.updateCartQty);
  const removeFromCart = useAppStore((s) => s.removeFromCart);
  const applyPromoCode = useAppStore((s) => s.applyPromoCode);
  const clearPromoCode = useAppStore((s) => s.clearPromoCode);
  const syncLiveProductAvailability = useAppStore((s) => s.syncLiveProductAvailability);
  const showToast = useAppStore((s) => s.showToast);

  const [promoInput, setPromoInput] = useState(promoCode);
  const [showPromoBox, setShowPromoBox] = useState(false);

  useEffect(() => {
    setPromoInput(promoCode);
  }, [promoCode]);

  // Refresh live availability whenever Cart comes into focus
  useFocusEffect(
    useCallback(() => {
      if (cart.length === 0) return;
      newOutOfStockService.fetchLiveProducts().then((res) => {
        if (res.ok && res.products.length > 0) {
          syncLiveProductAvailability(
            res.products.map((p) => ({
              id: p.id,
              isAvailable: p.isAvailable,
              manualOutOfStock: p.manualOutOfStock,
            }))
          );
        }
      });
    }, [cart.length, syncLiveProductAvailability])
  );

  const cartAvailability = useMemo(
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

  const unavailableKeySet = useMemo(
    () =>
      new Set(
        cartAvailability.unavailableItems.map((u) => `${u.productId}::${u.sizeLabel}`)
      ),
    [cartAvailability.unavailableItems]
  );

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
  const tax = Math.round((subtotal - discount) * 0.085);
  const total = subtotal - discount + tax;

  return (
    <NewCustomerThemeCanvas variant="shopping" style={styles.root}>
      <TopBar title={t('customer.cart.title', 'Your cart')} showBack />
      {cart.length === 0 ? (
        <View style={styles.emptyOuter}>
          <View style={styles.emptyCard}>
            <EmptyState
              icon="cart-outline"
              title={t('customer.cart.emptyTitle', 'Your cart is empty')}
              description={t('customer.cart.emptyDesc', 'Add small-batch Andhra, Lemon, or Gongura pickles to get started.')}
              actionLabel={t('customer.cart.browsePickles', 'Explore pickles')}
              onAction={() => router.replace('/customer/(tabs)/explore')}
            />
          </View>
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {!cartAvailability.valid && (
              <View style={styles.outOfStockWarningCard} testID="cart-out-of-stock-banner">
                <Ionicons name="alert-circle" size={20} color={BrandPalette.dangerDark} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.outOfStockWarningTitle}>Unavailable Item in Cart</Text>
                  <Text style={styles.outOfStockWarningText}>
                    {cartAvailability.summaryMessage}
                  </Text>
                </View>
              </View>
            )}

            {cart.map((item) => {
              const isItemUnavailable = unavailableKeySet.has(
                `${item.productId}::${item.sizeLabel}`
              );
              const offer = getComboOffer(item.productId);
              if (offer) {
                return (
                  <View key={`${item.productId}-${item.sizeLabel}`}>
                    {isItemUnavailable && (
                      <View style={styles.itemUnavailableStrip}>
                        <Ionicons name="ban-outline" size={13} color="#FFFFFF" />
                        <Text style={styles.itemUnavailableStripText}>
                          OUT OF STOCK — Remove to proceed to checkout
                        </Text>
                      </View>
                    )}
                    <ComboCartRow
                      item={item}
                      offer={offer}
                      products={products}
                      language={language}
                      onRemove={() => removeFromCart(item.productId, item.sizeLabel)}
                      onChangeQuantity={(delta) =>
                        updateCartQty(item.productId, item.sizeLabel, delta)
                      }
                    />
                  </View>
                );
              }

              return (
                <View
                  key={`${item.productId}-${item.sizeLabel}`}
                  style={[
                    styles.cartRow,
                    WebGlassStyle.card(22),
                    isItemUnavailable && styles.cartRowUnavailable,
                  ]}
                >
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
                  <Image source={getProductImageSource(item.image)} style={styles.thumb} contentFit="cover" />
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemName}>{translateProductName(item.name, language)}</Text>
                    {isItemUnavailable && (
                      <View style={styles.itemOutOfStockBadge} testID={`cart-item-oos-${item.productId}`}>
                        <Text style={styles.itemOutOfStockBadgeText}>OUT OF STOCK</Text>
                      </View>
                    )}
                    <Text style={styles.itemMeta}>{translateWeight(item.sizeLabel, language)} · {item.maker}</Text>
                    <Text style={styles.itemPrice}>
                      {formatINR(item.unitPrice * item.quantity)}
                    </Text>
                  </View>
                  <View style={styles.qtyColumn}>
                    <Pressable
                      onPress={() => removeFromCart(item.productId, item.sizeLabel)}
                      hitSlop={8}
                    >
                      <Ionicons name="trash-outline" size={16} color={Burgundy.creamMuted} />
                    </Pressable>
                    <View style={styles.stepper}>
                      <Pressable
                        onPress={() => updateCartQty(item.productId, item.sizeLabel, -1)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepSymbol}>−</Text>
                      </Pressable>
                      <Text style={styles.qtyText}>{item.quantity}</Text>
                      <Pressable
                        onPress={() => updateCartQty(item.productId, item.sizeLabel, 1)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepSymbol}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}

            <Pressable
              onPress={() => setShowPromoBox(!showPromoBox)}
              style={[styles.couponLine, WebGlassStyle.card(20)]}
            >
              <FrostedBackdrop intensity={20} variant="default" highlightOpacity={0.18} />
              <View style={styles.couponBadge}>
                <Text style={styles.couponPct}>％</Text>
              </View>
              <Text style={styles.couponText}>
                {promoCode
                  ? t('customer.cart.promoApplied', 'Promo applied: {{code}}', { code: promoCode })
                  : t('customer.cart.applyPromoPrompt', 'Apply a promo code (try AVAKAYA10)')}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={Burgundy.creamMuted} />
            </Pressable>

            {showPromoBox && (
              <View style={styles.promoBox}>
                <TextInput
                  value={promoInput}
                  onChangeText={setPromoInput}
                  placeholder={t('customer.cart.enterPromo', 'Enter AVAKAYA10')}
                  placeholderTextColor={Burgundy.creamMuted}
                  autoCapitalize="characters"
                  style={styles.promoInput}
                />
                {promoCode ? (
                  <Button
                    title={t('common.actions.remove', 'Remove')}
                    variant="secondary"
                    compact
                    onPress={() => {
                      clearPromoCode();
                      setPromoInput('');
                    }}
                  />
                ) : null}
                <Button
                  title={t('common.actions.apply', 'Apply')}
                  compact
                  onPress={() => applyPromoCode(promoInput)}
                />
              </View>
            )}

            <View style={[styles.summaryCard, WebGlassStyle.elevated(24)]}>
              <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.22} />
              <Text style={styles.summaryHeading}>{t('customer.cart.priceDetails', 'Price details')}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>{t('customer.cart.subtotal', 'Subtotal')}</Text>
                <Text style={styles.priceValue}>{formatINR(subtotal)}</Text>
              </View>
              {discount > 0 && (
                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>{t('customer.cart.promoDiscount', 'Promo discount (10%)')}</Text>
                  <Text style={[styles.priceValue, styles.greenText]}>
                    −{formatINR(discount)}
                  </Text>
                </View>
              )}
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>{t('customer.cart.delivery', 'Delivery')}</Text>
                <Text style={[styles.priceValue, styles.greenText]}>{t('customer.cart.free', 'FREE')}</Text>
              </View>
              <View style={styles.priceRow}>
                <Text style={styles.priceLabel}>{t('customer.cart.gstLabel', 'Applicable tax (GST)')}</Text>
                <Text style={styles.priceValue}>{formatINR(tax)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>{t('customer.cart.total', 'Total payable')}</Text>
                <Text style={styles.totalValue}>{formatINR(total)}</Text>
              </View>
            </View>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }, WebGlassStyle.capsule(26)]}>
            <FrostedBackdrop intensity={36} variant="capsule" highlightOpacity={0.2} />
            <View style={styles.footerInner}>
              <View>
                <Text style={styles.footerSmall}>{t('customer.cart.totalShort', 'Total')}</Text>
                <Text style={styles.footerTotal}>{formatINR(total)}</Text>
              </View>
              <View style={styles.checkoutBtn}>
                <Button
                  title={
                    cartAvailability.valid
                      ? t('customer.cart.checkout', 'Proceed to checkout')
                      : 'Remove Out of Stock items'
                  }
                  disabled={!cartAvailability.valid}
                  fullWidth
                  testID="cart-proceed-checkout-btn"
                  onPress={() => {
                    if (!cartAvailability.valid) {
                      showToast(
                        cartAvailability.summaryMessage ||
                          'Remove Out of Stock items before checkout.'
                      );
                      return;
                    }
                    router.push('/customer/checkout');
                  }}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      )}
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  emptyOuter: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  emptyCard: {
    borderRadius: Radii.xl,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 8,
    ...WebGlassStyle.card(Radii.xl),
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 112,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  cartRow: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    borderRadius: 18,
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  comboCartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    padding: 10,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    borderRadius: 18,
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  comboCartImages: {
    width: 70,
    height: 88,
    position: 'relative',
    overflow: 'hidden',
  },
  comboCartImage: {
    position: 'absolute',
    top: 5,
    width: 50,
    height: 78,
    borderRadius: 8,
    backgroundColor: CustomerRoyalPalette.warmCream,
  },
  comboCartCopy: { flex: 1, minWidth: 0, gap: 3 },
  comboCartBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
  },
  comboCartBadge: {
    color: '#FFFFFF',
    backgroundColor: CustomerRoyalPalette.royalForest,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: CustomerRoyalPalette.goldBorder,
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
  },
  comboSavingsBadge: {
    color: CustomerRoyalPalette.royalForest,
    backgroundColor: CustomerRoyalPalette.warmCream,
    borderWidth: 1,
    borderColor: CustomerRoyalPalette.goldBorder,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 7,
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
  },
  comboCartTitle: { color: CustomerRoyalPalette.darkText, fontFamily: Fonts.serif, fontSize: 14.5 },
  comboCartDescription: { color: CustomerRoyalPalette.textSecondary, fontFamily: Fonts.sans, fontSize: 10.5 },
  comboCartIncluded: { color: CustomerRoyalPalette.darkText, fontFamily: Fonts.sansMedium, fontSize: 10 },
  comboCartPrices: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  comboOriginalPrice: {
    color: CustomerRoyalPalette.textMuted,
    fontFamily: Fonts.sans,
    fontSize: 10,
    textDecorationLine: 'line-through',
  },
  comboOfferPrice: { color: CustomerRoyalPalette.royalForest, fontFamily: Fonts.sansBold, fontSize: 14.5 },
  comboCartActions: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 78,
  },
  thumb: { width: 76, height: 84, borderRadius: 12, backgroundColor: CustomerRoyalPalette.warmCream },
  itemCopy: { flex: 1, justifyContent: 'center', gap: 4 },
  itemName: { fontFamily: Fonts.serif, fontSize: 16, color: CustomerRoyalPalette.darkText },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 11, color: CustomerRoyalPalette.textMuted },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 14.5, color: CustomerRoyalPalette.darkText },
  qtyColumn: { alignItems: 'flex-end', justifyContent: 'space-between' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
    borderRadius: 12,
    backgroundColor: CustomerRoyalPalette.warmCream,
    height: 32,
  },
  stepBtn: { width: 28, height: '100%', alignItems: 'center', justifyContent: 'center' },
  stepSymbol: { fontFamily: Fonts.sansBold, fontSize: 15, color: CustomerRoyalPalette.darkText },
  qtyText: { fontFamily: Fonts.sansBold, fontSize: 12, color: CustomerRoyalPalette.royalForest, minWidth: 18, textAlign: 'center' },
  couponLine: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    paddingHorizontal: 12,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  couponBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: CustomerRoyalPalette.warmCream,
    borderWidth: 1,
    borderColor: CustomerRoyalPalette.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponPct: { fontFamily: Fonts.sansBold, fontSize: 14, color: CustomerRoyalPalette.royalForest },
  couponText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: CustomerRoyalPalette.darkText },
  promoBox: { flexDirection: 'row', gap: 8, paddingVertical: 10 },
  promoInput: {
    flex: 1,
    height: 40,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
    borderRadius: 12,
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: CustomerRoyalPalette.darkText,
  },
  summaryCard: {
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    borderRadius: Radii.xl,
    padding: 16,
    marginTop: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  summaryHeading: { fontFamily: Fonts.serif, fontSize: 18, color: CustomerRoyalPalette.darkText, marginBottom: 4 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between' },
  priceLabel: { fontFamily: Fonts.sans, fontSize: 12, color: CustomerRoyalPalette.textMuted },
  priceValue: { fontFamily: Fonts.sansBold, fontSize: 12, color: CustomerRoyalPalette.darkText },
  greenText: { color: CustomerRoyalPalette.royalForest },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: CustomerRoyalPalette.goldBorderLight,
    paddingTop: 10,
    marginTop: 4,
  },
  totalLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: CustomerRoyalPalette.darkText },
  totalValue: { fontFamily: Fonts.serif, fontSize: 21, color: CustomerRoyalPalette.royalForest },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: CustomerRoyalPalette.royalForest,
    borderTopWidth: 1.5,
    borderTopColor: CustomerRoyalPalette.goldBorder,
    paddingHorizontal: 18,
    paddingTop: 12,
    alignItems: 'center',
    overflow: 'hidden',
    ...Shadows.elevated,
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  footerSmall: { fontFamily: Fonts.sans, fontSize: 11, color: CustomerRoyalPalette.warmCream },
  footerTotal: { fontFamily: Fonts.serif, fontSize: 21, color: CustomerRoyalPalette.brightGold },
  checkoutBtn: { flex: 1 },
  outOfStockWarningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: BrandPalette.dangerSoft,
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
    borderRadius: Radii.lg,
    padding: 13,
    marginBottom: 12,
  },
  outOfStockWarningTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.dangerDark,
  },
  outOfStockWarningText: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 17,
    color: BrandPalette.darkText,
  },
  cartRowUnavailable: {
    borderColor: '#FCA5A5',
    borderWidth: 1.5,
  },
  itemOutOfStockBadge: {
    alignSelf: 'flex-start',
    backgroundColor: BrandPalette.danger,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  itemOutOfStockBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.6,
    color: BrandPalette.white,
  },
  itemUnavailableStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: BrandPalette.danger,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 4,
  },
  itemUnavailableStripText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.white,
  },
});
