import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { getProductImageSource, IMAGES } from '@/data/mock/images';
import { ComboOffer } from '@/data/mock/comboOffers';
import { CustomerProduct } from '@/types';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

interface ComboOfferTileProps {
  offer: ComboOffer;
  products: CustomerProduct[];
  width?: number;
}

export function ComboOfferTile({ offer, products, width = 300 }: ComboOfferTileProps) {
  const addComboToCart = useAppStore((state) => state.addComboToCart);

  return (
    <View style={[styles.card, { width }]}>
      <View style={styles.main}>
        <View style={styles.imageGroup}>
          {offer.items.map((item, index) => {
            const product = products.find((candidate) => candidate.id === item.productId);
            return (
              <Image
                key={item.productId}
                source={getProductImageSource(product?.image || IMAGES.pickleJar)}
                style={[styles.image, { left: index * 24, zIndex: offer.items.length - index }]}
                contentFit="contain"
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
    padding: 12,
    borderWidth: 1,
    borderColor: '#E8DCC2',
    borderRadius: Radii.lg,
    backgroundColor: Colors.white,
    gap: 10,
  },
  main: { flexDirection: 'row', gap: 8 },
  imageGroup: { width: 92, height: 104, position: 'relative', overflow: 'hidden' },
  image: {
    position: 'absolute',
    top: 8,
    width: 56,
    height: 82,
    borderRadius: 8,
    backgroundColor: Colors.cream,
  },
  copy: { flex: 1, gap: 4 },
  badges: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  comboBadge: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: '#FFE082',
    color: Colors.ink,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  savingsBadge: {
    color: Colors.white,
    backgroundColor: '#17652E',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  title: { color: Colors.ink, fontFamily: Fonts.sansBold, fontSize: 13 },
  description: { color: Colors.muted, fontFamily: Fonts.sans, fontSize: 10 },
  itemName: { color: Colors.ink, fontFamily: Fonts.sans, fontSize: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  originalPrice: {
    color: Colors.muted,
    fontFamily: Fonts.sans,
    fontSize: 11,
    textDecorationLine: 'line-through',
  },
  price: { color: '#B42318', fontFamily: Fonts.sansBold, fontSize: 16 },
  addButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: Colors.primaryGreen,
  },
  addButtonText: { color: Colors.white, fontFamily: Fonts.sansBold, fontSize: 11 },
  pressed: { opacity: 0.75 },
});
