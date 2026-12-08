import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AVAKAYA_STORY_IMAGES, IMAGES } from '@/data/mock/images';

export interface ScreenThemeConfig {
  primary: string;
  gradientColors: [string, string, string, string, string];
  ambientGlows: [string, string, string, string];
  depthOverlay: [string, string, string, string];
  glassTint: string;
  cardBg: string;
  elevatedBg: string;
  borderStrong: string;
  borderBright: string;
  glowColor: string;
}

export const SCREEN_THEMES: Record<string, ScreenThemeConfig> = {
  home: {
    primary: '#E52B2B',
    gradientColors: ['#3E0C0A', '#5C130F', '#4A100C', '#2E0807', '#200504'],
    ambientGlows: [
      'rgba(224, 42, 36, 0.38)',
      'rgba(248, 194, 68, 0.22)',
      'rgba(208, 34, 34, 0.32)',
      'rgba(242, 181, 58, 0.16)',
    ],
    depthOverlay: [
      'rgba(24, 6, 5, 0.58)',
      'rgba(48, 10, 8, 0.48)',
      'rgba(32, 6, 5, 0.62)',
      'rgba(16, 3, 2, 0.76)',
    ],
    glassTint: 'rgba(116, 24, 20, 0.27)',
    cardBg: 'rgba(116, 24, 20, 0.27)',
    elevatedBg: 'rgba(146, 30, 24, 0.34)',
    borderStrong: 'rgba(248, 208, 112, 0.46)',
    borderBright: 'rgba(255, 246, 232, 0.42)',
    glowColor: 'rgba(229, 43, 43, 0.32)',
  },
  explore: {
    primary: '#2585E8',
    gradientColors: ['#0A1D38', '#102D58', '#163D6B', '#0E294E', '#061224'],
    ambientGlows: [
      'rgba(37, 133, 232, 0.48)',
      'rgba(80, 168, 255, 0.28)',
      'rgba(28, 110, 204, 0.40)',
      'rgba(50, 140, 250, 0.22)',
    ],
    depthOverlay: [
      'rgba(6, 18, 38, 0.64)',
      'rgba(16, 45, 88, 0.54)',
      'rgba(10, 30, 60, 0.68)',
      'rgba(4, 10, 22, 0.82)',
    ],
    glassTint: 'rgba(23, 71, 126, 0.38)',
    cardBg: 'rgba(23, 71, 126, 0.38)',
    elevatedBg: 'rgba(32, 90, 145, 0.46)',
    borderStrong: 'rgba(142, 204, 255, 0.55)',
    borderBright: 'rgba(215, 238, 255, 0.48)',
    glowColor: 'rgba(37, 133, 232, 0.40)',
  },
  taste: {
    primary: '#26A65B',
    gradientColors: ['#0A2E1A', '#103D2C', '#145239', '#0D3624', '#04170F'],
    ambientGlows: [
      'rgba(38, 166, 91, 0.46)',
      'rgba(90, 214, 142, 0.26)',
      'rgba(30, 142, 76, 0.38)',
      'rgba(46, 184, 105, 0.20)',
    ],
    depthOverlay: [
      'rgba(6, 28, 18, 0.64)',
      'rgba(16, 61, 44, 0.54)',
      'rgba(10, 42, 30, 0.68)',
      'rgba(3, 16, 10, 0.82)',
    ],
    glassTint: 'rgba(24, 88, 60, 0.38)',
    cardBg: 'rgba(24, 88, 60, 0.38)',
    elevatedBg: 'rgba(32, 108, 73, 0.46)',
    borderStrong: 'rgba(167, 227, 184, 0.55)',
    borderBright: 'rgba(216, 245, 226, 0.48)',
    glowColor: 'rgba(38, 166, 91, 0.40)',
  },
  profile: {
    primary: '#EAB52D',
    gradientColors: ['#30220A', '#59400B', '#765316', '#483307', '#1D1302'],
    ambientGlows: [
      'rgba(234, 181, 45, 0.46)',
      'rgba(255, 216, 112, 0.30)',
      'rgba(206, 150, 28, 0.38)',
      'rgba(242, 181, 58, 0.24)',
    ],
    depthOverlay: [
      'rgba(32, 22, 4, 0.64)',
      'rgba(89, 64, 11, 0.54)',
      'rgba(62, 44, 8, 0.68)',
      'rgba(20, 14, 2, 0.82)',
    ],
    glassTint: 'rgba(137, 101, 26, 0.38)',
    cardBg: 'rgba(137, 101, 26, 0.38)',
    elevatedBg: 'rgba(167, 122, 32, 0.46)',
    borderStrong: 'rgba(255, 224, 130, 0.58)',
    borderBright: 'rgba(255, 244, 204, 0.50)',
    glowColor: 'rgba(234, 181, 45, 0.40)',
  },
};

