import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { getProductImageSource } from '@/data/mock/images';
import { IMAGES } from '@/data/mock/pickleData';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

const CATEGORY_INGREDIENT_IMAGE: Record<string, string> = {
  Mango: IMAGES.mango,
  Lemon: IMAGES.lemon,
  Gongura: IMAGES.market,
  Chilli: IMAGES.chilli,
  Amla: IMAGES.spices,
  Tomato: IMAGES.tomato,
};

export default function CustomerProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const rawProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const products = useMemo(
    () => projectCustomerProductAvailability(rawProducts, finishedInventoryLots),
    [rawProducts, finishedInventoryLots]
  );
  const wishlistIds = useAppStore((s) => s.wishlistIds);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const toggleWishlist = useAppStore((s) => s.toggleWishlist);
  const addToCart = useAppStore((s) => s.addToCart);

  const product = id ? products.find((p) => p.id === id) : products[0];

  const [selectedSize, setSelectedSize] = useState(
    product?.sizes[1]?.label ?? product?.sizes[0]?.label ?? product?.weightLabel ?? '500 g'
  );
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [openSection, setOpenSection] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setSelectedSize(
        product.sizes[1]?.label ?? product.sizes[0]?.label ?? product.weightLabel
      );
      setGalleryIndex(0);
      setOpenSection(null);
    }
  }, [product?.id]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    if (product.galleryImages && product.galleryImages.length > 0) {
      return product.galleryImages.map((img) => ({
        uri: img.imageUrl,
        label: img.label,
      }));
    }
    const ingredientImg = CATEGORY_INGREDIENT_IMAGE[product.category] ?? IMAGES.spices;
    return [
      { uri: product.image, label: 'Product jar' },
      { uri: ingredientImg, label: 'Key ingredient' },
      { uri: IMAGES.spices, label: 'Whole spices' },
    ];
  }, [product]);

  if (!product) {
    return (
      <BurgundyCanvas>
        <TopBar title="Product details" showBack showCart />
        <EmptyState
          icon="leaf-outline"
          title="Pickle not found"
          description="This product is no longer available in the demo catalogue."
          actionLabel="Browse pickles"
          onAction={() => router.replace('/customer/(tabs)/explore')}
        />
      </BurgundyCanvas>
    );
  }

  const currentOption =
    product.sizes.find((s) => s.label === selectedSize) ?? {
      label: product.weightLabel,
      price: product.price,
    };
  const sizeStockCount = product.sizeStockMap?.[currentOption.label];
  const isSizeOutOfStock = sizeStockCount !== undefined && sizeStockCount <= 0;
  const isWishlisted = wishlistIds.includes(product.id);
  const activeImage = galleryImages[galleryIndex]?.uri ?? product.image;

  const infoSections = [
    { key: 'ingredients', title: 'Ingredients supplied by manufacturer', body: product.ingredients },
    {
      key: 'storage',
      title: 'Storage & shelf life',
      body: `${product.storage}${product.shelfLifeInfo ? `\nShelf life: ${product.shelfLifeInfo}` : ''}`,
    },
    { key: 'allergens', title: 'Allergen information', body: product.allergens },
    {
      key: 'traceability',
      title: 'Manufacturer & traceability',
      body: `${product.maker}\nFSSAI: ${product.fssai}\n${product.traceability}`,
    },
  ];

  return (
    <BurgundyCanvas>
      <TopBar title="Product details" showBack showCart />
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        <View style={styles.imageBox}>
          <Image source={getProductImageSource(activeImage)} style={styles.heroImg} contentFit="cover" />
          <Pressable
            onPress={() => setGalleryIndex((prev) => (prev + 1) % galleryImages.length)}
            style={styles.counterPill}
          >
            <Text style={styles.counterText}>
              {galleryIndex + 1} / {galleryImages.length}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => toggleWishlist(product.id)}
            style={styles.heartBtn}
          >
            <Ionicons
              name={isWishlisted ? 'heart' : 'heart-outline'}
              size={20}
              color={isWishlisted ? '#FF6B6B' : Burgundy.cream}
            />
          </Pressable>
        </View>

        <View style={styles.thumbStrip}>
          {galleryImages.map((img, idx) => {
            const active = idx === galleryIndex;
            return (
              <Pressable
                key={img.label}
                onPress={() => setGalleryIndex(idx)}
                style={[styles.thumbItem, active && styles.thumbItemActive]}
              >
                <Image source={getProductImageSource(img.uri)} style={styles.thumbImg} contentFit="cover" />
              </Pressable>
            );
          })}
        </View>

        <View style={styles.body}>
          <View style={styles.starRow}>
            <Ionicons name="star" size={14} color={Burgundy.gold} />
            <Text style={styles.starText}>
              {product.rating.toFixed(1)} · {product.reviewsCount} reviews
            </Text>
          </View>

          <Text style={styles.title}>{product.name}</Text>
          <Text style={styles.maker}>{product.maker}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatINR(currentOption.price)}</Text>
            <Text style={styles.demoNote}>Authentic small-batch jar</Text>
          </View>

          <Text style={styles.sizeHeading}>
            Choose jar size
            {sizeStockCount !== undefined
              ? ` · ${isSizeOutOfStock ? 'Out of stock' : `${sizeStockCount} jars available`}`
              : ''}
          </Text>
          <View style={styles.sizeRow}>
            {product.sizes.map((sz) => {
              const active = sz.label === selectedSize;
              const stockForSz = product.sizeStockMap?.[sz.label];
              return (
                <Pressable
                  key={sz.label}
                  onPress={() => setSelectedSize(sz.label)}
                  style={[styles.sizeBtn, active && styles.sizeBtnActive]}
                >
                  <Text style={[styles.sizeText, active && styles.sizeTextActive]}>
                    {sz.label}
                    {stockForSz !== undefined ? (stockForSz > 0 ? ` (${stockForSz})` : ' (Sold)') : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.deliveryBox, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="car-outline" size={20} color={Burgundy.goldLight} />
            <View style={styles.deliveryCopy}>
              <Text style={styles.deliveryTitle}>
                {isSizeOutOfStock ? 'Currently out of stock' : 'Fresh released batch ready · Est. delivery by 20 June'}
              </Text>
              <Text style={styles.deliverySub} numberOfLines={2}>
                Delivering to {selectedAddress}
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>A bold regional classic</Text>
            <Text style={styles.sectionBody}>{product.description}</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Product information</Text>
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
                      color={Burgundy.goldLight}
                    />
                  </Pressable>
                  {isOpen && <Text style={styles.accordionBody}>{sec.body}</Text>}
                </View>
              );
            })}
          </View>

          <View style={styles.cautionRow}>
            <Ionicons name="shield-checkmark-outline" size={16} color={Burgundy.mintText} />
            <Text style={styles.cautionText}>
              Only manufacturer-supplied, approved product information is shown.
            </Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.stickyFooter, { paddingBottom: Math.max(insets.bottom, 12) }, WebGlassStyle.capsule(26)]}>
        <FrostedBackdrop intensity={36} variant="capsule" highlightOpacity={0.2} />
        <View style={styles.stickyFooterInner}>
          <Pressable
            onPress={() => toggleWishlist(product.id)}
            style={styles.wishBtn}
          >
            <Ionicons
              name={isWishlisted ? 'heart' : 'heart-outline'}
              size={20}
              color={isWishlisted ? '#FF6B6B' : Burgundy.cream}
            />
          </Pressable>
          <View style={styles.buyBtnWrap}>
          <Button
            title={
              isSizeOutOfStock
                ? 'Out of stock'
                : `Add to cart · ${formatINR(currentOption.price)}`
            }
            disabled={isSizeOutOfStock}
            fullWidth
              onPress={() => {
                if (isSizeOutOfStock) return;
                addToCart(product, currentOption.label, currentOption.price);
                router.push('/customer/cart');
              }}
            />
          </View>
        </View>
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  imageBox: { height: 270, position: 'relative', backgroundColor: Burgundy.wineDeep },
  heroImg: { width: '100%', height: '100%' },
  counterPill: {
    position: 'absolute',
    left: 16,
    bottom: 12,
    backgroundColor: 'rgba(42, 8, 7, 0.84)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  counterText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.cream },
  heartBtn: {
    position: 'absolute',
    right: 14,
    top: 14,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(42, 8, 7, 0.68)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbStrip: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  thumbItem: {
    width: 54,
    height: 54,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.wineDeep,
  },
  thumbItemActive: {
    borderColor: Burgundy.gold,
    borderWidth: 2,
  },
  thumbImg: { width: '100%', height: '100%' },
  body: { paddingHorizontal: 20, paddingTop: 14 },
  starRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  starText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 27, color: Burgundy.cream, marginTop: 8 },
  maker: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 3 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginVertical: 14 },
  price: { fontFamily: Fonts.serif, fontSize: 26, color: Burgundy.cream },
  demoNote: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  sizeHeading: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginBottom: 8 },
  sizeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sizeBtn: {
    minWidth: 78,
    height: 42,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  sizeBtnActive: {
    borderWidth: 1.5,
    borderColor: Burgundy.goldLight,
    backgroundColor: Burgundy.chilliRed,
  },
  sizeText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  sizeTextActive: { fontFamily: Fonts.sansBold, color: '#FFFFFF' },
  deliveryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 13,
    marginVertical: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  deliveryCopy: { flex: 1, gap: 2 },
  deliveryTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  deliverySub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  section: {
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorder,
  },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream, marginBottom: 8 },
  sectionBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 19, color: Burgundy.creamSoft },
  accordionItem: { borderTopWidth: 1, borderTopColor: Burgundy.glassBorder },
  accordionHeader: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accordionTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  accordionBody: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Burgundy.creamSoft,
    paddingBottom: 12,
  },
  cautionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  cautionText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.mintText },
  stickyFooter: {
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
  stickyFooterInner: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  wishBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyBtnWrap: { flex: 1 },
});
