import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Burgundy, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: 'light' | 'medium' | 'heavy';
}

export function GlassCard({ children, style, intensity = 'medium' }: GlassCardProps) {
  const surfaceBg =
    intensity === 'heavy'
      ? Burgundy.glassElevated
      : intensity === 'light'
      ? Burgundy.glassLight
      : Burgundy.glass;

  const borderColor =
    intensity === 'heavy' ? Burgundy.glassBorderStrong : Burgundy.glassBorderBright;

  const blurVal = intensity === 'heavy' ? 28 : intensity === 'light' ? 18 : 24;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: surfaceBg, borderColor },
        intensity === 'heavy' ? WebGlassStyle.elevated(blurVal) : WebGlassStyle.card(blurVal),
        style,
      ]}
    >
      <FrostedBackdrop
        intensity={intensity === 'heavy' ? 34 : intensity === 'light' ? 20 : 28}
        variant={intensity === 'heavy' ? 'elevated' : 'default'}
      />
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
    shadowColor: '#160303',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.36,
    shadowRadius: 18,
    elevation: 6,
  },
});
