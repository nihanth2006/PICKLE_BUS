import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { Button } from './Button';
import { FrostedBackdrop } from './FrostedBackdrop';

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
          style={[styles.card, WebGlassStyle.elevated(26)]}
          onPress={(e) => e.stopPropagation()}
        >
          <FrostedBackdrop intensity={38} variant="elevated" highlightOpacity={0.26} />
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
    backgroundColor: 'rgba(18, 3, 3, 0.64)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: 'rgba(84, 18, 16, 0.64)',
    borderRadius: Radii.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    overflow: 'hidden',
    position: 'relative',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: Burgundy.cream,
    marginBottom: 8,
  },
  message: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.creamSoft,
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
