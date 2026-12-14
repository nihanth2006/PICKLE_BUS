import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Shadows } from '@/constants/theme';
import {
  computeJarLayout,
  computeRopeSegments,
  getActiveCarouselIndex,
  getVisibleJarSlots,
  normalizeCarouselPosition,
  shortestTargetPosition,
} from '@/services/exploreCarouselEngine';
import { CustomerProduct } from '@/types';
import {
  HangingPickleJar,
  JAR_BASE_HEIGHT,
  JAR_BASE_WIDTH,
} from './HangingPickleJar';

interface HangingRopeCarouselProps {
  products: CustomerProduct[];
  activeIndex: number;
  isPaused: boolean;
  isFocusedZoom: boolean;
  getDisplayName: (product: CustomerProduct) => string;
  onActiveIndexChange: (index: number) => void;
  onSelectJar: (index: number) => void;
  onOpenProduct: (product: CustomerProduct) => void;
  onUserInteractStart?: () => void;
  previousLabel?: string;
  nextLabel?: string;
}

const STAGE_HEIGHT = 278;
const ROPE_TOP_Y = 20;
const ROPE_SAG_PX = 36;
const DRAG_PIXELS_PER_ITEM = 112;
/** Calm, premium continuous rotation speed (~0.24 items/sec => ~4.2s per pickle jar) */
const AUTO_ROTATE_SPEED = 0.24;

