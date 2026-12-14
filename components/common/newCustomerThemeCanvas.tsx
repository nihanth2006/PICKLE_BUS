import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image, ImageContentPosition } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

/**
 * Exact user-supplied Customer role visual theme reference illustration.
 * Portrait 9:16 (3072 x 5376) featuring warm cream backdrop, clean luminous
 * center oval, and cartoon vegetables (avocado, tomatoes, carrots, onions,
 * garlic, fresh green leaves, berries, peppercorns) framing the perimeter.
 */
export const CUSTOMER_THEME_BACKGROUND_URI = '/assets/aistudio/image_da3d4327.png';

export const CustomerThemePalette = {
  /** Warm creamy-beige canvas matching the reference illustration perimeter */
  creamBase: '#F6E9D5',
  /** Soft warm parchment tint for subtle pills and nested highlights */
  creamTint: '#FDF7EC',
  /** Crisp readable white card surface with gentle translucency over the illustration */
  cardSurface: 'rgba(255, 255, 255, 0.94)',
  /** Slightly stronger frosted white for dense headers, forms & floating sections */
  elevatedSurface: 'rgba(255, 254, 250, 0.96)',
  /** Warm soft section container allowing the illustrated veggies to shine around margins */
  sectionSurface: 'rgba(255, 252, 245, 0.86)',
  /** Warm sandy hairline border harmonized with the cream background */
  warmBorder: 'rgba(214, 184, 146, 0.58)',
  /** Stronger warm border for active or emphasized containers */
  warmBorderStrong: 'rgba(180, 142, 98, 0.65)',
  /** Deep leafy green inspired by the illustration's coriander & avocado skin */
  leafGreen: '#1E6B38',
  /** Vibrant tomato red accent from the illustration */
  tomatoRed: '#DC2626',
  /** Carrot orange accent from the illustration */
  carrotOrange: '#EA580C',
  /** High-contrast dark charcoal ink for WCAG AA readability */
  ink: '#1F2937',
  /** Muted readable warm slate for subtitles */
  inkMuted: '#4B5563',
} as const;

export type CustomerCanvasVariant =
  | 'home'
  | 'explore'
  | 'taste'
  | 'profile'
  | 'shopping'
  | 'orders'
  | 'account';

interface VariantBackgroundConfig {
  contentPosition: ImageContentPosition;
  scrimColors: [string, string, string];
  scrimLocations: [number, number, number];
}

/**
 * Adaptive per-screen background positioning so every Customer workflow
 * preserves the exact 3072x5376 reference aspect ratio (no stretching) while
 * tailoring the framing and readability wash to each screen's layout.
 */
const VARIANT_CONFIG: Record<CustomerCanvasVariant, VariantBackgroundConfig> = {
  home: {
    contentPosition: { top: '0%', left: '50%' },
    scrimColors: [
      'rgba(255, 250, 241, 0.14)',
      'rgba(255, 252, 247, 0.22)',
      'rgba(246, 233, 213, 0.20)',
    ],
    scrimLocations: [0, 0.5, 1],
  },
  explore: {
    contentPosition: { top: '50%', left: '50%' },
    scrimColors: [
      'rgba(255, 251, 244, 0.10)',
      'rgba(255, 253, 248, 0.14)',
      'rgba(246, 233, 213, 0.18)',
    ],
    scrimLocations: [0, 0.5, 1],
  },
  taste: {
    contentPosition: { top: '46%', left: '50%' },
    scrimColors: [
      'rgba(255, 251, 244, 0.16)',
      'rgba(255, 253, 249, 0.28)',
      'rgba(246, 233, 213, 0.20)',
    ],
    scrimLocations: [0, 0.52, 1],
  },
  profile: {
    contentPosition: { top: '100%', left: '50%' },
    scrimColors: [
      'rgba(255, 251, 244, 0.18)',
      'rgba(255, 253, 249, 0.24)',
      'rgba(246, 233, 213, 0.16)',
    ],
    scrimLocations: [0, 0.48, 1],
  },
  shopping: {
    contentPosition: { top: '18%', left: '50%' },
    scrimColors: [
      'rgba(255, 252, 246, 0.22)',
      'rgba(255, 253, 249, 0.30)',
      'rgba(246, 233, 213, 0.22)',
    ],
    scrimLocations: [0, 0.5, 1],
  },
  orders: {
    contentPosition: { top: '82%', left: '50%' },
    scrimColors: [
      'rgba(255, 252, 246, 0.20)',
      'rgba(255, 253, 249, 0.28)',
      'rgba(246, 233, 213, 0.18)',
    ],
    scrimLocations: [0, 0.5, 1],
  },
  account: {
    contentPosition: { top: '34%', left: '50%' },
    scrimColors: [
      'rgba(255, 252, 246, 0.20)',
      'rgba(255, 253, 249, 0.28)',
      'rgba(246, 233, 213, 0.20)',
    ],
    scrimLocations: [0, 0.5, 1],
  },
};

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
  const cfg = VARIANT_CONFIG[variant] || VARIANT_CONFIG.home;

  return (
    <View
      style={[styles.root, style]}
      testID={`customer-theme-canvas-${variant}`}
    >
      {/* Full-bleed aspect-preserving reference illustration */}
      <Image
        source={{ uri: CUSTOMER_THEME_BACKGROUND_URI }}
        style={styles.bgImage}
        contentFit="cover"
        contentPosition={cfg.contentPosition}
        pointerEvents="none"
        accessibilityIgnoresInvertColors
        transition={150}
      />

      {/* Subtle warm readability scrim preserving vibrant veggie edges */}
      <LinearGradient
        pointerEvents="none"
        colors={cfg.scrimColors}
        locations={cfg.scrimLocations}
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
    backgroundColor: CustomerThemePalette.creamBase,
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
