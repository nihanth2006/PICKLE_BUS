import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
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
import { getProductImageSource, IMAGES } from '@/data/mock/images';
import { getComboOffer } from '@/data/mock/comboOffers';
import { CartItem, CustomerProduct } from '@/types';
import { translateCombo, translateProductName, translateWeight, useTranslation } from '@/lib/i18n';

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

  const [promoInput, setPromoInput] = useState(promoCode);
  const [showPromoBox, setShowPromoBox] = useState(false);

  useEffect(() => {
    setPromoInput(promoCode);
  }, [promoCode]);

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const discount = promoCode ? Math.round(subtotal * 0.1) : 0;
  const tax = Math.round((subtotal - discount) * 0.085);
  const total = subtotal - discount + tax;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={t('customer.cart.title', 'Your cart')} showBack />
      {cart.length === 0 ? (
        <EmptyState
          icon="cart-outline"
          title={t('customer.cart.emptyTitle', 'Your cart is empty')}
          description={t('customer.cart.emptyDesc', 'Add small-batch Andhra, Lemon, or Gongura pickles to get started.')}
          actionLabel={t('customer.cart.browsePickles', 'Explore pickles')}
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {cart.map((item) => {
              const offer = getComboOffer(item.productId);
              if (offer) {
                return (
                  <ComboCartRow
                    key={`${item.productId}-${item.sizeLabel}`}
                    item={item}
                    offer={offer}
                    products={products}
                    language={language}
                    onRemove={() => removeFromCart(item.productId, item.sizeLabel)}
                    onChangeQuantity={(delta) =>
                      updateCartQty(item.productId, item.sizeLabel, delta)
                    }
                  />
                );
              }

              return (
                <View key={`${item.productId}-${item.sizeLabel}`} style={[styles.cartRow, WebGlassStyle.card(22)]}>
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
                  <Image source={getProductImageSource(item.image)} style={styles.thumb} contentFit="cover" />
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemName}>{translateProductName(item.name, language)}</Text>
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
                  title={t('customer.cart.checkout', 'Proceed to checkout')}
                  fullWidth
                  onPress={() => router.push('/customer/checkout')}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      )}
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: 18,
    backgroundColor: Burgundy.glass,
    overflow: 'hidden',
    position: 'relative',
  },
  comboCartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: 18,
    backgroundColor: Burgundy.glassElevated,
    overflow: 'hidden',
    position: 'relative',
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
    backgroundColor: '#2A0807',
  },
  comboCartCopy: { flex: 1, minWidth: 0, gap: 3 },
  comboCartBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
  },
  comboCartBadge: {
    color: '#F8D070',
    backgroundColor: 'rgba(242, 181, 58, 0.22)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    fontFamily: Fonts.sansBold,
    fontSize: 8,
  },
  comboSavingsBadge: {
    color: '#A7E3B8',
    backgroundColor: 'rgba(36, 128, 76, 0.30)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 7,
    fontFamily: Fonts.sansBold,
    fontSize: 8,
  },
  comboCartTitle: { color: '#FFF3DF', fontFamily: Fonts.serif, fontSize: 14 },
  comboCartDescription: { color: 'rgba(255, 243, 223, 0.78)', fontFamily: Fonts.sans, fontSize: 10 },
  comboCartIncluded: { color: '#FFF3DF', fontFamily: Fonts.sans, fontSize: 10 },
  comboCartPrices: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  comboOriginalPrice: {
    color: 'rgba(255, 243, 223, 0.54)',
    fontFamily: Fonts.sans,
    fontSize: 10,
    textDecorationLine: 'line-through',
  },
  comboOfferPrice: { color: '#F8D070', fontFamily: Fonts.sansBold, fontSize: 14 },
  comboCartActions: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 78,
  },
  thumb: { width: 76, height: 84, borderRadius: 12, backgroundColor: '#2A0807' },
  itemCopy: { flex: 1, justifyContent: 'center', gap: 4 },
  itemName: { fontFamily: Fonts.serif, fontSize: 16, color: '#FFF3DF' },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 11, color: 'rgba(255, 243, 223, 0.74)' },
  itemPrice: { fontFamily: Fonts.sansBold, fontSize: 14, color: '#F8D070' },
  qtyColumn: { alignItems: 'flex-end', justifyContent: 'space-between' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 190, 0.24)',
    borderRadius: 12,
    backgroundColor: 'rgba(42, 8, 7, 0.76)',
    height: 32,
  },
  stepBtn: { width: 28, height: '100%', alignItems: 'center', justifyContent: 'center' },
  stepSymbol: { fontFamily: Fonts.sansBold, fontSize: 15, color: '#FFF3DF' },
  qtyText: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#FFF3DF', minWidth: 18, textAlign: 'center' },
  couponLine: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    backgroundColor: Burgundy.glass,
    paddingHorizontal: 12,
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  couponBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(242, 181, 58, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  couponPct: { fontFamily: Fonts.sansBold, fontSize: 14, color: '#F8D070' },
  couponText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: '#FFF3DF' },
  promoBox: { flexDirection: 'row', gap: 8, paddingVertical: 10 },
  promoInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: 'rgba(255, 224, 190, 0.24)',
    borderRadius: 12,
    backgroundColor: 'rgba(42, 8, 7, 0.72)',
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#FFF3DF',
  },
  summaryCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    marginTop: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  summaryHeading: { fontFamily: Fonts.serif, fontSize: 18, color: '#FFF3DF', marginBottom: 4 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between' },
  priceLabel: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 243, 223, 0.76)' },
  priceValue: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#FFF3DF' },
  greenText: { color: '#A7E3B8' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 224, 190, 0.20)',
    paddingTop: 10,
    marginTop: 4,
  },
  totalLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: '#FFF3DF' },
  totalValue: { fontFamily: Fonts.serif, fontSize: 21, color: '#F8D070' },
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  footerSmall: { fontFamily: Fonts.sans, fontSize: 11, color: 'rgba(255, 243, 223, 0.72)' },
  footerTotal: { fontFamily: Fonts.serif, fontSize: 21, color: '#FFF3DF' },
  checkoutBtn: { flex: 1 },
});
