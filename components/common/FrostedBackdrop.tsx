import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

export type FrostedVariant = 'default' | 'elevated' | 'dark' | 'capsule' | 'input' | 'pill';

interface FrostedBackdropProps {
  intensity?: number;
  variant?: FrostedVariant;
  highlightOpacity?: number;
}

export function FrostedBackdrop({
  intensity = 26,
  variant = 'default',
  highlightOpacity,
}: FrostedBackdropProps) {
  const topSheenAlpha =
    highlightOpacity ??
    (variant === 'capsule'
      ? 0.28
      : variant === 'elevated'
      ? 0.26
      : variant === 'pill'
      ? 0.24
      : variant === 'input'
      ? 0.14
      : variant === 'dark'
      ? 0.16
      : 0.2);

  const midSheenAlpha = topSheenAlpha * 0.28;
  const bottomTint =
    variant === 'dark'
      ? 'rgba(26, 4, 4, 0.24)'
      : variant === 'capsule'
      ? 'rgba(168, 22, 26, 0.12)'
      : 'rgba(68, 12, 10, 0.10)';

  return (
    <View pointerEvents="none" style={styles.fill}>
      {Platform.OS !== 'web' && (
        <BlurView
          intensity={intensity}
          tint="dark"
          experimentalBlurMethod="dimezisBlurView"
          style={styles.fill}
        />
      )}

      {/* Multi-layer translucent specular glass sheen */}
      <LinearGradient
        colors={[
          `rgba(255, 244, 228, ${topSheenAlpha})`,
          `rgba(255, 232, 204, ${midSheenAlpha})`,
          bottomTint,
        ]}
        locations={[0, 0.36, 1]}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={styles.fill}
      />

      {/* Crisp upper-edge light reflection */}
      <LinearGradient
        colors={[
          'rgba(255, 248, 238, 0.04)',
          `rgba(255, 246, 232, ${Math.min(topSheenAlpha + 0.18, 0.48)})`,
          'rgba(255, 248, 238, 0.04)',
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topEdgeCatch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  topEdgeCatch: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 1.5,
  },
});
