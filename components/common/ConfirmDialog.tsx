import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BrandPalette,
  Fonts,
  GLASS_PALETTE,
  Radii,
  Shadows,
  WebGlassStyle,
} from '@/constants/theme';
import { Button } from './Button';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable
          style={[styles.card, WebGlassStyle.elevated(24)]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.actions}>
            <View style={styles.btnHalf}>
              <Button title={cancelLabel} variant="secondary" compact onPress={onCancel} />
            </View>
            <View style={styles.btnHalf}>
              <Button
                title={confirmLabel}
                variant={danger ? 'danger' : 'primary'}
                compact
                onPress={onConfirm}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: GLASS_PALETTE.elevatedGlassBg,
    borderRadius: Radii.xxl,
    padding: 22,
    borderWidth: 1.5,
    borderColor: GLASS_PALETTE.reflectiveWhiteBorder,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.elevated,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: BrandPalette.darkText,
    marginBottom: 8,
  },
  message: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textSecondary,
    lineHeight: 19,
    marginBottom: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  btnHalf: {
    flex: 1,
  },
});
