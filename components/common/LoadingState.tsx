import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Burgundy, Radii, WebGlassStyle } from '@/constants/theme';

interface LoadingStateProps {
  rows?: number;
  height?: number;
}

export function LoadingState({ rows = 3, height = 74 }: LoadingStateProps) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.75, { duration: 750 }), -1, true);
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View style={styles.container}>
      {Array.from({ length: rows }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.skeleton, { height }, animStyle]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    paddingVertical: 8,
  },
  skeleton: {
    borderRadius: Radii.lg,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    ...WebGlassStyle.card(Radii.lg),
  },
});
