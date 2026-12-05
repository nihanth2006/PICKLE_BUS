import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radii, Shadows } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';

export function ToastBanner() {
  const toastMessage = useAppStore((s) => s.toastMessage);
  const clearToast = useAppStore((s) => s.clearToast);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      clearToast();
    }, 2400);
    return () => clearTimeout(timer);
  }, [toastMessage, clearToast]);

  if (!toastMessage) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      style={[styles.toast, { bottom: Math.max(insets.bottom, 16) + 72 }]}
      pointerEvents="none"
    >
      <Ionicons name="checkmark-circle" size={18} color={Colors.goldLight} />
      <Text style={styles.text} numberOfLines={2}>
        {toastMessage}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 18,
    right: 18,
    minHeight: 46,
    borderRadius: Radii.md,
    backgroundColor: '#192A1F',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 100,
    ...Shadows.toast,
  },
  text: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Colors.white,
  },
});
