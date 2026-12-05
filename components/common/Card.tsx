import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Colors, Radii, Shadows } from '@/constants/theme';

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
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
  },
  highlighted: {
    backgroundColor: Colors.paleGreen,
    borderColor: Colors.softGreenBorder,
  },
  dark: {
    backgroundColor: Colors.darkGreen,
    borderColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
  },
  pressed: {
    opacity: 0.9,
  },
});
