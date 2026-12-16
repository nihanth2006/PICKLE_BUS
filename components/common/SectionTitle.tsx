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
  rightVisual?: React.ReactNode;
}

export function SectionTitle({
  title,
  actionLabel,
  onActionPress,
  onColor = false,
  rightVisual,
}: SectionTitleProps) {
  const pathname = usePathname();
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const useFrostedBanner =
    !onColor &&
    (shouldApplyManufacturerThemeBackground({ pathname, role, isAdmin }) ||
      shouldApplySupplierThemeBackground({ pathname, role, isAdmin }));

  return (
    <View
      style={[
        styles.row,
        useFrostedBanner && styles.rowGlassBanner,
      ]}
    >
      <Text
        style={[
          styles.title,
          Boolean(rightVisual) && styles.titleWithVisual,
          onColor && styles.titleOnColor,
          { flex: 1 },
        ]}
        numberOfLines={2}
      >
        {title}
      </Text>
      {rightVisual}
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
            color={onColor ? '#FFFFFF' : BrandPalette.blue}
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 14,
    marginBottom: 10,
  },
  rowGlassBanner: {
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.95)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: BrandPalette.darkText,
  },
  titleWithVisual: {
    fontSize: 18,
    lineHeight: 22,
  },
  titleOnColor: {
    color: '#FFFFFF',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.blue,
  },
  actionTextOnColor: {
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.72,
  },
});
