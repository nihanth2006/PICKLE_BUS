import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette, Fonts, Radii, Shadows, ZoneGradients } from '@/constants/theme';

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

  const hasDarkLabel = isSecondary || isGhost;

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
        (isPrimary || isChilli || isTurmeric) &&
          Platform.OS === 'web' &&
          ({
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.14)',
          } as any),
        fullWidth && styles.fullWidth,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {isPrimary && (
        <LinearGradient
          pointerEvents="none"
          colors={ZoneGradients.emeraldTop}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {isChilli && (
        <LinearGradient
          pointerEvents="none"
          colors={ZoneGradients.blueMiddle}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {isTurmeric && (
        <LinearGradient
          pointerEvents="none"
          colors={ZoneGradients.purpleBottom}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {isDanger && (
        <LinearGradient
          pointerEvents="none"
          colors={['#EF4444', '#DC2626']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {loading ? (
        <ActivityIndicator
          size="small"
          color={hasDarkLabel ? BrandPalette.blueDark : BrandPalette.white}
        />
      ) : (
        <>
          {leftIcon}
          {title ? (
            <Text
              style={[
                styles.label,
                compact && styles.labelCompact,
                isSecondary && styles.labelSecondary,
                isGhost && styles.labelGhost,
                !hasDarkLabel && styles.labelWhite,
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
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  compact: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
  },
  primary: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
    ...Shadows.primaryBtn,
  },
  secondary: {
    backgroundColor: BrandPalette.blueSoft,
    borderColor: BrandPalette.blueBorder,
  },
  ghost: {
    backgroundColor: BrandPalette.white,
    borderColor: BrandPalette.borderMedium,
  },
  danger: {
    backgroundColor: BrandPalette.danger,
    borderColor: BrandPalette.dangerDark,
  },
  turmeric: {
    backgroundColor: BrandPalette.purple,
    borderColor: BrandPalette.purpleDark,
  },
  chilli: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blueDark,
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.52,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.white,
  },
  labelCompact: {
    fontSize: 12,
  },
  labelWhite: {
    color: BrandPalette.white,
  },
  labelSecondary: {
    color: BrandPalette.blueDark,
  },
  labelGhost: {
    color: BrandPalette.darkText,
  },
});
