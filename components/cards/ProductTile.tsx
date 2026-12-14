import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { BrandPalette, Fonts, Shadows, WebGlassStyle } from '@/constants/theme';
import { getProductImageSource } from '@/data/mock/images';
import { CustomerProduct } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { translateProductName, translateWeight } from '@/lib/i18n';
import { newOutOfStockService } from '@/services/newOutOfStockService';
import { getProductCartItem } from '@/services/newCartStepperRules';

interface ProductTileProps {
  product: CustomerProduct;
  width?: number | `${number}%`;
}

export function ProductTile({ product, width }: ProductTileProps) {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const cart = useAppStore((s) => s.cart);
  const wishlistIds = useAppStore((s) => s.wishlistIds);
  const stockAlertProductIds = useAppStore((s) => s.stockAlertProductIds);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const addToCart = useAppStore((s) => s.addToCart);
  const updateCartQty = useAppStore((s) => s.updateCartQty);
  const addStockAlertProductId = useAppStore((s) => s.addStockAlertProductId);
  const showToast = useAppStore((s) => s.showToast);

  const isWishlisted = wishlistIds.includes(product.id);
  const isSubscribed = stockAlertProductIds.includes(product.id);
  const imageSource = getProductImageSource(product.image);
  const isOutOfStock =
    product.isAvailable === false ||
    product.manualOutOfStock === true ||
    (product.activeBatchStockJars !== undefined && product.activeBatchStockJars <= 0);

  const matchingCartItem = getProductCartItem(cart, product);
  const cartQty = matchingCartItem ? Math.max(0, matchingCartItem.quantity) : 0;

  const stockText = isOutOfStock
    ? language === 'te'
      ? 'స్టాక్ అయిపోయింది'
      : 'OUT OF STOCK'
    : `${product.activeBatchStockJars} ${language === 'te' ? 'జార్లు' : 'JARS'}`;

  const handleNotifyMe = async () => {
    const res = await newOutOfStockService.subscribeNotifyMe(product);
    if (res.requiresAuth) {
      showToast(res.message);
      router.push('/auth/customer-login');
      return;
    }
    if (res.ok) {
      addStockAlertProductId(product.id);
      showToast(res.message);
    } else {
      showToast(res.message);
    }
  };

  return (
    <Pressable
      onPress={() => router.push(`/customer/product/${product.id}`)}
      style={({ pressed }) => [
        styles.card,
        width ? { width } : styles.flexCard,
        WebGlassStyle.card(),
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.imageBox}>
        <Image
          source={imageSource}
          style={styles.image}
          contentFit="cover"
        />
        {(isOutOfStock || product.activeBatchStockJars !== undefined) && (
          <View style={[styles.stockTag, isOutOfStock && styles.stockTagOut]}>
            <Text style={[styles.stockTagText, isOutOfStock && styles.stockTagTextOut]}>
              {stockText}
            </Text>
          </View>
        )}
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          style={styles.heartBtn}
          hitSlop={8}
          accessibilityLabel={
            isWishlisted
              ? `Remove ${product.name} from wishlist`
              : `Add ${product.name} to wishlist`
          }
        >
          <Ionicons
            name={isWishlisted ? 'heart' : 'heart-outline'}
            size={16}
            color={isWishlisted ? BrandPalette.danger : BrandPalette.darkText}
          />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {translateProductName(product.name, language)}
        </Text>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={11} color="#D97706" />
          <Text style={styles.ratingText} numberOfLines={1}>
            {product.rating.toFixed(1)} · {translateWeight(product.weightLabel, language)}
          </Text>
        </View>
        <View style={styles.footer}>
          <Text style={styles.price}>{formatINR(product.price)}</Text>
          {isOutOfStock ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                handleNotifyMe();
              }}
              style={({ pressed }) => [
                styles.notifyPillBtn,
                isSubscribed && styles.notifyPillBtnSubscribed,
                pressed && styles.pressed,
              ]}
              accessibilityLabel={`Notify me when ${product.name} is back in stock`}
            >
              <Ionicons
                name={isSubscribed ? 'checkmark-circle' : 'notifications-outline'}
                size={12}
                color={isSubscribed ? BrandPalette.emeraldDeep : BrandPalette.blueDark}
              />
              <Text
                style={[
                  styles.notifyPillText,
                  isSubscribed && styles.notifyPillTextSubscribed,
                ]}
              >
                {isSubscribed ? 'NOTIFIED' : 'NOTIFY'}
              </Text>
            </Pressable>
          ) : cartQty > 0 ? (
            <View
              style={styles.stepperPill}
              testID={`product-stepper-${product.id}`}
            >
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  if (matchingCartItem) {
                    updateCartQty(product.id, matchingCartItem.sizeLabel, -1);
                  }
                }}
                style={({ pressed }) => [
                  styles.stepperBtn,
                  pressed && styles.stepperBtnPressed,
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Decrease ${product.name} quantity`}
                testID={`product-stepper-minus-${product.id}`}
              >
                <Ionicons name="remove" size={15} color={BrandPalette.emeraldDark} />
              </Pressable>

              <Text
                style={styles.stepperQtyText}
                testID={`product-stepper-qty-${product.id}`}
              >
                {cartQty}
              </Text>

              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  if (matchingCartItem) {
                    updateCartQty(product.id, matchingCartItem.sizeLabel, 1);
                  } else {
                    addToCart(product);
                  }
                }}
                style={({ pressed }) => [
                  styles.stepperBtn,
                  pressed && styles.stepperBtnPressed,
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Increase ${product.name} quantity`}
                testID={`product-stepper-plus-${product.id}`}
              >
                <Ionicons name="add" size={15} color={BrandPalette.emeraldDark} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                addToCart(product);
              }}
              style={({ pressed }) => [
                styles.addBtn,
                pressed && styles.pressed,
              ]}
              accessibilityLabel={`Add ${product.name} to cart`}
              testID={`product-add-btn-${product.id}`}
            >
              <Ionicons name="add" size={14} color={BrandPalette.white} />
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.creamBorder,
    borderRadius: 18,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  flexCard: {
    flex: 1,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  imageBox: {
    height: 132,
    position: 'relative',
    backgroundColor: BrandPalette.warmCream,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  stockTag: {
    position: 'absolute',
    left: 8,
    top: 8,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: BrandPalette.emeraldBorder,
  },
  stockTagOut: {
    backgroundColor: BrandPalette.danger,
    borderColor: '#FCA5A5',
  },
  stockTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
    color: BrandPalette.emeraldDeep,
  },
  stockTagTextOut: {
    color: BrandPalette.white,
  },
  heartBtn: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  body: {
    padding: 11,
    backgroundColor: BrandPalette.white,
  },
  name: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: BrandPalette.darkText,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  ratingText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10.5,
    color: BrandPalette.textMuted,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 9,
    gap: 6,
  },
  price: {
    fontFamily: Fonts.sansBold,
    fontSize: 15.5,
    color: BrandPalette.darkText,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 999,
    backgroundColor: BrandPalette.emerald,
  },
  addBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.white,
  },
  notifyPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    height: 28,
    borderRadius: 14,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.blueBorder,
  },
  notifyPillBtnSubscribed: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: BrandPalette.emeraldBorder,
  },
  notifyPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
    color: BrandPalette.blueDark,
  },
  notifyPillTextSubscribed: {
    color: BrandPalette.emeraldDeep,
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 30,
    minWidth: 76,
    paddingHorizontal: 4,
    borderRadius: 999,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1.2,
    borderColor: BrandPalette.emeraldBorder,
  },
  stepperBtn: {
    width: 24,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
  },
  stepperBtnPressed: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
  },
  stepperQtyText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.darkText,
    minWidth: 18,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
});
