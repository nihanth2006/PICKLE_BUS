import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Colors, Radii } from '@/constants/theme';

interface LoadingStateProps {
  rows?: number;
  height?: number;
}

export function LoadingState({ rows = 3, height = 74 }: LoadingStateProps) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.9, { duration: 750 }), -1, true);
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
    borderRadius: Radii.md,
    backgroundColor: Colors.creamDark,
    borderWidth: 1,
    borderColor: Colors.line,
  },
});
