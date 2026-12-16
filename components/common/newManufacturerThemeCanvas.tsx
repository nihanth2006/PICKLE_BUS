import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { BrandPalette } from '@/constants/newTheme';
import { MANUFACTURER_THEME_BACKGROUND_URI } from '@/services/newManufacturerThemeRules';

export { MANUFACTURER_THEME_BACKGROUND_URI };

/**
 * Frosted Warm-Cream surface tokens paired with the Manufacturer kitchen illustration.
 */
export const ManufacturerThemePalette = {
  creamBase: BrandPalette.warmCream,
  cardSurface: 'rgba(255, 253, 247, 0.88)',
  elevatedSurface: 'rgba(255, 255, 255, 0.90)',
  warmBorder: 'rgba(229, 231, 235, 0.92)',
  warmBorderStrong: '#D1D5DB',
} as const;

interface NewManufacturerThemeCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function NewManufacturerThemeCanvas({
  children,
  style,
}: NewManufacturerThemeCanvasProps) {
  return (
    <View style={[styles.root, style]} testID="manufacturer-theme-canvas">
      <Image
        source={{ uri: MANUFACTURER_THEME_BACKGROUND_URI }}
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
    backgroundColor: 'rgba(255, 253, 247, 0.22)',
  },
});
