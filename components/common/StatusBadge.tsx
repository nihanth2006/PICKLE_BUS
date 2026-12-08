import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Fonts, Radii, StatusColors, StatusTone, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
}

export function StatusBadge({ label, tone = 'green' }: StatusBadgeProps) {
  const palette = StatusColors[tone];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
        WebGlassStyle.input(12),
      ]}
    >
      <FrostedBackdrop intensity={14} variant="pill" highlightOpacity={0.18} />
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minHeight: 22,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    overflow: 'hidden',
    position: 'relative',
  },
  text: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});
