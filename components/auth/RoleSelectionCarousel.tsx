import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { RoleCarouselCard } from './RoleCarouselCard';
import {
  AUTO_SLIDE_INTERVAL_MS,
  ROLE_CAROUSEL_SPRING,
  ROLE_SLIDES,
  computeCoverFlowCardTransform,
  computeNextAutoSlidePosition,
  computePaginationDotMetrics,
  computeRoleCardDimensions,
  computeShortestTargetPosition,
  normalizeRoleIndex,
  resolveSwipeSnapPosition,
  shortestCircularDelta,
  type RoleSlideDefinition,
  type RoleSlideId,
} from '@/services/roleCarouselEngine';

interface RoleSelectionCarouselProps {
  initialIndex?: number;
  paused?: boolean;
  maxStageWidth?: number;
  maxStageHeight?: number;
  onSelectRoleContinue: (roleId: RoleSlideId) => void;
  onActiveRoleChange?: (roleId: RoleSlideId, index: number) => void;
}

interface AnimatedRoleSlideProps {
  slide: RoleSlideDefinition;
  index: number;
  total: number;
  progress: SharedValue<number>;
  stageWidth: number;
  cardWidth: number;
  cardHeight: number;
  isActive: boolean;
  isRearCard: boolean;
  onActivate: () => void;
  onContinue: () => void;
}

const AnimatedRoleSlide = React.memo(function AnimatedRoleSlide({
  slide,
  index,
  total,
  progress,
  stageWidth,
  cardWidth,
  cardHeight,
  isActive,
  isRearCard,
  onActivate,
  onContinue,
}: AnimatedRoleSlideProps) {
  const animatedCardStyle = useAnimatedStyle(() => {
    const t = computeCoverFlowCardTransform({
      index,
      position: progress.value,
      total,
      stageWidth,
      cardWidth,
    });

    return {
      opacity: t.opacity,
      zIndex: t.zIndex,
      elevation: t.isActive ? 16 : t.opacity > 0.1 ? 6 : 0,
      transform: [
        { perspective: 1000 },
        { translateX: t.translateX },
        { translateY: t.translateY },
        { rotateY: `${t.rotateYDeg}deg` },
        { scale: t.scale },
      ],
    };
  }, [index, total, stageWidth, cardWidth]);

  return (
    <Animated.View
      pointerEvents={isRearCard ? 'none' : 'auto'}
      style={[
        styles.cardSlot,
        {
          width: cardWidth,
          height: cardHeight,
        },
        animatedCardStyle,
      ]}
      testID={`role-slide-slot-${slide.id}`}
    >
      <RoleCarouselCard
        slide={slide}
        width={cardWidth}
        height={cardHeight}
        isActive={isActive}
        onActivate={onActivate}
        onContinue={onContinue}
      />
    </Animated.View>
  );
});

interface AnimatedPaginationDotProps {
  dotIndex: number;
  total: number;
  progress: SharedValue<number>;
  selected: boolean;
  label: string;
  onPress: () => void;
}

const AnimatedPaginationDot = React.memo(function AnimatedPaginationDot({
  dotIndex,
  total,
  progress,
  selected,
  label,
  onPress,
}: AnimatedPaginationDotProps) {
  const animatedDotStyle = useAnimatedStyle(() => {
    const { width, activeRatio } = computePaginationDotMetrics(
      dotIndex,
      progress.value,
      total
    );

    return {
      width,
      backgroundColor: interpolateColor(
        activeRatio,
        [0, 1],
        ['rgba(255, 255, 255, 0.42)', '#FFF3C4']
      ),
      shadowOpacity: activeRatio * 0.85,
    };
  }, [dotIndex, total]);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      testID={`role-dot-${dotIndex}`}
    >
      <Animated.View style={[styles.dotPill, animatedDotStyle]} />
    </Pressable>
  );
});

