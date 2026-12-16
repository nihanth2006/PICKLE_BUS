import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  Radii,
  Shadows,
  WebGlassStyle,
  ZoneGradients,
} from '@/constants/theme';
import {
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';

const EXPLORE_PALETTE = {
  emerald: '#0E6626',
  emeraldDark: '#0A4B1C',
  blue: BrandPalette.blue,
  darkText: BrandPalette.darkText,
  textMuted: BrandPalette.textMuted,
  lightMint: '#ECFDF5',
  mintBorder: '#D4AF37',
  cream: '#FFFFFF',
  white: '#FFFFFF',
  headerGradient: ['#0E6626', '#0E6626'] as const,
  goldBorder: '#D4AF37',
} as const;
import { HangingRopeCarousel } from '@/components/explore/HangingRopeCarousel';
import {
  orderCatalogToExact56,
  searchCarouselProducts,
} from '@/services/exploreCarouselEngine';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import {
  translateProductName,
  translateSpiceLevel,
  useTranslation,
} from '@/lib/i18n';
import { newOutOfStockService } from '@/services/newOutOfStockService';
import { CustomerProduct } from '@/types';

const PROGRESS_DOT_COUNT = 7;
const EXPLORE_CAROUSEL_BG_URI = '/assets/aistudio/RED_IMAGE_a67616ac.jpg';

export default function CustomerExploreScreen() {
  const params = useLocalSearchParams<{ category?: string; query?: string }>();
  const router = useRouter();
  const { t } = useTranslation();

  const language = useAppStore((s) => s.language);
  const rawProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const savedCarouselIndex = useAppStore((s) => s.exploreCarouselIndex);
  const setSavedCarouselIndex = useAppStore((s) => s.setExploreCarouselIndex);
  const stockAlertProductIds = useAppStore((s) => s.stockAlertProductIds);
  const syncLiveProductAvailability = useAppStore((s) => s.syncLiveProductAvailability);
  const addStockAlertProductId = useAppStore((s) => s.addStockAlertProductId);
  const showToast = useAppStore((s) => s.showToast);

  // Align live Supabase customer_products to the exact 56 canonical pickle varieties
  // while preserving real database IDs, prices, weight variants, descriptions, and FEFO stock.
  const orderedProducts = useMemo(() => {
    const projected = projectCustomerProductAvailability(rawProducts, finishedInventoryLots);
    return orderCatalogToExact56(projected);
  }, [rawProducts, finishedInventoryLots]);

  const totalProducts = orderedProducts.length;
  const safeInitialIndex =
    totalProducts > 0
      ? Math.max(0, Math.min(savedCarouselIndex, totalProducts - 1))
      : 0;

  const [query, setQuery] = useState(typeof params.query === 'string' ? params.query : '');
  const [activeIndex, setActiveIndex] = useState(safeInitialIndex);
  const [isPaused, setIsPaused] = useState(false);
  const [isFocusedZoom, setIsFocusedZoom] = useState(false);
  const [isNavigatingOut, setIsNavigatingOut] = useState(false);

  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryRef = useRef(query);
  queryRef.current = query;

  // Restore saved carousel position, sync live availability from backend, & smoothly resume continuous rotation
  useFocusEffect(
    useCallback(() => {
      setIsNavigatingOut(false);
      if (totalProducts > 0) {
        const clamped = Math.max(0, Math.min(savedCarouselIndex, totalProducts - 1));
        setActiveIndex(clamped);
      }
      if (!queryRef.current.trim()) {
        setIsFocusedZoom(false);
        setIsPaused(false);
      }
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
      return () => {
        if (navTimerRef.current) clearTimeout(navTimerRef.current);
        if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      };
    }, [savedCarouselIndex, totalProducts, syncLiveProductAvailability])
  );

  useEffect(() => {
    if (typeof params.query === 'string' && params.query.trim()) {
      setQuery(params.query.trim());
    }
  }, [params.query]);

  // Handle deep links from Home category shortcuts (e.g. /customer/(tabs)/explore?category=Mango)
  useEffect(() => {
    if (!params.category || totalProducts === 0) return;
    const cat = params.category.toLowerCase();
    const matchedIdx = orderedProducts.findIndex((p) => {
      if (cat === 'spicy' || cat === 'chilli') {
        return (
          p.category.toLowerCase().includes('chilli') ||
          p.name.toLowerCase().includes('chilli') ||
          p.spiceLevel === 'Spicy' ||
          p.spiceLevel === 'Extra spicy'
        );
      }
      if (cat === 'special') {
        return (
          p.rating >= 4.7 ||
          p.category.toLowerCase().includes('special') ||
          p.category.toLowerCase().includes('heritage')
        );
      }
      if (cat === 'under ₹200') return p.price < 200;
      return (
        p.category.toLowerCase() === cat ||
        p.category.toLowerCase().includes(cat) ||
        p.name.toLowerCase().includes(cat)
      );
    });
    if (matchedIdx >= 0) {
      setActiveIndex(matchedIdx);
      setSavedCarouselIndex(matchedIdx);
      setIsFocusedZoom(true);
      setIsPaused(true);
    }
  }, [params.category, orderedProducts, totalProducts, setSavedCarouselIndex]);

  const getDisplayName = useCallback(
    (product: CustomerProduct) => translateProductName(product.name, language),
    [language]
  );

  // Live partial, case-insensitive search across all 56 varieties
  const searchResult = useMemo(
    () =>
      searchCarouselProducts(orderedProducts, query, (name) =>
        translateProductName(name, language)
      ),
    [orderedProducts, query, language]
  );

  // When search finds a matching pickle, pause carousel, smoothly center & highlight that jar
  useEffect(() => {
    if (!searchResult.hasQuery) {
      setIsFocusedZoom(false);
      setIsPaused(false);
      return;
    }
    if (searchResult.bestIndex !== null) {
      setIsPaused(true);
      setIsFocusedZoom(true);
      setActiveIndex(searchResult.bestIndex);
      setSavedCarouselIndex(searchResult.bestIndex);
    } else {
      setIsPaused(true);
      setIsFocusedZoom(false);
    }
  }, [searchResult.hasQuery, searchResult.bestIndex, setSavedCarouselIndex]);

  const handleActiveIndexChange = useCallback(
    (idx: number) => {
      setActiveIndex(idx);
      setSavedCarouselIndex(idx);
    },
    [setSavedCarouselIndex]
  );

  const handleUserInteractStart = useCallback(() => {
    if (resumeTimerRef.current) {
      clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    setIsFocusedZoom(false);
    setIsPaused(false);
  }, []);

  const handleSelectJar = useCallback(
    (index: number) => {
      if (resumeTimerRef.current) {
        clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
      setActiveIndex(index);
      setSavedCarouselIndex(index);
      setIsPaused(true);
      setIsFocusedZoom(true);
    },
    [setSavedCarouselIndex]
  );

  const handleOpenProduct = useCallback(
    (product: CustomerProduct) => {
      if (isNavigatingOut) return;
      const idx = orderedProducts.findIndex((p) => p.id === product.id);
      if (idx >= 0) {
        setActiveIndex(idx);
        setSavedCarouselIndex(idx);
      }
      setIsPaused(true);
      setIsFocusedZoom(true);
      setIsNavigatingOut(true);

      if (navTimerRef.current) clearTimeout(navTimerRef.current);
      // Brief smooth zoom-forward transition before opening the exact Product Details screen
      navTimerRef.current = setTimeout(() => {
        router.push(`/customer/product/${product.id}` as any);
      }, 170);
    },
    [isNavigatingOut, orderedProducts, router, setSavedCarouselIndex]
  );

  const activeProduct = orderedProducts[activeIndex] ?? orderedProducts[0];
  const activeDisplayName = activeProduct ? getDisplayName(activeProduct) : '';
  const isActiveOutOfStock = Boolean(
    activeProduct &&
      (activeProduct.isAvailable === false || activeProduct.manualOutOfStock === true)
  );
  const isActiveSubscribed = Boolean(
    activeProduct && stockAlertProductIds.includes(activeProduct.id)
  );

  const handleNotifyActiveProduct = useCallback(async () => {
    if (!activeProduct) return;
    const res = await newOutOfStockService.subscribeNotifyMe(activeProduct);
    if (res.requiresAuth) {
      showToast(res.message);
      router.push('/auth/login');
      return;
    }
    if (res.ok) {
      addStockAlertProductId(activeProduct.id);
    }
    showToast(res.message);
  }, [activeProduct, addStockAlertProductId, router, showToast]);

  const activeDotIndex =
    totalProducts > 0
      ? Math.min(
          PROGRESS_DOT_COUNT - 1,
          Math.floor((activeIndex / totalProducts) * PROGRESS_DOT_COUNT)
        )
      : 0;

  return (
    <NewCustomerThemeCanvas variant="explore">
      {/* Brand Header: MA INTI PACHALLU + Notifications + Live Cart Count (Seamless Emerald Header) */}
      <TopBar showCart />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        {/* TOP SECTION — SEAMLESS EMERALD HEADER */}
        <LinearGradient
          colors={EXPLORE_PALETTE.headerGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.emeraldTopZone}
        >
          <View style={styles.headerBlock}>
            <Text style={styles.heroHeading} testID="explore-hero-heading">
              {t('customer.explore.heroHeading', 'Explore Our 56 Pickle Varieties')}
            </Text>
          </View>

          <View style={styles.searchWrap}>
            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder={t(
                'customer.explore.searchPlaceholder',
                'Search pickles (e.g. Chicken, Mango, Gongura...)'
              )}
            />

            {searchResult.hasQuery && searchResult.matches.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.matchStrip}
              >
                {searchResult.matches.slice(0, 8).map(({ product, index }) => {
                  const isCurrent = index === activeIndex;
                  return (
                    <Pressable
                      key={product.id}
                      onPress={() => handleSelectJar(index)}
                      style={[
                        styles.matchChip,
                        isCurrent && styles.matchChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.matchChipText,
                          isCurrent && styles.matchChipTextActive,
                        ]}
                        numberOfLines={1}
                      >
                        {getDisplayName(product)}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {!searchResult.noMatch && (
            <Text style={styles.swipeSubtitle}>
              {t(
                'customer.explore.swipeHint',
                'Swipe to rotate and discover your favorite pickles'
              )}
            </Text>
          )}
        </LinearGradient>

        {/* MIDDLE SECTION — RED PICKLE JAR CAROUSEL STAGE (100% PRESERVED ORIGINAL RED BACKGROUND) */}
        {searchResult.noMatch ? (
          <View
            style={[styles.noMatchCard, WebGlassStyle.elevated(24)]}
            testID="explore-no-products"
          >
            <View style={styles.noMatchIconWrap}>
              <Ionicons name="search-outline" size={28} color={EXPLORE_PALETTE.emerald} />
            </View>
            <Text style={styles.noMatchTitle}>
              {t('customer.explore.noProductsFound', 'No Products Found')}
            </Text>
            <Text style={styles.noMatchDesc}>
              {t(
                'customer.explore.noProductsDesc',
                'No pickle variety matched your search. Try Chicken, Mango, Gongura, Garlic, or Lemon.'
              )}
            </Text>
            <Pressable
              onPress={() => setQuery('')}
              style={({ pressed }) => [
                styles.clearSearchBtn,
                pressed && styles.btnPressed,
              ]}
              testID="explore-clear-search-btn"
            >
              <Text style={styles.clearSearchText}>
                {t('customer.explore.clearSearch', 'Clear search')}
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.carouselStageZone} testID="explore-carousel-stage">
              <Image
                source={{ uri: EXPLORE_CAROUSEL_BG_URI }}
                style={styles.carouselStageBgImage}
                contentFit="cover"
                pointerEvents="none"
                accessibilityIgnoresInvertColors
              />
              <HangingRopeCarousel
                products={orderedProducts}
                activeIndex={activeIndex}
                isPaused={isPaused}
                isFocusedZoom={isFocusedZoom}
                getDisplayName={getDisplayName}
                onActiveIndexChange={handleActiveIndexChange}
                onSelectJar={handleSelectJar}
                onOpenProduct={handleOpenProduct}
                onUserInteractStart={handleUserInteractStart}
                previousLabel={t('customer.explore.previousJar', 'Previous pickle')}
                nextLabel={t('customer.explore.nextJar', 'Next pickle')}
              />
            </View>

            {/* SELECTED PICKLE DETAILS & CTA — FROSTED WHITE CARD */}
            {activeProduct && (
              <View
                style={[styles.selectedPanel, WebGlassStyle.elevated(24)]}
                testID="explore-selected-panel"
              >
                <View style={styles.positionRow}>
                  <View style={styles.positionBadge}>
                    <Text style={styles.positionText} testID="explore-position-indicator">
                      {t('customer.explore.positionOf', '{{current}} of {{total}}', {
                        current: activeIndex + 1,
                        total: totalProducts,
                      })}
                    </Text>
                  </View>

                  <View style={styles.ratingRow}>
                    <Ionicons name="star" size={13} color="#D97706" />
                    <Text style={styles.ratingText}>
                      {activeProduct.rating.toFixed(1)} (
                      {t('customer.product.reviewsCount', '{{count}} reviews', {
                        count: activeProduct.reviewsCount,
                      })}
                      )
                    </Text>
                  </View>
                </View>

                <Text
                  style={styles.selectedTitle}
                  numberOfLines={1}
                  testID="explore-selected-name"
                >
                  {activeDisplayName}
                </Text>

                {isActiveOutOfStock && (
                  <View style={styles.outOfStockPill} testID="explore-out-of-stock-badge">
                    <Ionicons name="ban-outline" size={12} color="#FFFFFF" />
                    <Text style={styles.outOfStockPillText}>OUT OF STOCK</Text>
                  </View>
                )}

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    {translateSpiceLevel(t, activeProduct.spiceLevel)}
                  </Text>
                  <View style={styles.metaDot} />
                  <Text style={styles.metaPrice}>
                    {formatINR(activeProduct.price)} · {activeProduct.weightLabel}
                  </Text>
                </View>

                <View style={styles.ctaRow}>
                  {isActiveOutOfStock && (
                    <Pressable
                      onPress={handleNotifyActiveProduct}
                      testID="explore-notify-me-btn"
                      accessibilityRole="button"
                      accessibilityLabel={`Notify me when ${activeDisplayName} is available`}
                      style={({ pressed }) => [
                        styles.notifyMeBtn,
                        isActiveSubscribed && styles.notifyMeBtnSubscribed,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Ionicons
                        name={isActiveSubscribed ? 'checkmark-circle' : 'notifications-outline'}
                        size={16}
                        color={isActiveSubscribed ? EXPLORE_PALETTE.emerald : EXPLORE_PALETTE.white}
                      />
                      <Text
                        style={[
                          styles.notifyMeText,
                          isActiveSubscribed && styles.notifyMeTextSubscribed,
                        ]}
                      >
                        {isActiveSubscribed ? 'SUBSCRIBED' : 'NOTIFY ME'}
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={() => handleOpenProduct(activeProduct)}
                    testID="explore-view-details-btn"
                    accessibilityRole="button"
                    accessibilityLabel={`${t('customer.explore.viewDetails', 'View Details')} ${activeDisplayName}`}
                    style={({ pressed }) => [
                      styles.viewDetailsBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.viewDetailsText}>
                      {t('customer.explore.viewDetails', 'View Details')}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={EXPLORE_PALETTE.white} />
                  </Pressable>

                  {isPaused && !query.trim() && (
                    <Pressable
                      onPress={() => {
                        setIsFocusedZoom(false);
                        setIsPaused(false);
                      }}
                      testID="explore-resume-btn"
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        'customer.explore.resumeRotation',
                        'Resume'
                      )}
                      style={({ pressed }) => [
                        styles.resumeBtn,
                        pressed && styles.btnPressed,
                      ]}
                    >
                      <Ionicons name="play" size={14} color={EXPLORE_PALETTE.emerald} />
                    </Pressable>
                  )}
                </View>

                <View style={styles.footerHintRow}>
                  <Ionicons
                    name="hand-left-outline"
                    size={13}
                    color={EXPLORE_PALETTE.textMuted}
                  />
                  <Text style={styles.footerHintText}>
                    {t(
                      'customer.explore.swipeFooterHint',
                      'Swipe Left / Right to Explore All 56 Pickles'
                    )}
                  </Text>
                </View>

                <View style={styles.dotsRow}>
                  {Array.from({ length: PROGRESS_DOT_COUNT }).map((_, i) => (
                    <View
                      key={`dot-${i}`}
                      style={[
                        styles.progressDot,
                        i === activeDotIndex && styles.progressDotActive,
                      ]}
                    />
                  ))}
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: 136,
    flexGrow: 1,
  },
  emeraldTopZone: {
    backgroundColor: '#0E6626',
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    borderBottomWidth: 1.5,
    borderBottomColor: '#D4AF37',
    borderLeftWidth: 1,
    borderLeftColor: '#D4AF37',
    borderRightWidth: 1,
    borderRightColor: '#D4AF37',
  },
  headerBlock: {
    paddingHorizontal: 22,
    paddingTop: 10,
    alignItems: 'center',
  },
  heroHeading: {
    fontFamily: Fonts.serif,
    fontSize: 25,
    lineHeight: 30,
    textAlign: 'center',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  searchWrap: {
    paddingHorizontal: 18,
    marginTop: 6,
  },
  matchStrip: {
    gap: 8,
    paddingBottom: 4,
    paddingTop: 4,
  },
  matchChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  matchChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  matchChipText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: '#FFFFFF',
    maxWidth: 140,
  },
  matchChipTextActive: {
    fontFamily: Fonts.sansBold,
    color: EXPLORE_PALETTE.emeraldDark,
  },
  swipeSubtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.88)',
    textAlign: 'center',
    paddingHorizontal: 28,
    marginTop: 2,
  },
  carouselStageZone: {
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 24,
    backgroundColor: '#450A0A',
    borderWidth: 1,
    borderColor: 'rgba(185, 28, 28, 0.55)',
    paddingVertical: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  carouselStageBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  selectedPanel: {
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  positionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 4,
  },
  positionBadge: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  positionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: EXPLORE_PALETTE.emeraldDark,
    letterSpacing: 0.3,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: EXPLORE_PALETTE.textMuted,
  },
  selectedTitle: {
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 29,
    color: EXPLORE_PALETTE.darkText,
    textAlign: 'center',
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 4,
    marginBottom: 14,
  },
  metaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: EXPLORE_PALETTE.emerald,
  },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
  },
  metaPrice: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: EXPLORE_PALETTE.darkText,
  },
  outOfStockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  outOfStockPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: '#FFFFFF',
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  notifyMeBtn: {
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 18,
  },
  notifyMeBtnSubscribed: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  notifyMeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    letterSpacing: 0.4,
    color: '#FFFFFF',
  },
  notifyMeTextSubscribed: {
    color: EXPLORE_PALETTE.emeraldDark,
  },
  viewDetailsBtn: {
    minWidth: 196,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: EXPLORE_PALETTE.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
    ...Shadows.card,
  },
  viewDetailsText: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  resumeBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: {
    transform: [{ scale: 0.96 }],
    opacity: 0.9,
  },
  footerHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 2,
  },
  footerHintText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: EXPLORE_PALETTE.textMuted,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  progressDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
  },
  progressDotActive: {
    width: 18,
    borderRadius: 3,
    backgroundColor: EXPLORE_PALETTE.emerald,
  },
  noMatchCard: {
    marginHorizontal: 18,
    marginTop: 22,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingVertical: 30,
    paddingHorizontal: 22,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  noMatchIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  noMatchTitle: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: EXPLORE_PALETTE.darkText,
    textAlign: 'center',
  },
  noMatchDesc: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    lineHeight: 19,
    color: EXPLORE_PALETTE.textMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  clearSearchBtn: {
    paddingHorizontal: 22,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: EXPLORE_PALETTE.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearSearchText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
});
