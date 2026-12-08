import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
import { getProductImageSource, IMAGES } from '@/data/mock/images';
import { ComboOffer } from '@/data/mock/comboOffers';
import { CustomerProduct } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';

interface ComboOfferTileProps {
  offer: ComboOffer;
  products: CustomerProduct[];
  width?: number;
}

export function ComboOfferTile({ offer, products, width = 300 }: ComboOfferTileProps) {
  const addComboToCart = useAppStore((state) => state.addComboToCart);

  return (
    <View style={[styles.card, { width }, WebGlassStyle.card(22)]}>
      <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />

      <View style={styles.main}>
        <View style={styles.imageGroup}>
          {offer.items.map((item, index) => {
            const product = products.find((candidate) => candidate.id === item.productId);
            return (
              <Image
                key={item.productId}
                source={getProductImageSource(product?.image || IMAGES.pickleJar)}
                style={[styles.image, { left: index * 24, zIndex: offer.items.length - index }]}
                contentFit="cover"
              />
            );
          })}
        </View>

        <View style={styles.copy}>
          <View style={styles.badges}>
            <Text style={styles.comboBadge}>Combo Pack</Text>
            <Text style={styles.savingsBadge}>Save {offer.savingsPercent}%</Text>
          </View>
          <Text style={styles.title}>{offer.title}</Text>
          <Text style={styles.description}>{offer.description}</Text>
          {offer.items.map((item) => (
            <Text key={item.productId} style={styles.itemName} numberOfLines={1}>
              ✓ {item.name} (250 g)
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.priceGroup}>
          <Text style={styles.originalPrice}>{formatINR(offer.originalPrice)}</Text>
          <Text style={styles.price}>{formatINR(offer.offerPrice)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add ${offer.title} to cart`}
          onPress={() => addComboToCart(offer, products)}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
        >
          <Text style={styles.addButtonText}>Add to cart</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: 20,
    backgroundColor: Burgundy.glass,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#160303',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.36,
    shadowRadius: 16,
    elevation: 5,
  },
  main: { flexDirection: 'row', gap: 10 },
  imageGroup: { width: 92, height: 104, position: 'relative', overflow: 'hidden' },
  image: {
    position: 'absolute',
    top: 8,
    width: 56,
    height: 82,
    borderRadius: 10,
    backgroundColor: Burgundy.wineDeep,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
  },
  copy: { flex: 1, gap: 4 },
  badges: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  comboBadge: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: Burgundy.amberBg,
    borderWidth: 1,
    borderColor: Burgundy.amberBorder,
    color: Burgundy.goldLight,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  savingsBadge: {
    color: Burgundy.mintText,
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: Burgundy.mintBorder,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  title: { color: Burgundy.cream, fontFamily: Fonts.serif, fontSize: 15 },
  description: { color: Burgundy.creamSoft, fontFamily: Fonts.sans, fontSize: 10 },
  itemName: { color: Burgundy.cream, fontFamily: Fonts.sans, fontSize: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  priceGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  originalPrice: {
    color: Burgundy.creamMuted,
    fontFamily: Fonts.sans,
    fontSize: 11,
    textDecorationLine: 'line-through',
  },
  price: { color: Burgundy.goldLight, fontFamily: Fonts.sansBold, fontSize: 16 },
  addButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Burgundy.creamBtnBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24,
    shadowRadius: 4,
    elevation: 2,
  },
  addButtonText: { color: Burgundy.creamBtnText, fontFamily: Fonts.sansBold, fontSize: 11 },
  pressed: { opacity: 0.8 },
});