export function RoleSelectionCarousel({
  initialIndex = 0,
  paused = false,
  maxStageWidth,
  maxStageHeight,
  onSelectRoleContinue,
  onActiveRoleChange,
}: RoleSelectionCarouselProps) {
  const { width: windowWidth } = useWindowDimensions();
  const stageWidth =
    typeof maxStageWidth === 'number'
      ? Math.max(268, maxStageWidth)
      : Math.min(windowWidth, 430);
  const { cardWidth, cardHeight, stageHeight } = useMemo(
    () => computeRoleCardDimensions(stageWidth, maxStageHeight),
    [stageWidth, maxStageHeight]
  );

  const total = ROLE_SLIDES.length;
  const startIdx = normalizeRoleIndex(initialIndex, total);

  // Shared UI-thread position drives real sideways travel of all 4 mounted cards
  const progress = useSharedValue<number>(startIdx);
  const targetProgressRef = useRef<number>(startIdx);
  const dragStartProgressRef = useRef<number>(startIdx);

  const [activeIndex, setActiveIndex] = useState<number>(startIdx);
  const [isScreenFocused, setIsScreenFocused] = useState<boolean>(true);
  const [isAppActive, setIsAppActive] = useState<boolean>(true);
  const [isInteracting, setIsInteracting] = useState<boolean>(false);
  const [interactionTick, setInteractionTick] = useState<number>(0);

  const activeSlide = ROLE_SLIDES[activeIndex];

  useEffect(() => {
    onActiveRoleChange?.(activeSlide.id, activeIndex);
  }, [activeIndex, activeSlide.id, onActiveRoleChange]);

  // Pause auto-slide when screen loses navigation focus
  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      return () => {
        setIsScreenFocused(false);
      };
    }, [])
  );

  // Pause auto-slide when app goes to background or browser tab is hidden
  useEffect(() => {
    const appSub = AppState.addEventListener('change', (state) => {
      setIsAppActive(state === 'active');
    });

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const handleVisibility = () => {
        setIsAppActive(document.visibilityState === 'visible');
      };
      document.addEventListener('visibilitychange', handleVisibility);
      return () => {
        appSub.remove();
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }

    return () => {
      appSub.remove();
    };
  }, []);

  const springToProgress = useCallback(
    (nextContinuous: number, releaseVelocityCardsPerSec?: number) => {
      targetProgressRef.current = nextContinuous;
      const nextIdx = normalizeRoleIndex(Math.round(nextContinuous), total);
      setActiveIndex(nextIdx);

      progress.value = withSpring(nextContinuous, {
        ...ROLE_CAROUSEL_SPRING,
        ...(typeof releaseVelocityCardsPerSec === 'number'
          ? { velocity: releaseVelocityCardsPerSec }
          : {}),
      });
    },
    [progress, total]
  );

  const goToIndex = useCallback(
    (targetIdx: number) => {
      const normalized = normalizeRoleIndex(targetIdx, total);
      const nextContinuous = computeShortestTargetPosition(
        targetProgressRef.current,
        normalized,
        total
      );
      springToProgress(nextContinuous);
      setInteractionTick((t) => t + 1);
    },
    [springToProgress, total]
  );

  const stepRelative = useCallback(
    (delta: -1 | 1) => {
      const nextContinuous = Math.round(targetProgressRef.current) + delta;
      springToProgress(nextContinuous);
      setInteractionTick((t) => t + 1);
    },
    [springToProgress]
  );

  // Automatic forward sliding every 4 seconds (pauses on touch/drag, modal, or blur)
  const shouldAutoSlide =
    isScreenFocused && isAppActive && !isInteracting && !paused;

  useEffect(() => {
    if (!shouldAutoSlide) return;

    const timer = setInterval(() => {
      const nextForward = computeNextAutoSlidePosition(targetProgressRef.current);
      springToProgress(nextForward);
    }, AUTO_SLIDE_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [shouldAutoSlide, interactionTick, springToProgress]);

  // Keyboard Left / Right arrow support on web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepRelative(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepRelative(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [paused, stepRelative]);

  // Real physical horizontal finger-swipe & drag gesture (iOS, Android & Web)
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-8, 8])
        .failOffsetY([-24, 24])
        .onTouchesDown(() => {
          setIsInteracting(true);
        })
        .onStart(() => {
          cancelAnimation(progress);
          setIsInteracting(true);
          dragStartProgressRef.current = progress.value;
        })
        .onUpdate((evt) => {
          const dragPerCard = Math.max(170, cardWidth * 0.78);
          const nextPos = dragStartProgressRef.current - evt.translationX / dragPerCard;
          progress.value = nextPos;
          const liveIdx = normalizeRoleIndex(Math.round(nextPos), total);
          setActiveIndex((prev) => (prev === liveIdx ? prev : liveIdx));
        })
        .onEnd((evt) => {
          const dragPerCard = Math.max(170, cardWidth * 0.78);
          const snapPos = resolveSwipeSnapPosition(
            progress.value,
            evt.velocityX,
            evt.translationX,
            cardWidth,
            dragStartProgressRef.current
          );
          const velocityCardsPerSec = Math.max(
            -5,
            Math.min(5, -evt.velocityX / dragPerCard)
          );
          springToProgress(snapPos, velocityCardsPerSec);
        })
        .onFinalize(() => {
          setIsInteracting(false);
          setInteractionTick((t) => t + 1);
          // Ensure progress settles cleanly if gesture cancelled mid-drag
          if (Math.abs(progress.value - targetProgressRef.current) > 0.005) {
            springToProgress(Math.round(progress.value));
          }
        }),
    [cardWidth, progress, springToProgress, total]
  );

  return (
    <View style={styles.container}>
      {/* Interactive 3D Sideways-Sliding Carousel Stage */}
      <GestureDetector gesture={panGesture}>
        <View
          style={[
            styles.stage,
            {
              width: stageWidth,
              height: stageHeight,
            },
          ]}
          testID="role-carousel-stage"
        >
          {/* Ambient warm golden spotlight behind centered active card */}
          <View
            pointerEvents="none"
            style={[
              styles.centerAura,
              {
                width: cardWidth * 0.96,
                height: cardHeight * 0.9,
              },
            ]}
          />

          {/* All 4 cards stay permanently mounted in fixed order for zero-flicker GPU sliding */}
          {ROLE_SLIDES.map((slide, index) => {
            const relDelta = Math.abs(shortestCircularDelta(index, activeIndex, total));
            const isCurrentActive = index === activeIndex;
            const isRearCard = relDelta >= 2;

            return (
              <AnimatedRoleSlide
                key={slide.id}
                slide={slide}
                index={index}
                total={total}
                progress={progress}
                stageWidth={stageWidth}
                cardWidth={cardWidth}
                cardHeight={cardHeight}
                isActive={isCurrentActive}
                isRearCard={isRearCard}
                onActivate={() => goToIndex(index)}
                onContinue={() => onSelectRoleContinue(slide.id)}
              />
            );
          })}

          <Pressable
            onPress={() => stepRelative(-1)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Previous role"
            testID="role-carousel-prev"
            style={({ pressed }) => [
              styles.stageArrowBtn,
              styles.stageArrowLeft,
              pressed && styles.stageArrowPressed,
            ]}
          >
            <Ionicons name="chevron-back" size={16} color="#FFF7DF" />
          </Pressable>

          <Pressable
            onPress={() => stepRelative(1)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Next role"
            testID="role-carousel-next"
            style={({ pressed }) => [
              styles.stageArrowBtn,
              styles.stageArrowRight,
              pressed && styles.stageArrowPressed,
            ]}
          >
            <Ionicons name="chevron-forward" size={16} color="#FFF7DF" />
          </Pressable>
        </View>
      </GestureDetector>

      {/* Three Synchronized Animated Pagination Dots (Active Expands to Wider Gold Pill) */}
      <View
        style={styles.dotsRow}
        accessibilityRole="tablist"
        testID="role-pagination-dots"
      >
        {ROLE_SLIDES.map((slide, idx) => (
          <AnimatedPaginationDot
            key={`dot-${slide.id}`}
            dotIndex={idx}
            total={total}
            progress={progress}
            selected={idx === activeIndex}
            label={`Show ${slide.title} role`}
            onPress={() => goToIndex(idx)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  centerAura: {
    position: 'absolute',
    borderRadius: 34,
    backgroundColor: 'rgba(74, 222, 128, 0.14)',
    shadowColor: '#4ADE80',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.42,
    shadowRadius: 30,
  },
  cardSlot: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageArrowBtn: {
    position: 'absolute',
    bottom: Math.round(68),
    zIndex: 60,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(11, 56, 17, 0.88)',
    borderWidth: 1.3,
    borderColor: '#E5B94C',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 8,
  },
  stageArrowLeft: {
    left: 6,
  },
  stageArrowRight: {
    right: 6,
  },
  stageArrowPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.94 }],
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
    marginBottom: 4,
  },
  dotPill: {
    height: 8,
    borderRadius: 999,
    shadowColor: '#F2B53A',
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 8,
    elevation: 4,
  },
});
