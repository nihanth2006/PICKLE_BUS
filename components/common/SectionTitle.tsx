import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Fonts } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { shouldApplyManufacturerThemeBackground } from '@/services/newManufacturerThemeRules';
import { shouldApplySupplierThemeBackground } from '@/services/newSupplierThemeRules';

interface SectionTitleProps {
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
  onColor?: boolean;
}

export function SectionTitle({
  title,
  actionLabel,
  onActionPress,
  onColor = false,
}: SectionTitleProps) {
  const pathname = usePathname();
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const useIllustratedBackdrop =
    !onColor &&
    (shouldApplyManufacturerThemeBackground({ pathname, role, isAdmin }) ||
      shouldApplySupplierThemeBackground({ pathname, role, isAdmin }));

  return (
    <View style={[styles.row, useIllustratedBackdrop && styles.rowManufacturerBackdrop]}>
      <Text style={[styles.title, onColor && styles.titleOnColor]}>{title}</Text>
      {actionLabel && onActionPress && (
        <Pressable
          onPress={onActionPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={[styles.actionText, onColor && styles.actionTextOnColor]}>
            {actionLabel}
          </Text>
          <Ionicons
            name="arrow-forward"
            size={14}
            color={onColor ? BrandPalette.white : BrandPalette.blue}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  rowManufacturerBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(184, 138, 86, 0.30)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: BrandPalette.darkText,
  },
  titleOnColor: {
    color: BrandPalette.white,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blue,
  },
  actionTextOnColor: {
    color: BrandPalette.warmCream,
  },
  pressed: {
    opacity: 0.72,
  },
});