export function HangingRopeCarousel({
  products,
  activeIndex,
  isPaused,
  isFocusedZoom,
  getDisplayName,
  onActiveIndexChange,
  onSelectJar,
  onOpenProduct,
  onUserInteractStart,
  previousLabel = 'Previous pickle',
  nextLabel = 'Next pickle',
}: HangingRopeCarouselProps) {
  const total = products.length;
  const [stageWidth, setStageWidth] = useState(390);

  // Physics simulation state held in refs for 60fps requestAnimationFrame updates
  const positionRef = useRef<number>(activeIndex);
  const targetPosRef = useRef<number | null>(null);
  const velocityRef = useRef<number>(0);
  const swingVelRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const dragStartPosRef = useRef<number>(activeIndex);
  const lastDragTranslationRef = useRef<number>(0);
  const lastReportedIndexRef = useRef<number>(activeIndex);
  const isPausedRef = useRef<boolean>(isPaused);
  const totalRef = useRef<number>(total);
  const timeRef = useRef<number>(0);

  const [renderFrame, setRenderFrame] = useState(() => ({
    position: activeIndex,
    timeSec: 0,
    velocitySwingDeg: 0,
  }));

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    totalRef.current = total;
  }, [total]);

  // Smoothly rotate carousel when parent jumps to a specific index (e.g. search result or restore)
  useEffect(() => {
    if (total <= 0) return;
    const currentActive = getActiveCarouselIndex(positionRef.current, total);
    if (activeIndex !== currentActive && !isDraggingRef.current) {
      targetPosRef.current = shortestTargetPosition(positionRef.current, activeIndex, total);
      lastReportedIndexRef.current = activeIndex;
    }
  }, [activeIndex, total]);

  // Main continuous rotation + spring targeting + gravity pendulum physics loop
  useEffect(() => {
    if (total <= 0) return;
    let rafId = 0;
    let prevTs = 0;

    const tick = (ts: number) => {
      if (prevTs === 0) prevTs = ts;
      const dt = Math.min(0.05, Math.max(0.004, (ts - prevTs) / 1000));
      prevTs = ts;
      timeRef.current += dt;

      const prevPos = positionRef.current;

      if (!isDraggingRef.current) {
        if (targetPosRef.current !== null) {
          const diff = targetPosRef.current - positionRef.current;
          if (Math.abs(diff) < 0.008) {
            positionRef.current = normalizeCarouselPosition(targetPosRef.current, totalRef.current);
            targetPosRef.current = null;
            velocityRef.current *= 0.65;
          } else {
            // Smooth spring-like ease toward target jar
            const step = diff * Math.min(1, dt * 8.2);
            positionRef.current += step;
            velocityRef.current = step / dt;
          }
        } else if (!isPausedRef.current) {
          // Continuous slow horizontal rotation
          positionRef.current = normalizeCarouselPosition(
            positionRef.current + AUTO_ROTATE_SPEED * dt,
            totalRef.current
          );
          velocityRef.current = AUTO_ROTATE_SPEED;
        } else {
          velocityRef.current *= Math.pow(0.08, dt);
        }
      }

      const instVel = (positionRef.current - prevPos) / dt;
      // Smoothly damp pendulum inertia swing from horizontal motion
      const desiredSwing = Math.max(-13.5, Math.min(13.5, -instVel * 4.4));
      swingVelRef.current += (desiredSwing - swingVelRef.current) * Math.min(1, dt * 7.5);

      const newIdx = getActiveCarouselIndex(positionRef.current, totalRef.current);
      if (newIdx !== lastReportedIndexRef.current && targetPosRef.current === null) {
        lastReportedIndexRef.current = newIdx;
        onActiveIndexChange(newIdx);
      }

      setRenderFrame({
        position: positionRef.current,
        timeSec: timeRef.current,
        velocitySwingDeg: swingVelRef.current,
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [total, onActiveIndexChange]);

  const stepBy = useCallback(
    (deltaSteps: number) => {
      if (total <= 0) return;
      onUserInteractStart?.();
      const base =
        targetPosRef.current !== null
          ? Math.round(targetPosRef.current)
          : getActiveCarouselIndex(positionRef.current, total);
      const nextIdx = normalizeCarouselPosition(base + deltaSteps, total);
      targetPosRef.current = shortestTargetPosition(positionRef.current, nextIdx, total);
      lastReportedIndexRef.current = nextIdx;
      onActiveIndexChange(nextIdx);
    },
    [total, onActiveIndexChange, onUserInteractStart]
  );

  // Keyboard support on web (ArrowLeft / ArrowRight)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepBy]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-10, 10])
        .failOffsetY([-22, 22])
        .onBegin(() => {
          isDraggingRef.current = true;
          targetPosRef.current = null;
          dragStartPosRef.current = positionRef.current;
          lastDragTranslationRef.current = 0;
          onUserInteractStart?.();
        })
        .onUpdate((event) => {
          if (total <= 0) return;
          const nextPos = normalizeCarouselPosition(
            dragStartPosRef.current - event.translationX / DRAG_PIXELS_PER_ITEM,
            total
          );
          const dx = event.translationX - lastDragTranslationRef.current;
          lastDragTranslationRef.current = event.translationX;
          velocityRef.current = -dx / 16;
          positionRef.current = nextPos;
          const idx = getActiveCarouselIndex(nextPos, total);
          if (idx !== lastReportedIndexRef.current) {
            lastReportedIndexRef.current = idx;
            onActiveIndexChange(idx);
          }
        })
        .onEnd((event) => {
          isDraggingRef.current = false;
          if (total <= 0) return;
          // Project slight swipe inertia so quick flicks advance 1-2 jars cleanly
          const flingOffset = Math.max(
            -2.4,
            Math.min(2.4, -event.velocityX / 780)
          );
          const snappedIdx = getActiveCarouselIndex(
            positionRef.current + flingOffset,
            total
          );
          targetPosRef.current = shortestTargetPosition(
            positionRef.current,
            snappedIdx,
            total
          );
          lastReportedIndexRef.current = snappedIdx;
          onActiveIndexChange(snappedIdx);
        })
        .onFinalize(() => {
          isDraggingRef.current = false;
        }),
    [total, onActiveIndexChange, onUserInteractStart]
  );

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 120) setStageWidth(w);
  }, []);

  const ropeSegments = useMemo(
    () => computeRopeSegments(stageWidth, ROPE_TOP_Y, ROPE_SAG_PX, 30),
    [stageWidth]
  );

  const visibleSlots = useMemo(
    () => getVisibleJarSlots(renderFrame.position, total, 3.15),
    [renderFrame.position, total]
  );

  // Braided rope texture offset moves in exact lockstep with carousel horizontal rotation
  const ropeTexturePhase = ((renderFrame.position * 48) % 14 + 14) % 14;

  const handleJarPress = useCallback(
    (slotIndex: number, isCenterSlot: boolean) => {
      const product = products[slotIndex];
      if (!product) return;

      if (isCenterSlot && isFocusedZoom) {
        onOpenProduct(product);
        return;
      }

      // Bring jar to center, pause rotation, and highlight/zoom forward
      targetPosRef.current = shortestTargetPosition(positionRef.current, slotIndex, total);
      lastReportedIndexRef.current = slotIndex;
      onSelectJar(slotIndex);
    },
    [products, total, isFocusedZoom, onSelectJar, onOpenProduct]
  );

  return (
    <View
      style={styles.stage}
      onLayout={handleLayout}
      testID="hanging-rope-carousel"
    >
      <GestureDetector gesture={panGesture}>
        <View style={styles.gestureArea}>
          {/* 1. Continuous Thick Braided Hanging Rope (curved catenary moving with jars) */}
          <View style={styles.ropeLayer} pointerEvents="none">
            {ropeSegments.map((seg, i) => (
              <View
                key={`rope-${i}`}
                style={[
                  styles.ropeSegment,
                  {
                    width: seg.length,
                    left: seg.x - seg.length / 2,
                    top: seg.y - 6,
                    transform: [{ rotate: `${seg.angleDeg}deg` }],
                  },
                ]}
              >
                <LinearGradient
                  colors={['#43230C', '#A97338', '#E2B676', '#8B5724', '#381B09']}
                  locations={[0, 0.24, 0.46, 0.78, 1]}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                {/* Moving diagonal hemp twist strands synchronized with carousel position */}
                <View
                  style={[
                    styles.ropeTwistStripe,
                    { left: ((i * 7 - ropeTexturePhase) % 14 + 14) % 14 - 4 },
                  ]}
                />
                <View
                  style={[
                    styles.ropeTwistStripe,
                    { left: ((i * 7 + 7 - ropeTexturePhase) % 14 + 14) % 14 - 4 },
                  ]}
                />
              </View>
            ))}
          </View>

          {/* 2. Soft elliptical floor glow under center jar */}
          <View pointerEvents="none" style={styles.centerStageGlowWrap}>
            <LinearGradient
              colors={[
                'rgba(246, 186, 62, 0.28)',
                'rgba(218, 44, 28, 0.14)',
                'rgba(0, 0, 0, 0)',
              ]}
              style={styles.centerStageGlow}
            />
          </View>

          {/* 3. Lazy-Windowed 3D Hanging Pickle Jars (sorted back-to-front) */}
          {visibleSlots.map((slot) => {
            const product = products[slot.index];
            if (!product) return null;

            const ambientSwingDeg =
              Math.sin(renderFrame.timeSec * 1.45 + slot.index * 0.92) *
              (slot.absDelta < 0.5 ? 1.8 : 2.6);

            const layout = computeJarLayout({
              delta: slot.delta,
              stageWidth,
              ropeTopY: ROPE_TOP_Y,
              sagPx: ROPE_SAG_PX,
              ambientSwingDeg,
              velocitySwingDeg: renderFrame.velocitySwingDeg * (0.75 + layoutScaleWeight(slot.absDelta)),
              isFocusedZoom,
            });

            const halfH = JAR_BASE_HEIGHT / 2;

            return (
              <View
                key={product.id}
                style={[
                  styles.jarSlot,
                  {
                    left: layout.centerX - JAR_BASE_WIDTH / 2,
                    top: layout.hookTopY - 10,
                    zIndex: slot.zIndex + (layout.isCenter && isFocusedZoom ? 30 : 0),
                    opacity: isFocusedZoom && !layout.isCenter ? layout.opacity * 0.78 : layout.opacity,
                    // Pivot rotation from top hook anchor point so jar swings naturally by gravity!
                    transform: [
                      { perspective: 900 },
                      { translateY: -halfH },
                      { rotateZ: `${layout.swingDeg.toFixed(2)}deg` },
                      { translateY: halfH },
                      { rotateY: `${layout.rotateYDeg.toFixed(1)}deg` },
                      { scale: layout.scale },
                    ],
                  },
                ]}
              >
                <HangingPickleJar
                  product={product}
                  displayName={getDisplayName(product)}
                  positionNumber={slot.index + 1}
                  totalCount={total}
                  isCenter={layout.isCenter}
                  isHighlighted={layout.isCenter && isFocusedZoom}
                  onPress={() => handleJarPress(slot.index, layout.isCenter)}
                  testID={`jar-item-${slot.index}`}
                />
              </View>
            );
          })}

          {/* 4. Subtle curved rotational orbit arc beneath the center jar */}
          <View pointerEvents="none" style={styles.orbitArcWrap}>
            <View style={styles.orbitArcCurve} />
            <View style={styles.orbitLeftArrow}>
              <Ionicons name="chevron-back" size={14} color="rgba(255, 255, 255, 0.8)" />
            </View>
            <View style={styles.orbitRightArrow}>
              <Ionicons name="chevron-forward" size={14} color="rgba(255, 255, 255, 0.8)" />
            </View>
          </View>
        </View>
      </GestureDetector>

      {/* Accessible Left / Right Step Buttons flanking the hanging carousel */}
      <Pressable
        onPress={() => stepBy(-1)}
        testID="carousel-prev-btn"
        accessibilityRole="button"
        accessibilityLabel={previousLabel}
        style={({ pressed }) => [
          styles.navBtn,
          styles.navBtnLeft,
          pressed && styles.navBtnPressed,
        ]}
      >
        <Ionicons name="chevron-back" size={18} color={BrandPalette.blue} />
      </Pressable>

      <Pressable
        onPress={() => stepBy(1)}
        testID="carousel-next-btn"
        accessibilityRole="button"
        accessibilityLabel={nextLabel}
        style={({ pressed }) => [
          styles.navBtn,
          styles.navBtnRight,
          pressed && styles.navBtnPressed,
        ]}
      >
        <Ionicons name="chevron-forward" size={18} color={BrandPalette.blue} />
      </Pressable>
    </View>
  );
}

