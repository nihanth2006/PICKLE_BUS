import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Fonts, Radii, StatusColors, StatusTone, UltraGlass } from '@/constants/theme';

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
}

export function StatusBadge({ label, tone = 'green' }: StatusBadgeProps) {
  const palette = StatusColors[tone] ?? StatusColors.green;
  return (
    <View
      style={[
        styles.badge,
        UltraGlass.pill(),
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minHeight: 22,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  text: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
