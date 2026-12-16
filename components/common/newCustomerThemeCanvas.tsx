import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { BrandPalette } from '@/constants/newTheme';

export const CUSTOMER_THEME_BACKGROUND_URI = '/assets/aistudio/image_da3d4327.png';

/**
 * Frosted Warm-Cream surface tokens paired with the Customer illustrative veggie backdrop.
 */
export const CustomerThemePalette = {
  creamBase: BrandPalette.warmCream,
  creamTint: BrandPalette.emeraldSoft,
  cardSurface: 'rgba(255, 253, 247, 0.88)',
  elevatedSurface: 'rgba(255, 255, 255, 0.90)',
  sectionSurface: 'rgba(255, 253, 247, 0.86)',
  warmBorder: 'rgba(229, 231, 235, 0.90)',
  warmBorderStrong: '#D1D5DB',
  leafGreen: BrandPalette.emerald,
  tomatoRed: BrandPalette.danger,
  carrotOrange: '#EA580C',
  ink: BrandPalette.darkText,
  inkMuted: BrandPalette.textMuted,
} as const;

export type CustomerCanvasVariant =
  | 'home'
  | 'explore'
  | 'taste'
  | 'profile'
  | 'shopping'
  | 'orders'
  | 'account';

interface NewCustomerThemeCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: CustomerCanvasVariant;
}

export function NewCustomerThemeCanvas({
  children,
  style,
  variant = 'home',
}: NewCustomerThemeCanvasProps) {
  return (
    <View
      style={[styles.root, style]}
      testID={`customer-theme-canvas-${variant}`}
    >
      <Image
        source={{ uri: CUSTOMER_THEME_BACKGROUND_URI }}
        style={styles.bgImage}
        contentFit="cover"
        pointerEvents="none"
        accessibilityIgnoresInvertColors
      />
      <View pointerEvents="none" style={styles.creamVeil} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: BrandPalette.warmCream,
  },
  bgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  creamVeil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 253, 247, 0.14)',
  },
});