function layoutScaleWeight(absDelta: number): number {
  return Math.max(0.2, 0.55 - absDelta * 0.12);
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    height: STAGE_HEIGHT,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-start',
  },
  gestureArea: {
    flex: 1,
    position: 'relative',
  },
  ropeLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 110,
    zIndex: 8,
  },
  ropeSegment: {
    position: 'absolute',
    height: 11,
    borderRadius: 6,
    overflow: 'hidden',
    borderTopWidth: 0.7,
    borderTopColor: 'rgba(255, 232, 184, 0.45)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(24, 9, 3, 0.72)',
    shadowColor: '#0E0201',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.58,
    shadowRadius: 5,
    elevation: 5,
  },
  ropeTwistStripe: {
    position: 'absolute',
    top: -3,
    width: 3.5,
    height: 18,
    backgroundColor: 'rgba(54, 26, 8, 0.52)',
    transform: [{ rotate: '28deg' }],
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 224, 166, 0.34)',
  },
  centerStageGlowWrap: {
    position: 'absolute',
    bottom: 8,
    left: '50%',
    marginLeft: -120,
    width: 240,
    height: 76,
    zIndex: 1,
  },
  centerStageGlow: {
    width: '100%',
    height: '100%',
    borderRadius: 120,
  },
  jarSlot: {
    position: 'absolute',
    width: JAR_BASE_WIDTH,
    height: JAR_BASE_HEIGHT,
  },
  orbitArcWrap: {
    position: 'absolute',
    bottom: 6,
    left: '50%',
    marginLeft: -116,
    width: 232,
    height: 36,
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 5,
  },
  orbitArcCurve: {
    width: 212,
    height: 28,
    borderBottomWidth: 1.5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.38)',
    borderBottomLeftRadius: 106,
    borderBottomRightRadius: 106,
  },
  orbitLeftArrow: {
    position: 'absolute',
    left: 2,
    bottom: 12,
  },
  orbitRightArrow: {
    position: 'absolute',
    right: 2,
    bottom: 12,
  },
  navBtn: {
    position: 'absolute',
    top: 118,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 160,
    ...Shadows.card,
  },
  navBtnLeft: {
    left: 8,
  },
  navBtnRight: {
    right: 8,
  },
  navBtnPressed: {
    transform: [{ scale: 0.92 }],
    backgroundColor: BrandPalette.blueSoft,
  },
});
