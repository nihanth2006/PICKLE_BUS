import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BrandPalette,
  Fonts,
  Radii,
  Shadows,
} from '@/constants/theme';

export interface NewSignOutConfirmationProps {
  visible: boolean;
  signingOut?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Centered Sign Out confirmation modal shared across Customer, Supplier, and Manufacturer
 * profile screens. Dismisses cleanly on Cancel, backdrop tap, or Android hardware Back
 * without signing the user out.
 */
export function NewSignOutConfirmation({
  visible,
  signingOut = false,
  onCancel,
  onConfirm,
}: NewSignOutConfirmationProps) {
  const handleDismiss = () => {
    if (signingOut) return;
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleDismiss}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={handleDismiss}
          accessibilityLabel="Dismiss sign out confirmation"
          testID="sign-out-confirmation-backdrop"
        />

        <View style={styles.card} testID="sign-out-confirmation-dialog">
          <View style={styles.iconCircle}>
            <Ionicons name="log-out-outline" size={24} color="#DC2626" />
          </View>

          <Text style={styles.title} testID="sign-out-confirmation-title">
            Sign Out?
          </Text>
          <Text style={styles.body} testID="sign-out-confirmation-body">
            Are you sure you want to sign out of your PicklePro account?
          </Text>

          <View style={styles.actions}>
            <Pressable
              disabled={signingOut}
              onPress={handleDismiss}
              accessibilityRole="button"
              accessibilityLabel="Cancel sign out"
              testID="sign-out-cancel-btn"
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && !signingOut && styles.btnPressed,
                signingOut && styles.btnDisabled,
              ]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <Pressable
              disabled={signingOut}
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel="Confirm sign out"
              testID="sign-out-confirm-btn"
              style={({ pressed }) => [
                styles.confirmBtn,
                pressed && !signingOut && styles.btnPressed,
                signingOut && styles.btnDisabled,
              ]}
            >
              {signingOut ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmText}>Sign Out</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.56)',
    ...(Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
        } as any)
      : {}),
  },
  card: {
    width: '100%',
    maxWidth: 348,
    zIndex: 1,
    backgroundColor: '#FFFDF7',
    borderRadius: Radii.xxl,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 20,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    ...Shadows.elevated,
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 22px 48px rgba(17, 24, 39, 0.28)',
        } as any)
      : {}),
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: BrandPalette.darkText,
    textAlign: 'center',
    marginBottom: 8,
  },
  body: {
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    color: BrandPalette.textSecondary,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  cancelText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: BrandPalette.darkText,
  },
  confirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#B91C1C',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  confirmText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  btnPressed: {
    opacity: 0.86,
  },
  btnDisabled: {
    opacity: 0.65,
  },
});
