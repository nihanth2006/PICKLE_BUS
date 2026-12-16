import React from 'react';
import { StyleSheet, View } from 'react-native';

interface NewGlassShimmerProps {
  tone?: 'light' | 'dark' | 'mint';
  animated?: boolean;
  showCornerGlints?: boolean;
}

/**
 * Clean, subtle top specular highlight rim so frosted white/cream cards
 * stay crisp over illustrative backgrounds without green tinting or streaks.
 */
export function NewGlassShimmer({ tone = 'light' }: NewGlassShimmerProps) {
  const rimColor =
    tone === 'dark' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.72)';

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={[styles.topRim, { backgroundColor: rimColor }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
  },
  topRim: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    borderRadius: 1,
  },
});
