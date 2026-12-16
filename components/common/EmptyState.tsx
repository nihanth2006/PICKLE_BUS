import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Fonts, UltraGlass } from '@/constants/theme';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'leaf-outline',
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={[styles.container, UltraGlass.elevated(16)]}>
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={30} color={BrandPalette.emerald} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.desc}>{description}</Text>
      {actionLabel && onAction && (
        <View style={styles.btnWrap}>
          <Button title={actionLabel} variant="primary" compact onPress={onAction} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 34,
    paddingHorizontal: 24,
    marginTop: 12,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    position: 'relative',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: BrandPalette.darkText,
    textAlign: 'center',
    marginBottom: 6,
  },
  desc: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: BrandPalette.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  btnWrap: {
    marginTop: 16,
  },
});
