import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { shouldApplySupplierThemeBackground } from '@/services/newSupplierThemeRules';
import { Button } from './Button';
import { FrostedBackdrop } from './FrostedBackdrop';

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
  const pathname = usePathname();
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const useSupplierSurface = shouldApplySupplierThemeBackground({ pathname, role, isAdmin });

  return (
    <View style={[styles.container, useSupplierSurface && styles.containerSupplier]}>
      <View style={styles.iconCircle}>
        <FrostedBackdrop variant="pill" intensity={24} />
        <Ionicons name={icon} size={30} color={Burgundy.goldLight} />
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
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  containerSupplier: {
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(184, 138, 86, 0.28)',
    borderRadius: 20,
    paddingVertical: 30,
    marginTop: 12,
  },
  iconCircle: {
    position: 'relative',
    overflow: 'hidden',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    ...WebGlassStyle.capsule(32),
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: Burgundy.cream,
    textAlign: 'center',
    marginBottom: 6,
  },
  desc: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    textAlign: 'center',
    lineHeight: 18,
  },
  btnWrap: {
    marginTop: 16,
  },
});
