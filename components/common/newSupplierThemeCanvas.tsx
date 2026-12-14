import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SUPPLIER_THEME_BACKGROUND_URI } from '@/services/newSupplierThemeRules';

export { SUPPLIER_THEME_BACKGROUND_URI };

/**
 * Warm golden-cream surface tokens harmonized with the traditional Indian
 * mango farm & agricultural supplier background illustration.
 */
export const SupplierThemePalette = {
  /** Warm golden cream canvas fallback matching the illustration atmosphere */
  creamBase: '#FDF2D2',
  /** Crisp white / subtle warm translucent card surface over the illustration */
  cardSurface: 'rgba(255, 253, 247, 0.93)',
  /** Elevated frosted cream-white for headers, forms, and dashboards */
  elevatedSurface: 'rgba(255, 254, 250, 0.96)',
  /** Warm golden hairline border complementing the agricultural palette */
  warmBorder: 'rgba(186, 142, 74, 0.34)',
  /** Stronger warm border for highlighted cards */
  warmBorderStrong: 'rgba(154, 108, 42, 0.48)',
} as const;

interface NewSupplierThemeCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Full-screen traditional Indian agricultural Supplier background wrapper.
 * - Preserves original vertical portrait aspect ratio via contentFit="cover"
 *   (no stretching, distortion, or tiling).
 * - Uses memory-disk caching so the single shared asset loads once and stays
 *   smooth across all Supplier tabs and sub-screens.
 * - Keeps the center visually light and readable with a gentle warm golden-cream
 *   scrim while letting the farmer, mango tree, swinging monkeys, warehouse,
 *   and fresh raw ingredient baskets shine cleanly behind content.
 */
export function NewSupplierThemeCanvas({
  children,
  style,
}: NewSupplierThemeCanvasProps) {
  return (
    <View
      style={[styles.root, style]}
      testID="supplier-theme-canvas"
    >
      {/* Full-bleed aspect-preserving Supplier agricultural illustration */}
      <Image
        source={{ uri: SUPPLIER_THEME_BACKGROUND_URI }}
        style={styles.bgImage}
        contentFit="cover"
        contentPosition="center"
        cachePolicy="memory-disk"
        pointerEvents="none"
        accessibilityIgnoresInvertColors
        transition={150}
      />

      {/* Subtle warm golden-cream scrim keeping central cards & text effortlessly readable */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(255, 249, 230, 0.20)',
          'rgba(255, 251, 238, 0.30)',
          'rgba(253, 242, 210, 0.30)',
        ]}
        locations={[0, 0.5, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.scrim}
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
    backgroundColor: SupplierThemePalette.creamBase,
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
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
