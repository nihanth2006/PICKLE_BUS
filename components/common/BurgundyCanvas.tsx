import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { usePathname } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette } from '@/constants/newTheme';
import { useAppStore } from '@/store/useAppStore';
import { shouldApplyManufacturerThemeBackground } from '@/services/newManufacturerThemeRules';
import { shouldApplySupplierThemeBackground } from '@/services/newSupplierThemeRules';
import { NewManufacturerThemeCanvas } from './newManufacturerThemeCanvas';
import { NewSupplierThemeCanvas } from './newSupplierThemeCanvas';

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

const THREE_COLOUR_CANVAS: ScreenThemeConfig = {
  primary: BrandPalette.emerald,
  gradientColors: ['#ECFDF5', '#F8FAFC', '#EFF6FF', '#F5F3FF', '#EDE9FE'],
  ambientGlows: [
    'rgba(16, 185, 129, 0.14)',
    'rgba(37, 99, 235, 0.12)',
    'rgba(124, 58, 237, 0.12)',
    'rgba(255, 242, 217, 0.35)',
  ],
  depthOverlay: [
    'rgba(255, 255, 255, 0.18)',
    'rgba(255, 255, 255, 0.08)',
    'rgba(239, 246, 255, 0.12)',
    'rgba(245, 243, 255, 0.22)',
  ],
  glassTint: BrandPalette.white,
  cardBg: BrandPalette.white,
  elevatedBg: BrandPalette.white,
  borderStrong: BrandPalette.blueBorder,
  borderBright: BrandPalette.borderMedium,
  glowColor: 'rgba(37, 99, 235, 0.14)',
};

export const SCREEN_THEMES: Record<string, ScreenThemeConfig> = {
  home: THREE_COLOUR_CANVAS,
  explore: {
    ...THREE_COLOUR_CANVAS,
    gradientColors: ['#ECFDF5', '#FFF2D9', '#EFF6FF', '#F5F3FF', '#EDE9FE'],
  },
  taste: {
    ...THREE_COLOUR_CANVAS,
    gradientColors: ['#ECFDF5', '#F0FDF4', '#EFF6FF', '#F5F3FF', '#EDE9FE'],
  },
  profile: {
    ...THREE_COLOUR_CANVAS,
    gradientColors: ['#ECFDF5', '#F8FAFC', '#EFF6FF', '#F5F3FF', '#EDE9FE'],
  },
};

interface BurgundyCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  themeKey?: 'home' | 'explore' | 'taste' | 'profile';
}

export function BurgundyCanvas({ children, style, themeKey = 'home' }: BurgundyCanvasProps) {
  const pathname = usePathname();
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');

  if (shouldApplyManufacturerThemeBackground({ pathname, role, isAdmin })) {
    return <NewManufacturerThemeCanvas style={style}>{children}</NewManufacturerThemeCanvas>;
  }

  if (shouldApplySupplierThemeBackground({ pathname, role, isAdmin })) {
    return <NewSupplierThemeCanvas style={style}>{children}</NewSupplierThemeCanvas>;
  }

  const theme = SCREEN_THEMES[themeKey] || SCREEN_THEMES.home;

  return (
    <View style={[styles.root, { backgroundColor: BrandPalette.canvasBg }, style]}>
      {/* Clean Three-Colour Vertical Wash: Emerald Top -> Blue Middle -> Purple Bottom */}
      <LinearGradient
        pointerEvents="none"
        colors={theme.gradientColors}
        locations={[0, 0.22, 0.52, 0.80, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fill}
      />

      {/* Subtle architectural zone halos */}
      <View
        pointerEvents="none"
        style={[styles.orbTop, { backgroundColor: theme.ambientGlows[0] }]}
      />
      <View
        pointerEvents="none"
        style={[styles.orbMiddle, { backgroundColor: theme.ambientGlows[1] }]}
      />
      <View
        pointerEvents="none"
        style={[styles.orbBottom, { backgroundColor: theme.ambientGlows[2] }]}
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
  orbTop: {
    position: 'absolute',
    top: -90,
    left: -50,
    width: 280,
    height: 220,
    borderRadius: 140,
  },
  orbMiddle: {
    position: 'absolute',
    top: '34%',
    right: -110,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  orbBottom: {
    position: 'absolute',
    bottom: -90,
    left: -70,
    width: 300,
    height: 260,
    borderRadius: 150,
  },
});
