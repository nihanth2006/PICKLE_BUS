import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BrandPalette, Radii, Shadows, WebGlassStyle } from '@/constants/theme';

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
  const cardStyles: StyleProp<ViewStyle> = [
    styles.base,
    variant === 'highlighted' || variant === 'elevated'
      ? WebGlassStyle.elevated()
      : WebGlassStyle.card(),
    variant === 'elevated' && Shadows.card,
    variant === 'highlighted' && styles.highlighted,
    variant === 'dark' && styles.dark,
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
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: Radii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  highlighted: {
    backgroundColor: BrandPalette.white,
    borderColor: BrandPalette.blueBorder,
  },
  dark: {
    backgroundColor: BrandPalette.blueSoft,
    borderColor: BrandPalette.blueBorder,
    borderRadius: Radii.xl,
    padding: 18,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
});
