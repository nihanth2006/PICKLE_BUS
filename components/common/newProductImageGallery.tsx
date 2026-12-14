import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette, Fonts, Radii, Shadows } from '@/constants/theme';
import { CustomerProduct, ProductImageRecord } from '@/types';
import { getProductImageSource, IMAGES } from '@/data/mock/images';
import { HangingPickleJar } from '@/components/explore/HangingPickleJar';
import { supabase } from '@/lib/supabase';
import {
  buildProductGallerySlides,
  calculateNextIndex,
  calculatePrevIndex,
  formatGalleryCounter,
  GallerySlide,
} from '@/services/newProductImageGalleryService';

interface NewProductImageGalleryProps {
  product: CustomerProduct;
  displayName: string;
  isWishlisted: boolean;
  onToggleWishlist: () => void;
  language?: string;
  overrideImages?: ProductImageRecord[];
  onIndexChange?: (index: number) => void;
}

export function NewProductImageGallery({
  product,
  displayName,
  isWishlisted,
  onToggleWishlist,
  language,
  overrideImages,
  onIndexChange,
}: NewProductImageGalleryProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [supabaseImages, setSupabaseImages] = useState<ProductImageRecord[]>([]);
  const [failedImageUris, setFailedImageUris] = useState<Record<string, boolean>>({});
  const [containerWidth, setContainerWidth] = useState<number>(() => {
    const screenWidth = Dimensions.get('window').width;
    return Math.min(screenWidth, 500);
  });

  // Fetch live images from Supabase product_images for this specific product
  useEffect(() => {
    let isMounted = true;
    async function loadProductImages() {
      if (!supabase || !product?.id) return;
      try {
        const { data, error } = await supabase
          .from('product_images')
          .select('*')
          .eq('product_id', product.id)
          .order('sort_order', { ascending: true });

        if (!error && data && data.length > 0 && isMounted) {
          const mapped: ProductImageRecord[] = data.map((r: any) => ({
            id: r.id,
            productId: r.product_id,
            imageUrl: r.image_url,
            label: r.label ?? 'Product view',
            sortOrder: Number(r.sort_order ?? 0),
            isPrimary: Boolean(r.is_primary),
          }));
          setSupabaseImages(mapped);
        }
      } catch {
        // Fallback to product.galleryImages or mock
      }
    }

    loadProductImages();
    return () => {
      isMounted = false;
    };
  }, [product?.id]);

  // Reset index when product changes
  useEffect(() => {
    setCurrentIndex(0);
    onIndexChange?.(0);
  }, [product?.id, onIndexChange]);

  // Build slides strictly for current product
  const slides: GallerySlide[] = useMemo(() => {
    return buildProductGallerySlides(product, overrideImages || supabaseImages);
  }, [product, overrideImages, supabaseImages]);

  const totalSlides = slides.length;

  // Animation values for smooth 60fps gesture tracking and transition
  const baseOffsetAnim = useRef(new Animated.Value(0)).current;
  const dragAnim = useRef(new Animated.Value(0)).current;
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  const containerWidthRef = useRef(containerWidth);
  containerWidthRef.current = containerWidth;
  const totalSlidesRef = useRef(totalSlides);
  totalSlidesRef.current = totalSlides;

  // Combined translation for track
  const trackTranslateX = useRef(Animated.add(baseOffsetAnim, dragAnim)).current;

  // Animate directly to a specific slide index
  const goToSlide = useCallback(
    (targetIndex: number, animated = true) => {
      const clampedIndex = Math.max(0, Math.min(targetIndex, totalSlidesRef.current - 1));
      const width = containerWidthRef.current;
      const targetOffset = -clampedIndex * width;

      if (!animated) {
        baseOffsetAnim.setValue(targetOffset);
        dragAnim.setValue(0);
        setCurrentIndex(clampedIndex);
        onIndexChange?.(clampedIndex);
        return;
      }

      // Smooth cubic ease transition
      Animated.parallel([
        Animated.timing(baseOffsetAnim, {
          toValue: targetOffset,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web' ? true : false,
        }),
        Animated.timing(dragAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web' ? true : false,
        }),
      ]).start(() => {
        setCurrentIndex(clampedIndex);
        onIndexChange?.(clampedIndex);
      });
    },
    [baseOffsetAnim, dragAnim, onIndexChange]
  );

  // Sync baseOffsetAnim whenever containerWidth or currentIndex changes externally
  useEffect(() => {
    baseOffsetAnim.setValue(-currentIndex * containerWidth);
    dragAnim.setValue(0);
  }, [containerWidth, currentIndex, baseOffsetAnim, dragAnim]);

  const handleNext = useCallback(() => {
    if (totalSlides <= 1) return;
    const nextIdx = calculateNextIndex(currentIndexRef.current, totalSlidesRef.current);
    if (nextIdx !== currentIndexRef.current) {
      goToSlide(nextIdx);
    } else {
      // Loop or bounce back
      goToSlide(0);
    }
  }, [totalSlides, goToSlide]);

  const handlePrev = useCallback(() => {
    if (totalSlides <= 1) return;
    const prevIdx = calculatePrevIndex(currentIndexRef.current, totalSlidesRef.current);
    if (prevIdx !== currentIndexRef.current) {
      goToSlide(prevIdx);
    }
  }, [totalSlides, goToSlide]);

  // PanResponder for smooth horizontal drag and swipe gesture handling
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (totalSlidesRef.current <= 1) return false;
          const absDx = Math.abs(gestureState.dx);
          const absDy = Math.abs(gestureState.dy);
          // Only claim horizontal gestures; let vertical scrolling proceed unhindered
          return absDx > absDy * 1.2 && absDx > 8;
        },
        onPanResponderGrant: () => {
          dragAnim.stopAnimation();
        },
        onPanResponderMove: (_, gestureState) => {
          if (totalSlidesRef.current <= 1) return;
          const curr = currentIndexRef.current;
          const max = totalSlidesRef.current - 1;
          let dx = gestureState.dx;

          // Apply gentle rubber-band resistance at boundaries
          if (curr === 0 && dx > 0) {
            dx = dx * 0.28;
          } else if (curr === max && dx < 0) {
            dx = dx * 0.28;
          }

          dragAnim.setValue(dx);
        },
        onPanResponderRelease: (_, gestureState) => {
          if (totalSlidesRef.current <= 1) {
            Animated.spring(dragAnim, {
              toValue: 0,
              useNativeDriver: Platform.OS !== 'web' ? true : false,
            }).start();
            return;
          }

          const dx = gestureState.dx;
          const vx = gestureState.vx;
          const width = containerWidthRef.current;
          const threshold = width * 0.18; // 18% width threshold
          const isFlick = Math.abs(vx) > 0.25;
          const curr = currentIndexRef.current;
          const max = totalSlidesRef.current - 1;

          // Right to Left swipe (negative dx) -> Next
          if ((dx < -threshold || (isFlick && vx < -0.2)) && curr < max) {
            goToSlide(curr + 1);
          }
          // Left to Right swipe (positive dx) -> Prev
          else if ((dx > threshold || (isFlick && vx > 0.2)) && curr > 0) {
            goToSlide(curr - 1);
          }
          // Rebound back to current index
          else {
            Animated.spring(dragAnim, {
              toValue: 0,
              friction: 8,
              tension: 60,
              useNativeDriver: Platform.OS !== 'web' ? true : false,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragAnim, {
            toValue: 0,
            friction: 8,
            tension: 60,
            useNativeDriver: Platform.OS !== 'web' ? true : false,
          }).start();
        },
      }),
    [dragAnim, goToSlide]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && Math.abs(width - containerWidth) > 2) {
      setContainerWidth(width);
    }
  };

  const handleImageError = (uri: string) => {
    setFailedImageUris((prev) => ({ ...prev, [uri]: true }));
  };

  return (
    <View
      style={[
        styles.galleryBox,
        Platform.OS === 'web' && ({ touchAction: 'pan-y' } as any),
      ]}
      onLayout={handleLayout}
      {...panResponder.panHandlers}
      testID="product-image-gallery"
    >
      {/* Sliding Images Track */}
      <Animated.View
        style={[
          styles.slidesTrack,
          {
            width: containerWidth * totalSlides,
            transform: [{ translateX: trackTranslateX }],
          },
        ]}
      >
        {slides.map((slide, idx) => {
          const isFailed = failedImageUris[slide.uri];
          const displayUri = isFailed ? IMAGES.spices : slide.uri;

          return (
            <View
              key={slide.id}
              style={[styles.slidePane, { width: containerWidth }]}
              testID={`gallery-slide-${idx}`}
            >
              {slide.isStudioJar ? (
                <View style={styles.studioHeroWrap}>
                  <Image
                    source={getProductImageSource(IMAGES.spices)}
                    style={styles.studioBackdropImg}
                    contentFit="cover"
                  />
                  <LinearGradient
                    pointerEvents="none"
                    colors={[
                      'rgba(16, 185, 129, 0.88)',
                      'rgba(37, 99, 235, 0.82)',
                      'rgba(124, 58, 237, 0.86)',
                    ]}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.studioJarStage}>
                    <HangingPickleJar
                      product={product}
                      displayName={displayName}
                      positionNumber={1}
                      totalCount={56}
                      isCenter
                      isHighlighted
                      showHook={false}
                      onPress={handleNext}
                    />
                  </View>
                </View>
              ) : (
                <View style={styles.photoWrap}>
                  <Image
                    source={getProductImageSource(displayUri)}
                    style={styles.heroImg}
                    contentFit="cover"
                    onError={() => handleImageError(slide.uri)}
                  />
                </View>
              )}
            </View>
          );
        })}
      </Animated.View>

      {/* Subtle Bottom Scrim for Readability */}
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(15, 23, 42, 0.08)', 'rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.36)']}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Interactive Web Chevron Navigation Controls (Visible on Web) */}
      {totalSlides > 1 && Platform.OS === 'web' && (
        <>
          {currentIndex > 0 && (
            <Pressable
              onPress={handlePrev}
              style={[styles.chevronBtn, styles.chevronLeft]}
              accessibilityRole="button"
              accessibilityLabel="Previous product image"
              testID="gallery-prev-btn"
            >
              <Ionicons name="chevron-back" size={18} color={BrandPalette.darkText} />
            </Pressable>
          )}
          {currentIndex < totalSlides - 1 && (
            <Pressable
              onPress={handleNext}
              style={[styles.chevronBtn, styles.chevronRight]}
              accessibilityRole="button"
              accessibilityLabel="Next product image"
              testID="gallery-next-btn"
            >
              <Ionicons name="chevron-forward" size={18} color={BrandPalette.darkText} />
            </Pressable>
          )}
        </>
      )}

      {/* Image Counter Pill on bottom-left: "1 / 2", "2 / 2" */}
      <Pressable
        onPress={handleNext}
        style={styles.counterPill}
        testID="gallery-counter-pill"
        accessibilityRole="button"
        accessibilityLabel={`Image ${currentIndex + 1} of ${totalSlides}`}
      >
        <Text style={styles.counterText}>
          {formatGalleryCounter(currentIndex, totalSlides)}
        </Text>
      </Pressable>

      {/* Wishlist Heart Button on top-right */}
      <Pressable
        onPress={onToggleWishlist}
        style={styles.heartBtn}
        testID="product-wishlist-btn"
        accessibilityRole="button"
        accessibilityLabel={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
      >
        <Ionicons
          name={isWishlisted ? 'heart' : 'heart-outline'}
          size={20}
          color={isWishlisted ? '#EF4444' : BrandPalette.darkText}
        />
      </Pressable>

      {/* Thumbnails Strip on bottom-right */}
      {totalSlides > 1 && (
        <View style={styles.thumbStripOverlay}>
          {slides.map((slide, idx) => {
            const isActive = idx === currentIndex;
            return (
              <Pressable
                key={slide.id}
                onPress={() => goToSlide(idx)}
                style={[styles.thumbItem, isActive && styles.thumbItemActive]}
                testID={`gallery-thumb-${idx}`}
                accessibilityRole="button"
                accessibilityLabel={`View image ${idx + 1}`}
              >
                <Image
                  source={getProductImageSource(failedImageUris[slide.uri] ? IMAGES.spices : slide.uri)}
                  style={styles.thumbImg}
                  contentFit="cover"
                  onError={() => handleImageError(slide.uri)}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  galleryBox: {
    height: 294,
    position: 'relative',
    backgroundColor: 'rgba(255, 252, 246, 0.34)',
    overflow: 'hidden',
  },
  slidesTrack: {
    height: '100%',
    flexDirection: 'row',
  },
  slidePane: {
    height: '100%',
    overflow: 'hidden',
    position: 'relative',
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
  photoWrap: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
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
    zIndex: 10,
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
    zIndex: 10,
    ...Shadows.card,
  },
  thumbStripOverlay: {
    position: 'absolute',
    right: 16,
    bottom: 22,
    flexDirection: 'row',
    gap: 8,
    zIndex: 10,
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
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 2px 8px rgba(16, 185, 129, 0.45)',
        } as any)
      : {}),
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  chevronBtn: {
    position: 'absolute',
    top: '46%',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9,
    ...Shadows.card,
  },
  chevronLeft: {
    left: 10,
  },
  chevronRight: {
    right: 10,
  },
});