interface BurgundyCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  themeKey?: 'home' | 'explore' | 'taste' | 'profile';
}

export function BurgundyCanvas({ children, style, themeKey = 'home' }: BurgundyCanvasProps) {
  const theme = SCREEN_THEMES[themeKey] || SCREEN_THEMES.home;

  return (
    <View style={[styles.root, { backgroundColor: theme.gradientColors[4] }, style]}>
      {/* Base multi-stop dynamic theme gradient */}
      <LinearGradient
        pointerEvents="none"
        colors={theme.gradientColors}
        locations={[0, 0.24, 0.54, 0.82, 1]}
        start={{ x: 0.12, y: 0 }}
        end={{ x: 0.88, y: 1 }}
        style={styles.fill}
      />

      {/* Faint blurred texture overlay for realistic glass refraction */}
      <Image
        pointerEvents="none"
        source={AVAKAYA_STORY_IMAGES.banner}
        style={[
          styles.spiceTextureTop,
          Platform.OS === 'web' &&
            ({
              filter: 'blur(14px) saturate(145%) contrast(1.08)',
            } as any),
        ]}
        blurRadius={Platform.OS === 'web' ? 0 : 18}
        contentFit="cover"
      />
      <Image
        pointerEvents="none"
        source={{ uri: IMAGES.heroJar }}
        style={[
          styles.spiceTextureBottom,
          Platform.OS === 'web' &&
            ({
              filter: 'blur(18px) saturate(140%)',
            } as any),
        ]}
        blurRadius={Platform.OS === 'web' ? 0 : 22}
        contentFit="cover"
      />

      {/* Depth overlay harmonizing texture into strict theme tone */}
      <LinearGradient
        pointerEvents="none"
        colors={theme.depthOverlay}
        locations={[0, 0.3, 0.68, 1]}
        style={styles.fill}
      />

      {/* Native luminous gradient orbs for ambient theme glow */}
      <LinearGradient
        pointerEvents="none"
        colors={[theme.ambientGlows[0], 'rgba(0,0,0,0)']}
        style={styles.orbTopLeft}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[theme.ambientGlows[1], 'rgba(0,0,0,0)']}
        style={styles.orbMidRight}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[theme.ambientGlows[2], 'rgba(0,0,0,0)']}
        style={styles.orbLowerLeft}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[theme.ambientGlows[3], 'rgba(0,0,0,0)']}
        style={styles.orbBottom}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  spiceTextureTop: {
    position: 'absolute',
    top: -24,
    left: -24,
    right: -24,
    height: '58%',
    opacity: 0.22,
  },
  spiceTextureBottom: {
    position: 'absolute',
    bottom: -24,
    left: -24,
    right: -24,
    height: '52%',
    opacity: 0.18,
  },
  orbTopLeft: {
    position: 'absolute',
    top: -70,
    left: -60,
    width: 310,
    height: 310,
    borderRadius: 155,
  },
  orbMidRight: {
    position: 'absolute',
    top: 190,
    right: -85,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  orbLowerLeft: {
    position: 'absolute',
    top: '48%',
    left: -95,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  orbBottom: {
    position: 'absolute',
    bottom: -90,
    right: -20,
    width: 340,
    height: 300,
    borderRadius: 160,
  },
});
