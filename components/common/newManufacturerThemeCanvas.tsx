import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { MANUFACTURER_THEME_BACKGROUND_URI } from '@/services/newManufacturerThemeRules';

export { MANUFACTURER_THEME_BACKGROUND_URI };

/**
 * Warm cream & traditional brown surface tokens tuned to harmonize with the
 * Pickle Manufacturing background illustration while maintaining crisp WCAG AA
 * readability and preserving existing Emerald, Blue, and Purple accents.
 */
export const ManufacturerThemePalette = {
  /** Warm cream canvas fallback matching the illustration's parchment backdrop */
  creamBase: '#FDF4E1',
  /** Crisp white / slightly warm translucent card surface over the illustration */
  cardSurface: 'rgba(255, 253, 248, 0.93)',
  /** Elevated frosted cream-white for headers, forms, tables & dashboards */
  elevatedSurface: 'rgba(255, 254, 250, 0.96)',
  /** Subtle warm hairline border harmonizing with the illustration tones */
  warmBorder: 'rgba(184, 138, 86, 0.36)',
  /** Stronger warm border for emphasized cards and unread rows */
  warmBorderStrong: 'rgba(146, 98, 48, 0.48)',
} as const;

interface NewManufacturerThemeCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Full-screen Pickle Manufacturing background wrapper for the Manufacturer role.
 * - Preserves original aspect ratio via contentFit="cover" (never stretched).
 * - Stays fixed behind scrolling content via absolute positioning + pointerEvents="none".
 * - Applies a subtle warm cream scrim so cards, tables, forms, and charts remain readable
 *   while keeping the traditional pickle maker, pot, firewood, red chilli spice swirl,
 *   mango branches, and Pickle Manufacturing Unit clearly visible.
 */
export function NewManufacturerThemeCanvas({
  children,
  style,
}: NewManufacturerThemeCanvasProps) {
  return (
    <View
      style={[styles.root, style]}
      testID="manufacturer-theme-canvas"
    >
      {/* Full-bleed aspect-preserving Pickle Manufacturing illustration */}
      <Image
        source={{ uri: MANUFACTURER_THEME_BACKGROUND_URI }}
        style={styles.bgImage}
        contentFit="cover"
        contentPosition="center"
        pointerEvents="none"
        accessibilityIgnoresInvertColors
        transition={150}
      />

      {/* Subtle warm cream veil for crisp text, form, and card readability */}
      <LinearGradient
        pointerEvents="none"
        colors={[
          'rgba(255, 249, 236, 0.24)',
          'rgba(255, 249, 236, 0.36)',
          'rgba(253, 244, 225, 0.34)',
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
    backgroundColor: ManufacturerThemePalette.creamBase,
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
