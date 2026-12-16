import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  GLASS_GRADIENTS,
  Radii,
  Shadows,
  UltraGlass,
} from '@/constants/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'turmeric' | 'chilli';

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
  testID?: string;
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
  testID,
}: ButtonProps) {
  const isPrimary = variant === 'primary';
  const isSecondary = variant === 'secondary';
  const isGhost = variant === 'ghost';
  const isDanger = variant === 'danger';
  const isTurmeric = variant === 'turmeric';
  const isChilli = variant === 'chilli';

  const hasDarkLabel = isSecondary || isGhost || isTurmeric;
  const isSolidColor = isPrimary || isChilli;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        isPrimary && styles.primary,
        isSecondary && styles.secondary,
        isGhost && styles.ghost,
        isDanger && styles.danger,
        isTurmeric && styles.turmeric,
        isChilli && styles.chilli,
        isSolidColor && UltraGlass.buttonPrimary(),
        (isSecondary || isGhost || isTurmeric) && UltraGlass.buttonSecondary(),
        fullWidth && styles.fullWidth,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {isPrimary && (
        <LinearGradient
          pointerEvents="none"
          colors={GLASS_GRADIENTS.primaryButton}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {isChilli && (
        <LinearGradient
          pointerEvents="none"
          colors={[BrandPalette.purple, BrandPalette.purpleDark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {isDanger && (
        <LinearGradient
          pointerEvents="none"
          colors={['#DC2626', '#B91C1C']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {loading ? (
        <ActivityIndicator
          size="small"
          color={hasDarkLabel ? BrandPalette.darkText : '#FFFFFF'}
        />
      ) : (
        <>
          {leftIcon}
          {title ? (
            <Text
              numberOfLines={compact ? 1 : undefined}
              style={[
                styles.label,
                compact && styles.labelCompact,
                hasDarkLabel ? styles.labelDark : styles.labelLight,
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
    borderRadius: Radii.pill,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  compact: {
    minHeight: 38,
    paddingHorizontal: 10,
    gap: 5,
    borderRadius: Radii.pill,
  },
  primary: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
    ...Shadows.primaryBtn,
  },
  secondary: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D1D5DB',
  },
  ghost: {
    backgroundColor: '#F9FAFB',
    borderColor: '#E5E7EB',
  },
  danger: {
    backgroundColor: BrandPalette.danger,
    borderColor: '#B91C1C',
  },
  turmeric: {
    backgroundColor: BrandPalette.amberBg,
    borderColor: BrandPalette.amberBorder,
  },
  chilli: {
    backgroundColor: BrandPalette.purple,
    borderColor: BrandPalette.purpleDark,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.52,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  labelCompact: {
    fontSize: 11.5,
  },
  labelLight: {
    color: '#FFFFFF',
  },
  labelDark: {
    color: BrandPalette.darkText,
  },
});
