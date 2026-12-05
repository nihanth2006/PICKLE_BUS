import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { Colors, Fonts, Radii, Shadows } from '@/constants/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'turmeric';

interface ButtonProps {
  title?: string;
  children?: React.ReactNode;
  onPress?: () => void;
  variant?: ButtonVariant;
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export function Button({
  title,
  children,
  onPress,
  variant = 'primary',
  fullWidth = false,
  disabled = false,
  loading = false,
  leftIcon,
  rightIcon,
  style,
  compact = false,
}: ButtonProps) {
  const isPrimary = variant === 'primary';
  const isSecondary = variant === 'secondary';
  const isGhost = variant === 'ghost';
  const isDanger = variant === 'danger';
  const isTurmeric = variant === 'turmeric';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        isPrimary && styles.primary,
        isSecondary && styles.secondary,
        isGhost && styles.ghost,
        isDanger && styles.danger,
        isTurmeric && styles.turmeric,
        fullWidth && styles.fullWidth,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={isSecondary || isGhost ? Colors.primaryGreen : Colors.white}
        />
      ) : (
        <>
          {leftIcon}
          {title ? (
            <Text
              style={[
                styles.label,
                compact && styles.labelCompact,
                (isSecondary || isGhost) && styles.labelGreen,
                isTurmeric && styles.labelDark,
              ]}
            >
              {title}
            </Text>
          ) : (
            children
          )}
          {rightIcon}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: Radii.md,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  compact: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  primary: {
    backgroundColor: Colors.primaryGreen,
    ...Shadows.primaryBtn,
  },
  secondary: {
    backgroundColor: Colors.white,
    borderColor: Colors.softGreenBorder,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  danger: {
    backgroundColor: Colors.chiliRed,
  },
  turmeric: {
    backgroundColor: Colors.turmericYellow,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.white,
  },
  labelCompact: {
    fontSize: 12,
  },
  labelGreen: {
    color: Colors.primaryGreen,
  },
  labelDark: {
    color: Colors.darkGreen,
  },
});
