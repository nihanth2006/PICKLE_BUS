import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export type FrostedVariant = 'default' | 'elevated' | 'dark' | 'capsule' | 'input' | 'pill';

interface FrostedBackdropProps {
  intensity?: number;
  variant?: FrostedVariant;
  highlightOpacity?: number;
}

export function FrostedBackdrop({
  variant = 'default',
  highlightOpacity,
}: FrostedBackdropProps) {
  const sheenAlpha =
    highlightOpacity !== undefined
      ? Math.min(highlightOpacity * 0.6, 0.24)
      : variant === 'capsule'
      ? 0.16
      : variant === 'elevated'
      ? 0.22
      : 0.12;

  const bottomTint =
    variant === 'capsule'
      ? 'rgba(91, 33, 182, 0.08)'
      : variant === 'dark'
      ? 'rgba(37, 99, 235, 0.04)'
      : 'rgba(15, 23, 42, 0.015)';

  return (
    <View pointerEvents="none" style={styles.fill}>
      <LinearGradient
        colors={[`rgba(255, 255, 255, ${sheenAlpha})`, 'rgba(255, 255, 255, 0)', bottomTint]}
        locations={[0, 0.45, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fill}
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
});
