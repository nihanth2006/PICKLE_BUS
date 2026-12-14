import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BrandPalette, Radii, Shadows, WebGlassStyle } from '@/constants/theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: 'light' | 'medium' | 'heavy';
}

export function GlassCard({ children, style, intensity = 'medium' }: GlassCardProps) {
  const surfaceBg =
    intensity === 'light' ? BrandPalette.warmCream : BrandPalette.white;

  const borderColor =
    intensity === 'heavy'
      ? BrandPalette.blueBorder
      : intensity === 'light'
      ? BrandPalette.creamBorder
      : BrandPalette.borderLight;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: surfaceBg, borderColor },
        intensity === 'heavy' ? WebGlassStyle.elevated() : WebGlassStyle.card(),
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
});
