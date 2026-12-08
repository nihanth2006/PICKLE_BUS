import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Burgundy, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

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
      ? WebGlassStyle.elevated(24)
      : WebGlassStyle.card(22),
    variant === 'elevated' && Shadows.card,
    variant === 'highlighted' && styles.highlighted,
    variant === 'dark' && styles.dark,
    style,
  ];

  const backdrop = (
    <FrostedBackdrop
      intensity={variant === 'dark' ? 32 : variant === 'highlighted' ? 30 : 24}
      variant={
        variant === 'dark'
          ? 'dark'
          : variant === 'highlighted' || variant === 'elevated'
          ? 'elevated'
          : 'default'
      }
    />
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [cardStyles, pressed && styles.pressed]}
      >
        {backdrop}
        {children}
      </Pressable>
    );
  }

  return (
    <View style={cardStyles}>
      {backdrop}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#160303',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 14,
    elevation: 4,
  },
  highlighted: {
    backgroundColor: Burgundy.glassElevated,
    borderColor: Burgundy.glassBorderStrong,
  },
  dark: {
    backgroundColor: Burgundy.glassDark,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
});
