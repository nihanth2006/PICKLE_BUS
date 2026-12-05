import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Radii, Shadows } from '@/constants/theme';
import { getProductImageSource } from '@/data/mock/images';
import { CustomerProduct } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

interface ProductTileProps {
  product: CustomerProduct;
  width?: number | `${number}%`;
}

export function ProductTile({ product, width }: ProductTileProps) {
  const router = useRouter();
  const wishlistIds = useAppStore((s) => s.wishlistIds);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const addToCart = useAppStore((s) => s.addToCart);

  const isWishlisted = wishlistIds.includes(product.id);
  const imageSource = getProductImageSource(product.image);

  return (
    <Pressable
      onPress={() => router.push(`/customer/product/${product.id}`)}
      style={({ pressed }) => [
        styles.card,
        width ? { width } : styles.flexCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.imageBox}>
        <Image
          source={imageSource}
          style={styles.image}
          contentFit={product.image.startsWith('/assets/picklepro/') ? 'contain' : 'cover'}
        />
        <View style={styles.demoTag}>
          <Text style={styles.demoTagText}>DEMO DATA</Text>
        </View>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          style={styles.heartBtn}
          hitSlop={8}
        >
          <Ionicons
            name={isWishlisted ? 'heart' : 'heart-outline'}
            size={16}
            color={isWishlisted ? Colors.chiliRed : Colors.primaryGreen}
          />
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={11} color={Colors.turmericYellow} />
          <Text style={styles.ratingText}>{product.rating.toFixed(1)}</Text>
        </View>
        <Text style={styles.name} numberOfLines={1}>
          {product.name}
        </Text>
        <Text style={styles.weight}>{product.weightLabel}</Text>
        <View style={styles.footer}>
          <Text style={styles.price}>{formatINR(product.price)}</Text>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              addToCart(product);
            }}
            style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}
          >
            <Text style={styles.addBtnText}>ADD</Text>
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    overflow: 'hidden',
    ...Shadows.card,
  },
  flexCard: {
    flex: 1,
  },
  pressed: {
    opacity: 0.88,
  },
  imageBox: {
    height: 150,
    position: 'relative',
    backgroundColor: Colors.creamDark,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  demoTag: {
    position: 'absolute',
    left: 7,
    top: 8,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    backgroundColor: '#FFF9E8',
  },
  demoTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: '#806029',
  },
  heartBtn: {
    position: 'absolute',
    right: 7,
    top: 7,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 10,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#795B22',
  },
  name: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: Colors.ink,
    marginTop: 4,
  },
  weight: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Colors.muted,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  price: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.ink,
  },
  addBtn: {
    height: 28,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: Colors.primaryGreen,
    borderRadius: 8,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: Colors.primaryGreen,
  },
});
