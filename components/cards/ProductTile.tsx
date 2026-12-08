import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
import { getProductImageSource } from '@/data/mock/images';
import { CustomerProduct } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { translateProductName, translateWeight } from '@/lib/i18n';

interface ProductTileProps {
  product: CustomerProduct;
  width?: number | `${number}%`;
}

export function ProductTile({ product, width }: ProductTileProps) {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const wishlistIds = useAppStore((s) => s.wishlistIds);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const addToCart = useAppStore((s) => s.addToCart);

  const isWishlisted = wishlistIds.includes(product.id);
  const imageSource = getProductImageSource(product.image);
  const isOutOfStock =
    product.activeBatchStockJars !== undefined && product.activeBatchStockJars <= 0;

  const stockText = isOutOfStock
    ? language === 'te'
      ? 'స్టాక్ అయిపోయింది'
      : 'OUT OF STOCK'
    : `${product.activeBatchStockJars} ${language === 'te' ? 'జార్లు' : 'JARS'}`;

  return (
    <Pressable
      onPress={() => router.push(`/customer/product/${product.id}`)}
      style={({ pressed }) => [
        styles.card,
        width ? { width } : styles.flexCard,
        WebGlassStyle.card(22),
        pressed && styles.pressed,
      ]}
    >
      <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.24} />

      <View style={styles.imageBox}>
        <Image
          source={imageSource}
          style={styles.image}
          contentFit={imageSource.uri.startsWith('/assets/picklepro/') ? 'cover' : 'cover'}
        />
        {(isOutOfStock || product.activeBatchStockJars !== undefined) && (
          <View style={styles.stockTag}>
            <Text style={styles.stockTagText}>{stockText}</Text>
          </View>
        )}
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          style={[styles.heartBtn, WebGlassStyle.input(14)]}
          hitSlop={8}
        >
          <Ionicons
            name={isWishlisted ? 'heart' : 'heart-outline'}
            size={16}
            color={isWishlisted ? '#FF6B6B' : Burgundy.cream}
          />
        </Pressable>
      </View>

      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {translateProductName(product.name, language)}
        </Text>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={11} color={Burgundy.gold} />
          <Text style={styles.ratingText}>
            {product.rating.toFixed(1)} · {translateWeight(product.weightLabel, language)}
          </Text>
        </View>
        <View style={styles.footer}>
          <Text style={styles.price}>{formatINR(product.price)}</Text>
          <Pressable
            disabled={isOutOfStock}
            onPress={(e) => {
              e.stopPropagation();
              if (!isOutOfStock) addToCart(product);
            }}
            style={({ pressed }) => [
              styles.cartCircleBtn,
              isOutOfStock && styles.cartCircleDisabled,
              pressed && styles.pressed,
            ]}
            accessibilityLabel={isOutOfStock ? 'Sold out' : `Add ${product.name} to cart`}
          >
            <Ionicons
              name={isOutOfStock ? 'ban-outline' : 'cart-outline'}
              size={16}
              color={isOutOfStock ? Burgundy.creamMuted : Burgundy.creamBtnText}
            />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#160303',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.36,
    shadowRadius: 16,
    elevation: 5,
  },
  flexCard: {
    flex: 1,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  imageBox: {
    height: 132,
    position: 'relative',
    backgroundColor: Burgundy.wineDeep,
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
    backgroundColor: 'rgba(42, 8, 7, 0.64)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  stockTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: Burgundy.goldLight,
  },
  heartBtn: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(42, 8, 7, 0.44)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 236, 214, 0.34)',
  },
  body: {
    padding: 11,
  },
  name: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: Burgundy.cream,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  ratingText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: Burgundy.creamSoft,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  price: {
    fontFamily: Fonts.sansBold,
    fontSize: 16,
    color: Burgundy.cream,
  },
  cartCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Burgundy.creamBtnBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  cartCircleDisabled: {
    backgroundColor: 'rgba(255, 243, 223, 0.14)',
    borderColor: 'rgba(255, 243, 223, 0.22)',
    shadowOpacity: 0,
  },
});
