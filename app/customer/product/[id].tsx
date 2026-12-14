import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle, ZoneGradients } from '@/constants/theme';
import { getPickleProImage, getProductImageSource } from '@/data/mock/images';
import { IMAGES } from '@/data/mock/pickleData';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { EmptyState } from '@/components/common/EmptyState';
import { HangingPickleJar } from '@/components/explore/HangingPickleJar';
import { NewProductImageGallery } from '@/components/common/newProductImageGallery';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import {
  translateProductName,
  translateSpiceLevel,
  translateWeight,
  useTranslation,
} from '@/lib/i18n';
import { newOutOfStockService } from '@/services/newOutOfStockService';

export default function CustomerProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const rawProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const language = useAppStore((s) => s.language);
  const products = useMemo(
    () => projectCustomerProductAvailability(rawProducts, finishedInventoryLots),
    [rawProducts, finishedInventoryLots]
  );
  const wishlistIds = useAppStore((s) => s.wishlistIds);
  const stockAlertProductIds = useAppStore((s) => s.stockAlertProductIds);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const addToCart = useAppStore((s) => s.addToCart);
  const addStockAlertProductId = useAppStore((s) => s.addStockAlertProductId);
  const setStockAlertProductIds = useAppStore((s) => s.setStockAlertProductIds);
  const syncLiveProductAvailability = useAppStore((s) => s.syncLiveProductAvailability);
  const showToast = useAppStore((s) => s.showToast);

  const product = id ? products.find((p) => p.id === id) : products[0];

  const [selectedSize, setSelectedSize] = useState(
    product?.sizes[0]?.label ?? product?.weightLabel ?? '250 g'
  );
  const [quantity, setQuantity] = useState(1);
  const [openSection, setOpenSection] = useState<string | null>('ingredients');
  const [notifying, setNotifying] = useState(false);
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);
  const [needsSignInForNotify, setNeedsSignInForNotify] = useState(false);

  useEffect(() => {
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
    newOutOfStockService.fetchCustomerSubscriptions().then((res) => {
      if (res.ok) {
        setStockAlertProductIds(
          res.subscriptions.filter((s) => s.status === 'SUBSCRIBED').map((s) => s.productId)
        );
      }
    });
  }, [syncLiveProductAvailability, setStockAlertProductIds]);

  useEffect(() => {
    if (product) {
      setSelectedSize(
        product.sizes[0]?.label ?? product.weightLabel
      );
      setQuantity(1);
      setOpenSection('ingredients');
    }
  }, [product?.id]);

  if (!product) {
    return (
      <NewCustomerThemeCanvas variant="shopping">
        <TopBar showBack showCart />
        <EmptyState
          icon="leaf-outline"
          title={t('customer.product.notFound', 'Pickle not found')}
          description={t(
            'customer.product.notFoundDesc',
            'This product is no longer available in the catalogue.'
          )}
          actionLabel={t('customer.product.backToCatalog', 'Browse pickles')}
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </NewCustomerThemeCanvas>
    );
  }

  const currentOption =
    product.sizes.find((s) => s.label === selectedSize) ?? {
      label: product.weightLabel,
      price: product.price,
    };
  const sizeStockCount = product.sizeStockMap?.[currentOption.label];
  const isProductUnavailable =
    product.isAvailable === false || product.manualOutOfStock === true;
  const isSizeOutOfStock =
    isProductUnavailable || (sizeStockCount !== undefined && sizeStockCount <= 0);
  const isSubscribedToNotify = stockAlertProductIds.includes(product.id);
  const maxSelectableQty =
    sizeStockCount !== undefined && sizeStockCount > 0
      ? Math.min(10, sizeStockCount)
      : 10;
  const isWishlisted = wishlistIds.includes(product.id);
  const isBestseller = product.rating >= 4.7 || product.reviewsCount >= 250;
  const totalPrice = currentOption.price * quantity;

  const infoSections = [
    {
      key: 'ingredients',
      title: t('customer.product.ingredientsTitle', 'Ingredients supplied by manufacturer'),
      body: product.ingredients,
    },
    {
      key: 'storage',
      title: t('customer.product.storageTitle', 'Storage & shelf life'),
      body: `${product.storage}${
        product.shelfLifeInfo
          ? `\n${t('customer.product.shelfLifePrefix', 'Shelf life: {{info}}', {
              info: product.shelfLifeInfo,
            })}`
          : ''
      }`,
    },
    {
      key: 'allergens',
      title: t('customer.product.allergenTitle', 'Allergen information'),
      body: product.allergens,
    },
    {
      key: 'traceability',
      title: t('customer.product.traceabilityTitle', 'Manufacturer & traceability'),
      body: `${product.maker}\nFSSAI: ${product.fssai}\n${product.traceability}`,
    },
  ];

  const handleAddToCart = () => {
    if (isSizeOutOfStock) return;
    addToCart(product, currentOption.label, currentOption.price, quantity);
  };

  const handleBuyNow = () => {
    if (isSizeOutOfStock) return;
    addToCart(product, currentOption.label, currentOption.price, quantity);
    router.push('/customer/checkout');
  };

  const handleNotifyMe = async () => {
    if (notifying) return;
    setNotifying(true);
    setNeedsSignInForNotify(false);
    const res = await newOutOfStockService.subscribeNotifyMe(product);
    setNotifying(false);
    if (res.requiresAuth) {
      setNeedsSignInForNotify(true);
      setNotifyFeedback(res.message);
      showToast(res.message);
      return;
    }
    if (res.ok) {
      addStockAlertProductId(product.id);
      setNotifyFeedback(res.message);
      showToast(res.message);
    } else {
      setNotifyFeedback(res.message);
      showToast(res.message);
    }
  };

  return (
    <NewCustomerThemeCanvas variant="shopping">
      <TopBar showBack showCart />
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 36, 48) }}
        showsVerticalScrollIndicator={false}
      >
        {/* High-Resolution Hero Product Image Gallery with Smooth Horizontal Swipe Gestures */}
        <NewProductImageGallery
          product={product}
          displayName={translateProductName(product.name, language)}
          isWishlisted={isWishlisted}
          onToggleWishlist={() => toggleWishlist(product.id)}
          language={language}
        />

        {/* Warm Cream Heritage Details Sheet (Matching Reference Panel 3) */}
        <View style={styles.creamSheet} testID="product-detail-sheet">
          <Text style={styles.title} testID="product-detail-title">
            {translateProductName(product.name, language)}
          </Text>

          {isSizeOutOfStock && (
            <View style={styles.outOfStockBanner} testID="product-out-of-stock-banner">
              <Ionicons name="ban-outline" size={16} color="#FFFFFF" />
              <Text style={styles.outOfStockBannerText}>OUT OF STOCK</Text>
              <Text style={styles.outOfStockBannerSub}>
                Currently unavailable to purchase
              </Text>
            </View>
          )}

          {/* Rating, Reviews & Bestseller / Spice Badge Row */}
          <View style={styles.ratingBadgeRow}>
            <View style={styles.starRow}>
              <Ionicons name="star" size={15} color="#E69B14" />
              <Text style={styles.starScore}>{product.rating.toFixed(1)}</Text>
              <Text style={styles.starReviews}>
                ({t('customer.product.reviewsCount', '{{count}} reviews', { count: product.reviewsCount })})
              </Text>
            </View>

            <View style={styles.badgesRight}>
              {isBestseller && (
                <View style={styles.bestsellerBadge}>
                  <Ionicons name="ribbon" size={11} color="#FFFFFF" />
                  <Text style={styles.bestsellerText}>
                    {t('customer.product.bestseller', 'Bestseller')}
                  </Text>
                </View>
              )}
              <View style={styles.spicePill}>
                <Ionicons name="flame" size={11} color={BrandPalette.blueDark} />
                <Text style={styles.spicePillText}>
                  {translateSpiceLevel(t, product.spiceLevel)}
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.maker}>{product.maker}</Text>

          <Text style={styles.description}>{product.description}</Text>

          {/* Weight Variant Selector with Live Database Prices */}
          <View style={styles.sizeHeaderRow}>
            <Text style={styles.sizeHeading}>
              {t('customer.product.selectWeight', 'Select Weight')}
            </Text>
            {(isSizeOutOfStock || sizeStockCount !== undefined) && (
              <Text
                style={[
                  styles.stockLabel,
                  isSizeOutOfStock && styles.stockLabelOut,
                ]}
              >
                {isSizeOutOfStock
                  ? t('customer.product.outOfStock', 'Out of stock')
                  : t('customer.product.jarsAvailable', '{{count}} jars available', {
                      count: sizeStockCount,
                    })}
              </Text>
            )}
          </View>

          <View style={styles.sizeRow}>
            {product.sizes.map((sz) => {
              const active = sz.label === selectedSize;
              const stockForSz = product.sizeStockMap?.[sz.label];
              const soldOut = stockForSz !== undefined && stockForSz <= 0;
              return (
                <Pressable
                  key={sz.label}
                  onPress={() => {
                    setSelectedSize(sz.label);
                    setQuantity(1);
                  }}
                  testID={`weight-option-${sz.label}`}
                  style={[
                    styles.sizeCard,
                    active && styles.sizeCardActive,
                    soldOut && styles.sizeCardSold,
                  ]}
                >
                  <Text style={[styles.sizeWeight, active && styles.sizeWeightActive]}>
                    {translateWeight(sz.label, language)}
                  </Text>
                  <Text style={[styles.sizePrice, active && styles.sizePriceActive]}>
                    {formatINR(sz.price)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Quantity Stepper (- 1 +) & Primary Add to Cart Row (Matching Panel 3) */}
          <View style={styles.actionRow}>
            <View style={styles.qtyStepper} testID="product-qty-stepper">
              <Pressable
                onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1 || isSizeOutOfStock}
                testID="qty-minus-btn"
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
                style={({ pressed }) => [
                  styles.qtyBtn,
                  (quantity <= 1 || isSizeOutOfStock) && styles.qtyBtnDisabled,
                  pressed && styles.btnPressed,
                ]}
              >
                <Ionicons name="remove" size={16} color={BrandPalette.darkText} />
              </Pressable>

              <Text style={styles.qtyValue} testID="product-qty-value">
                {quantity}
              </Text>

              <Pressable
                onPress={() => setQuantity((q) => Math.min(maxSelectableQty, q + 1))}
                disabled={quantity >= maxSelectableQty || isSizeOutOfStock}
                testID="qty-plus-btn"
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
                style={({ pressed }) => [
                  styles.qtyBtn,
                  (quantity >= maxSelectableQty || isSizeOutOfStock) && styles.qtyBtnDisabled,
                  pressed && styles.btnPressed,
                ]}
              >
                <Ionicons name="add" size={16} color={BrandPalette.darkText} />
              </Pressable>
            </View>

            <Pressable
              onPress={handleAddToCart}
              disabled={isSizeOutOfStock}
              testID="product-add-to-cart-btn"
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.addToCartBtn,
                isSizeOutOfStock && styles.addToCartBtnDisabled,
                pressed && styles.btnPressed,
              ]}
            >
              <LinearGradient
                colors={ZoneGradients.emeraldTop}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name="cart-outline" size={18} color="#FFFFFF" />
              <Text style={styles.addToCartText}>
                {isSizeOutOfStock
                  ? t('customer.product.soldOut', 'Out of stock')
                  : `${t('customer.product.addToCart', 'Add to Cart')} · ${formatINR(totalPrice)}`}
              </Text>
            </Pressable>
          </View>

          {/* Notify Me CTA when Out of Stock, OR Secondary Buy Now when Available */}
          {isSizeOutOfStock ? (
            <View style={styles.notifyBox}>
              <Pressable
                onPress={handleNotifyMe}
                disabled={notifying}
                testID="product-notify-me-btn"
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.notifyMeBtn,
                  isSubscribedToNotify && styles.notifyMeBtnSubscribed,
                  pressed && styles.btnPressed,
                ]}
              >
                <Ionicons
                  name={isSubscribedToNotify ? 'checkmark-circle' : 'notifications-outline'}
                  size={18}
                  color={isSubscribedToNotify ? BrandPalette.emeraldDeep : BrandPalette.white}
                />
                <Text
                  style={[
                    styles.notifyMeBtnText,
                    isSubscribedToNotify && styles.notifyMeBtnTextSubscribed,
                  ]}
                >
                  {notifying
                    ? 'Saving alert...'
                    : isSubscribedToNotify
                    ? "SUBSCRIBED · WE'LL NOTIFY YOU"
                    : 'NOTIFY ME'}
                </Text>
              </Pressable>

              {notifyFeedback ? (
                <Text style={styles.notifyFeedbackText} testID="product-notify-feedback">
                  {notifyFeedback}
                </Text>
              ) : null}

              {needsSignInForNotify ? (
                <Pressable
                  onPress={() => router.push('/auth/login')}
                  style={styles.signInLinkBtn}
                >
                  <Text style={styles.signInLinkText}>Sign in as Customer to enable alerts →</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <Pressable
              onPress={handleBuyNow}
              testID="product-buy-now-btn"
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.buyNowBtn,
                pressed && styles.btnPressed,
              ]}
            >
              <Ionicons name="flash-outline" size={16} color={BrandPalette.white} />
              <Text style={styles.buyNowText}>
                {t('customer.product.buyNow', 'Buy Now')} · {formatINR(totalPrice)}
              </Text>
            </Pressable>
          )}

          {/* Fresh Batch Delivery Box */}
          <View style={styles.deliveryBox}>
            <Ionicons name="car-outline" size={19} color={BrandPalette.blue} />
            <View style={styles.deliveryCopy}>
              <Text style={styles.deliveryTitle}>
                {isSizeOutOfStock
                  ? t('customer.product.outOfStock', 'Currently out of stock')
                  : t('customer.product.batchReady', 'Fresh released batch ready · Est. delivery by 20 June')}
              </Text>
              <Text style={styles.deliverySub} numberOfLines={2}>
                {t('customer.product.deliveringTo', 'Delivering to {{address}}', {
                  address: selectedAddress,
                })}
              </Text>
            </View>
          </View>

          {/* Manufacturer-Approved Product Information Accordions */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {t('customer.product.productInfo', 'Product information')}
            </Text>
            {infoSections.map((sec) => {
              const isOpen = openSection === sec.key;
              return (
                <View key={sec.key} style={styles.accordionItem}>
                  <Pressable
                    onPress={() => setOpenSection(isOpen ? null : sec.key)}
                    style={styles.accordionHeader}
                  >
                    <Text style={styles.accordionTitle}>{sec.title}</Text>
                    <Ionicons
                      name={isOpen ? 'remove' : 'add'}
                      size={18}
                      color={BrandPalette.blue}
                    />
                  </Pressable>
                  {isOpen && <Text style={styles.accordionBody}>{sec.body}</Text>}
                </View>
              );
            })}
          </View>

          <View style={styles.cautionRow}>
            <Ionicons name="shield-checkmark-outline" size={16} color={BrandPalette.emeraldDeep} />
            <Text style={styles.cautionText}>
              {t(
                'customer.product.cautionText',
                'Only manufacturer-supplied, approved product information is shown.'
              )}
            </Text>
          </View>
        </View>
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  imageBox: {
    height: 294,
    position: 'relative',
    backgroundColor: 'rgba(255, 252, 246, 0.34)',
    overflow: 'hidden',
  },
  studioHeroWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  studioBackdropImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.2,
  },
  studioJarStage: {
    transform: [{ scale: 1.18 }, { translateY: -6 }],
  },
  heroImg: {
    width: '100%',
    height: '100%',
  },
  counterPill: {
    position: 'absolute',
    left: 16,
    bottom: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  counterText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.darkText,
  },
  heartBtn: {
    position: 'absolute',
    right: 14,
    top: 14,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
  },
  thumbStripOverlay: {
    position: 'absolute',
    right: 16,
    bottom: 22,
    flexDirection: 'row',
    gap: 8,
  },
  thumbItem: {
    width: 42,
    height: 42,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    backgroundColor: BrandPalette.white,
  },
  thumbItemActive: {
    borderColor: BrandPalette.emerald,
    borderWidth: 2,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  creamSheet: {
    marginTop: -10,
    marginHorizontal: 10,
    borderRadius: 26,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 28,
    minHeight: 520,
    ...Shadows.elevated,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 32,
    color: BrandPalette.darkText,
  },
  ratingBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  starScore: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.darkText,
  },
  starReviews: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  badgesRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bestsellerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.purple,
  },
  bestsellerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.white,
  },
  spicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
  },
  spicePillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.blueDark,
  },
  maker: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
    marginTop: 6,
  },
  description: {
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: BrandPalette.darkText,
    marginTop: 10,
  },
  sizeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  sizeHeading: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.darkText,
  },
  stockLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.emeraldDeep,
  },
  stockLabelOut: {
    color: BrandPalette.dangerDark,
  },
  sizeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sizeCard: {
    flex: 1,
    minHeight: 58,
    borderRadius: 14,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 2,
  },
  sizeCardActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blueDark,
    ...Shadows.card,
  },
  sizeCardSold: {
    opacity: 0.45,
  },
  sizeWeight: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.darkText,
  },
  sizeWeightActive: {
    color: BrandPalette.white,
  },
  sizePrice: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  sizePriceActive: {
    color: BrandPalette.warmCream,
    fontFamily: Fonts.sansBold,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 18,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    paddingHorizontal: 6,
    gap: 6,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: BrandPalette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  qtyBtnDisabled: {
    opacity: 0.4,
  },
  qtyValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 15,
    color: BrandPalette.darkText,
    minWidth: 22,
    textAlign: 'center',
  },
  addToCartBtn: {
    flex: 1,
    height: 48,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    ...Shadows.card,
  },
  addToCartBtnDisabled: {
    opacity: 0.5,
  },
  addToCartText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: BrandPalette.white,
  },
  outOfStockBanner: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: BrandPalette.danger,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  outOfStockBannerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    letterSpacing: 0.7,
    color: BrandPalette.white,
  },
  outOfStockBannerSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: '#FEE2E2',
    flex: 1,
  },
  notifyBox: {
    marginTop: 12,
    gap: 8,
  },
  notifyMeBtn: {
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.purple,
    borderWidth: 1,
    borderColor: BrandPalette.purpleDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  notifyMeBtnSubscribed: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: BrandPalette.emerald,
  },
  notifyMeBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    letterSpacing: 0.4,
    color: BrandPalette.white,
  },
  notifyMeBtnTextSubscribed: {
    color: BrandPalette.emeraldDeep,
  },
  notifyFeedbackText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
    textAlign: 'center',
  },
  signInLinkBtn: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  signInLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blue,
    textDecorationLine: 'underline',
  },
  buyNowBtn: {
    marginTop: 10,
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.purple,
    borderWidth: 1,
    borderColor: BrandPalette.purpleDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    ...Shadows.card,
  },
  buyNowText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: BrandPalette.white,
  },
  btnPressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.88,
  },
  deliveryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    borderRadius: Radii.lg,
    padding: 13,
    marginTop: 18,
  },
  deliveryCopy: {
    flex: 1,
    gap: 2,
  },
  deliveryTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blueDark,
  },
  deliverySub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: BrandPalette.textSecondary,
  },
  section: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(180, 140, 80, 0.25)',
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: BrandPalette.darkText,
    marginBottom: 8,
  },
  accordionItem: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(180, 140, 80, 0.18)',
  },
  accordionHeader: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accordionTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.darkText,
    flex: 1,
    paddingRight: 8,
  },
  accordionBody: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: BrandPalette.textSecondary,
    paddingBottom: 12,
  },
  cautionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    overflow: 'hidden',
  },
  cautionText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: BrandPalette.emeraldDeep,
  },
});
