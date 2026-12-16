import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  GestureResponderEvent,
  Image,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '@/constants/theme';
import { NewSilhouetteWorld } from '@/components/common/newSilhouetteWorld';
import {
  SPLASH_CHAPTERS,
  SPLASH_TOTAL_DURATION_MS,
  clamp,
  createSingleFireNavigator,
  elapsedMsToProgress,
  evaluateSplashFrame,
  formatSplashTimestamp,
  progressToElapsedMs,
  shouldFinishOnScrubRelease,
} from '@/services/newSplashTimeline';
import { resolveAuthenticatedHomeRoute } from '@/services/newAuthSessionHelper';
import { useAppStore } from '@/store/useAppStore';

// Exact unmodified official MA INTI PACHALLU logo asset (2172 x 724, exact 3:1 aspect ratio)
const OFFICIAL_BRAND_LOGO = require('@/assets/new_ma_inti_pachallu_logo.png');
const OFFICIAL_LOGO_ASPECT_RATIO = 2172 / 724;
const BRAND_TAGLINE = "From Fresh Ingredients to Your Family's Happiness.";

const TOTAL_LABEL = formatSplashTimestamp(SPLASH_TOTAL_DURATION_MS); // "0:25"

export default function NewSplashAnimationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  // Fit cleanly inside the mobile app frame (maxWidth 460 on web, full screen on iOS/Android)
  const stageWidth = Platform.OS === 'web' ? Math.min(windowWidth, 460) : windowWidth;
  const stageHeight = Math.max(windowHeight, 600);

  const [elapsedMs, setElapsedMs] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Mutable timeline anchors for flicker-free 60fps seekable delta-time playback
  const elapsedRef = useRef(0);
  const isDraggingRef = useRef(false);
  const reduceMotionRef = useRef(false);
  const lastTickTimeRef = useRef<number>(Date.now());
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Scrubber track geometry refs (works identically across Android, iOS, and Web)
  const trackViewRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const trackWidthRef = useRef(Math.max(200, stageWidth - 64));
  const trackPageXRef = useRef(32);

  const navigatorRef = useRef(
    createSingleFireNavigator((targetRoute) => {
      const store = useAppStore.getState();
      const restoredDashboard = resolveAuthenticatedHomeRoute({
        isAuthenticated: store.isAuthenticated,
        hasUser: Boolean(store.customerUser),
        role: store.role,
        authorizedRoles: store.authorizedRoles,
        manufacturerApprovalStatus: store.manufacturerProfile?.status ?? null,
      });
      router.replace((restoredDashboard ?? targetRoute) as any);
    })
  );

  // Respect system reduced-motion preference while still honoring interactive seeking
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active && enabled) {
          reduceMotionRef.current = true;
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const scheduleSafetyTimer = useCallback(
    (fromElapsedMs: number) => {
      clearSafetyTimer();
      const remaining = Math.max(0, SPLASH_TOTAL_DURATION_MS - fromElapsedMs);
      safetyTimerRef.current = setTimeout(() => {
        if (isDraggingRef.current) return;
        elapsedRef.current = SPLASH_TOTAL_DURATION_MS;
        setElapsedMs(SPLASH_TOTAL_DURATION_MS);
        navigatorRef.current.trigger();
      }, remaining + 350);
    },
    [clearSafetyTimer]
  );

  // Delta-time 60fps playback loop that pauses seamlessly while dragging and resumes from any seek point
  useEffect(() => {
    let rafId: number | null = null;
    let isMounted = true;
    lastTickTimeRef.current = Date.now();
    scheduleSafetyTimer(elapsedRef.current);

    const tick = () => {
      if (!isMounted) return;
      const now = Date.now();
      const rawDt = now - lastTickTimeRef.current;
      lastTickTimeRef.current = now;

      if (!isDraggingRef.current) {
        const dt = clamp(rawDt, 0, 120);
        const speedMultiplier = reduceMotionRef.current ? 4 : 1;
        const nextElapsed = Math.min(
          SPLASH_TOTAL_DURATION_MS,
          elapsedRef.current + dt * speedMultiplier
        );
        elapsedRef.current = nextElapsed;
        setElapsedMs(nextElapsed);

        if (nextElapsed >= SPLASH_TOTAL_DURATION_MS) {
          clearSafetyTimer();
          navigatorRef.current.trigger();
          return;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      isMounted = false;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      clearSafetyTimer();
    };
  }, [clearSafetyTimer, scheduleSafetyTimer]);

  const measureTrack = useCallback(() => {
    if (Platform.OS === 'web') {
      const node = trackViewRef.current as unknown as HTMLElement | null;
      if (node && typeof node.getBoundingClientRect === 'function') {
        const rect = node.getBoundingClientRect();
        if (rect.width > 0) {
          trackPageXRef.current = rect.left;
          trackWidthRef.current = rect.width;
        }
      }
      return;
    }
    const nativeNode = trackViewRef.current as unknown as {
      measureInWindow?: (cb: (x: number, y: number, width: number, height: number) => void) => void;
    } | null;
    nativeNode?.measureInWindow?.((x: number, _y: number, width: number) => {
      if (width > 0) {
        trackPageXRef.current = x;
        trackWidthRef.current = width;
      }
    });
  }, []);

  const handleTrackLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const { width } = e.nativeEvent.layout;
      if (width > 0) {
        trackWidthRef.current = width;
      }
      measureTrack();
    },
    [measureTrack]
  );

  const seekToRatio = useCallback((rawRatio: number) => {
    const ratio = clamp(rawRatio, 0, 1);
    const nextMs = progressToElapsedMs(ratio);
    elapsedRef.current = nextMs;
    setElapsedMs(nextMs);
  }, []);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const width = Math.max(1, trackWidthRef.current);
      const ratio = (clientX - trackPageXRef.current) / width;
      seekToRatio(ratio);
    },
    [seekToRatio]
  );

  const beginScrubAtClientX = useCallback(
    (clientX: number) => {
      measureTrack();
      isDraggingRef.current = true;
      setIsDragging(true);
      clearSafetyTimer();
      seekFromClientX(clientX);
    },
    [clearSafetyTimer, measureTrack, seekFromClientX]
  );

  const endScrub = useCallback(() => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setIsDragging(false);
    lastTickTimeRef.current = Date.now();

    if (shouldFinishOnScrubRelease(elapsedRef.current)) {
      elapsedRef.current = SPLASH_TOTAL_DURATION_MS;
      setElapsedMs(SPLASH_TOTAL_DURATION_MS);
      clearSafetyTimer();
      navigatorRef.current.trigger();
      return;
    }

    scheduleSafetyTimer(elapsedRef.current);
  }, [clearSafetyTimer, scheduleSafetyTimer]);

  // Native iOS & Android PanResponder (supports tap-to-jump and continuous forward/backward drag)
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => Platform.OS !== 'web',
        onMoveShouldSetPanResponder: () => Platform.OS !== 'web',
        onPanResponderGrant: (evt: GestureResponderEvent) => {
          beginScrubAtClientX(evt.nativeEvent.pageX);
        },
        onPanResponderMove: (evt: GestureResponderEvent) => {
          seekFromClientX(evt.nativeEvent.pageX);
        },
        onPanResponderRelease: () => {
          endScrub();
        },
        onPanResponderTerminate: () => {
          endScrub();
        },
      }),
    [beginScrubAtClientX, endScrub, seekFromClientX]
  );

  // Web pointer drag listeners on window so scrubbing remains silky smooth even if pointer leaves track height
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      seekFromClientX(e.clientX);
    };

    const handlePointerUp = () => {
      if (!isDraggingRef.current) return;
      endScrub();
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [endScrub, seekFromClientX]);

  // Web pointerdown & keyboard accessibility handler for slider
  const webSliderProps = useMemo(() => {
    if (Platform.OS !== 'web') return {};
    return {
      role: 'slider',
      tabIndex: 0,
      'aria-label': 'Animation timeline scrubber',
      'aria-valuemin': 0,
      'aria-valuemax': 25,
      'aria-valuenow': Math.round(elapsedMs / 1000),
      'aria-valuetext': `${formatSplashTimestamp(elapsedMs)} of ${TOTAL_LABEL}`,
      onPointerDown: (e: any) => {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        const clientX =
          typeof e.clientX === 'number'
            ? e.clientX
            : typeof e.nativeEvent?.clientX === 'number'
              ? e.nativeEvent.clientX
              : e.nativeEvent?.pageX ?? 0;
        beginScrubAtClientX(clientX);
      },
      onKeyDown: (e: any) => {
        const key = e.key || e.nativeEvent?.key;
        if (key === 'ArrowRight' || key === 'ArrowUp') {
          e.preventDefault?.();
          const next = clamp(elapsedRef.current + 1000, 0, SPLASH_TOTAL_DURATION_MS);
          elapsedRef.current = next;
          setElapsedMs(next);
          if (shouldFinishOnScrubRelease(next)) {
            clearSafetyTimer();
            navigatorRef.current.trigger();
          } else {
            scheduleSafetyTimer(next);
          }
        } else if (key === 'ArrowLeft' || key === 'ArrowDown') {
          e.preventDefault?.();
          const next = clamp(elapsedRef.current - 1000, 0, SPLASH_TOTAL_DURATION_MS);
          elapsedRef.current = next;
          setElapsedMs(next);
          scheduleSafetyTimer(next);
        }
      },
    } as any;
  }, [beginScrubAtClientX, clearSafetyTimer, elapsedMs, scheduleSafetyTimer]);

  const frame = useMemo(() => evaluateSplashFrame(elapsedMs), [elapsedMs]);
  const progress = elapsedMsToProgress(elapsedMs);
  const progressPercent = `${(progress * 100).toFixed(2)}%`;

  const showCustomerEmojis =
    frame.chapter.id === 'customer' && frame.emojiReveal > 0.05;
  const showOfficialBrandReveal = frame.brandRevealProgress > 0.01;
  const officialLogoWidth = Math.min(stageWidth - 36, 384);
  const officialLogoHeight = Math.round(
    officialLogoWidth / OFFICIAL_LOGO_ASPECT_RATIO
  );

  return (
    <View
      style={[
        styles.container,
        // Keep full opacity while user is actively scrubbing near the end
        { opacity: isDragging ? 1 : frame.exitOpacity },
      ]}
      testID="splash-animation-screen"
      accessibilityLabel={`MA INTI PACHALLU intro animation: ${frame.chapter.title}`}
      accessible={false}
    >
      <StatusBar style="dark" />

      <View
        style={styles.stageWrap}
        testID={`splash-chapter-${frame.chapter.id}`}
      >
        <NewSilhouetteWorld
          frame={frame}
          width={stageWidth}
          height={stageHeight}
        />

        {/* Final Brand Reveal (20–25s): Exact Uploaded Official Logo + Separate Tagline Below */}
        {showOfficialBrandReveal && (
          <View
            pointerEvents="none"
            style={styles.brandRevealOverlay}
            testID="splash-official-brand-reveal"
          >
            <View
              style={[
                styles.officialLogoWrap,
                {
                  opacity: frame.brandRevealProgress,
                  transform: [{ scale: frame.brandScale }],
                },
              ]}
            >
              <Image
                source={OFFICIAL_BRAND_LOGO}
                resizeMode="contain"
                accessibilityLabel="MA INTI PACHALLU official logo"
                testID="splash-official-logo-image"
                style={{
                  width: officialLogoWidth,
                  height: officialLogoHeight,
                }}
              />
            </View>

            <View
              style={[
                styles.taglineBanner,
                {
                  opacity: frame.ribbonUnfurl,
                  transform: [
                    { translateY: (1 - frame.ribbonUnfurl) * 10 },
                    { scale: 0.96 + frame.ribbonUnfurl * 0.04 },
                  ],
                },
              ]}
              testID="splash-brand-tagline-banner"
            >
              <Text style={styles.taglineText} testID="splash-brand-tagline">
                {BRAND_TAGLINE}
              </Text>
            </View>
          </View>
        )}

        {/* Crisp native ❤️ 😍 😊 customer joy accents synced to Customer Happiness chapter */}
        {showCustomerEmojis && (
          <View
            pointerEvents="none"
            style={[
              styles.emojiRow,
              {
                opacity: Math.min(1, frame.emojiReveal),
                transform: [{ translateY: frame.heartFloatY * 0.45 }],
              },
            ]}
            testID="splash-customer-emojis"
          >
            <Text style={styles.emojiGlyph}>❤️</Text>
            <Text style={styles.emojiGlyphLarge}>😍</Text>
            <Text style={styles.emojiGlyph}>😊</Text>
          </View>
        )}

        {/* Interactive Video-Style Timeline Scrubber in the dark shadow-earth footer */}
        <View
          style={[
            styles.scrubberDock,
            { paddingBottom: Math.max(insets.bottom, 18) + 12 },
          ]}
          testID="splash-scrubber-dock"
        >
          {/* Active Scene Label + Live Timestamp Readout */}
          <View style={styles.scrubberMetaRow}>
            <Text
              style={styles.sceneLabel}
              numberOfLines={1}
              testID="splash-active-scene"
            >
              {frame.chapter.shortLabel}
              {isDragging ? ' · Seeking' : ''}
            </Text>
            <Text
              style={styles.timestampText}
              testID="splash-timestamp"
            >
              {formatSplashTimestamp(elapsedMs)} / {TOTAL_LABEL}
            </Text>
          </View>

          {/* Touch-Friendly 44px Draggable Track & Circular Turmeric Thumb */}
          <View
            ref={trackViewRef}
            onLayout={handleTrackLayout}
            style={styles.sliderTouchArea}
            testID="splash-timeline-slider"
            {...panResponder.panHandlers}
            {...webSliderProps}
          >
            {/* Cream translucent base track */}
            <View style={styles.trackBase} pointerEvents="none">
              {/* Chilli-red filled progress bar */}
              <View
                style={[styles.trackFill, { width: progressPercent as any }]}
              />

              {/* Subtle scene chapter tick marks (5s, 11s, 15s, 20s) */}
              {SPLASH_CHAPTERS.slice(1).map((ch) => {
                const tickLeft = `${(elapsedMsToProgress(ch.startMs) * 100).toFixed(1)}%`;
                const passed = elapsedMs >= ch.startMs;
                return (
                  <View
                    key={ch.id}
                    style={[
                      styles.chapterTick,
                      {
                        left: tickLeft as any,
                        backgroundColor: passed
                          ? 'rgba(255, 243, 223, 0.85)'
                          : 'rgba(255, 243, 223, 0.36)',
                      },
                    ]}
                  />
                );
              })}
            </View>

            {/* Draggable Circular Turmeric-Yellow Thumb */}
            <View
              pointerEvents="none"
              style={[
                styles.thumbAnchor,
                { left: progressPercent as any },
              ]}
            >
              <View
                style={[
                  styles.thumbCircle,
                  isDragging && styles.thumbCircleActive,
                ]}
                testID="splash-scrubber-thumb"
              />
            </View>
          </View>

          {/* Subtle Brand Footer Wordmark */}
          <Text style={styles.footerBrandText}>MA INTI PACHALLU</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF3DF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  stageWrap: {
    flex: 1,
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: '#FFF3DF',
  },
  emojiRow: {
    position: 'absolute',
    top: '34%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  emojiGlyph: {
    fontSize: 24,
  },
  emojiGlyphLarge: {
    fontSize: 28,
  },
  brandRevealOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '18%',
    bottom: '30%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  officialLogoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? ({
          filter: 'drop-shadow(0 10px 22px rgba(18, 12, 10, 0.16))',
        } as any)
      : {
          shadowColor: '#120C0A',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.18,
          shadowRadius: 14,
          elevation: 6,
        }),
  },
  taglineBanner: {
    marginTop: 20,
    backgroundColor: '#A8161A',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(242, 181, 58, 0.55)',
    maxWidth: '94%',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 6px 18px rgba(127, 14, 18, 0.24)',
        } as any)
      : {
          shadowColor: '#7F0E12',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.24,
          shadowRadius: 10,
          elevation: 4,
        }),
  },
  taglineText: {
    fontFamily: Fonts.serifItalic,
    fontSize: 14,
    lineHeight: 20,
    color: '#FFF3DF',
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  scrubberDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 28,
    paddingTop: 10,
    alignItems: 'stretch',
    justifyContent: 'flex-end',
  },
  scrubberMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sceneLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF3DF',
    letterSpacing: 0.4,
    opacity: 0.92,
  },
  timestampText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F2B53A',
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'],
  },
  sliderTouchArea: {
    height: 44,
    width: '100%',
    justifyContent: 'center',
    position: 'relative',
    ...(Platform.OS === 'web'
      ? ({
          cursor: 'pointer',
          touchAction: 'none',
          userSelect: 'none',
          outlineStyle: 'none',
        } as any)
      : {}),
  },
  trackBase: {
    height: 6,
    width: '100%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 243, 223, 0.22)',
    overflow: 'hidden',
    position: 'relative',
  },
  trackFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#A8161A',
  },
  chapterTick: {
    position: 'absolute',
    top: 1,
    width: 2,
    height: 4,
    borderRadius: 1,
    marginLeft: -1,
  },
  thumbAnchor: {
    position: 'absolute',
    top: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#F2B53A',
    borderWidth: 2.5,
    borderColor: '#FFF3DF',
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.45)',
          transition: 'transform 120ms ease-out',
        } as any)
      : {
          shadowColor: '#000000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.45,
          shadowRadius: 4,
          elevation: 5,
        }),
  },
  thumbCircleActive: {
    transform: [{ scale: 1.2 }],
    backgroundColor: '#F8D070',
  },
  footerBrandText: {
    marginTop: 4,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: 'rgba(255, 243, 223, 0.56)',
  },
});
