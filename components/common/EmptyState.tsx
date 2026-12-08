import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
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
  return (
    <View style={styles.container}>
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
