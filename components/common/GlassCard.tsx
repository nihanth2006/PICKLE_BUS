import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import {
  GLASS_PALETTE,
  Radii,
  Shadows,
  WebGlassStyle,
} from '@/constants/theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: 'light' | 'medium' | 'heavy';
}

export function GlassCard({ children, style, intensity = 'medium' }: GlassCardProps) {
  const surfaceBg =
    intensity === 'light'
      ? GLASS_PALETTE.subtleGlassBg
      : intensity === 'heavy'
      ? GLASS_PALETTE.elevatedGlassBg
      : GLASS_PALETTE.lightGlassBg;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: surfaceBg, borderColor: '#E5E7EB' },
        intensity === 'heavy' ? WebGlassStyle.elevated(16) : WebGlassStyle.card(14),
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
