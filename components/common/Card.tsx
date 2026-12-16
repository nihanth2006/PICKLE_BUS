import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import {
  BrandPalette,
  GLASS_PALETTE,
  Radii,
  Shadows,
  WebGlassStyle,
} from '@/constants/theme';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: 'default' | 'elevated' | 'highlighted' | 'dark';
  style?: StyleProp<ViewStyle>;
}

export function Card({
  children,
  onPress,
  variant = 'default',
  style,
}: CardProps) {
  const isDark = variant === 'dark';
  const cardStyles: StyleProp<ViewStyle> = [
    styles.base,
    isDark
      ? WebGlassStyle.darkForest()
      : variant === 'highlighted' || variant === 'elevated'
      ? WebGlassStyle.elevated()
      : WebGlassStyle.card(),
    variant === 'elevated' && Shadows.elevated,
    variant === 'highlighted' && styles.highlighted,
    isDark && styles.dark,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [cardStyles, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyles}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: GLASS_PALETTE.lightGlassBg,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: Radii.xl,
    padding: 15,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  highlighted: {
    backgroundColor: GLASS_PALETTE.elevatedGlassBg,
    borderColor: BrandPalette.emeraldBorder,
  },
  dark: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
    borderRadius: Radii.xl,
    padding: 18,
  },
  pressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
});
