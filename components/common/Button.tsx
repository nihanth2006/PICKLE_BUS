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
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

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
  const isChilli = variant === 'chilli';

  const lightFill = isPrimary || isTurmeric;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        isPrimary && styles.primary,
        isSecondary && styles.secondary,
        isSecondary && WebGlassStyle.input(18),
        isGhost && styles.ghost,
        isDanger && styles.danger,
        isTurmeric && styles.turmeric,
        isChilli && styles.chilli,
        (isChilli || isDanger) &&
          Platform.OS === 'web' &&
          ({
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            boxShadow:
              'inset 0 1px 1px rgba(255, 232, 212, 0.38), 0 8px 22px rgba(168, 22, 26, 0.42)',
          } as any),
        lightFill &&
          Platform.OS === 'web' &&
          ({
            boxShadow:
              'inset 0 1px 1px rgba(255, 255, 255, 0.72), 0 8px 22px rgba(18, 3, 3, 0.36)',
          } as any),
        fullWidth && styles.fullWidth,
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {isSecondary && <FrostedBackdrop intensity={22} variant="pill" highlightOpacity={0.22} />}

      {(isChilli || isDanger) && (
        <LinearGradient
          pointerEvents="none"
          colors={
            isDanger
              ? ['rgba(224, 52, 52, 0.90)', 'rgba(176, 24, 28, 0.86)', 'rgba(130, 14, 18, 0.92)']
              : ['rgba(214, 52, 42, 0.90)', 'rgba(168, 22, 26, 0.86)', 'rgba(122, 14, 16, 0.92)']
          }
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      {lightFill && (
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255, 255, 255, 0.38)', 'rgba(255, 255, 255, 0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.topSheen}
        />
      )}

      {loading ? (
        <ActivityIndicator
          size="small"
          color={lightFill ? Burgundy.creamBtnText : Burgundy.cream}
        />
      ) : (
        <>
          {leftIcon}
          {title ? (
            <Text
              style={[
                styles.label,
                compact && styles.labelCompact,
                isPrimary && styles.labelBurgundy,
                isTurmeric && styles.labelBurgundy,
                (isSecondary || isGhost || isDanger || isChilli) && styles.labelCream,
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
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '48%',
  },
  primary: {
    backgroundColor: Burgundy.creamBtnBg,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    ...Shadows.primaryBtn,
  },
  secondary: {
    backgroundColor: Burgundy.glass,
    borderColor: Burgundy.glassBorderBright,
  },
  ghost: {
    backgroundColor: 'rgba(255, 243, 223, 0.05)',
    borderColor: 'rgba(255, 236, 214, 0.16)',
  },
  danger: {
    backgroundColor: 'rgba(204, 34, 38, 0.82)',
    borderColor: 'rgba(255, 196, 188, 0.46)',
  },
  turmeric: {
    backgroundColor: Burgundy.gold,
    borderColor: 'rgba(255, 248, 228, 0.65)',
    ...Shadows.primaryBtn,
  },
  chilli: {
    backgroundColor: 'rgba(168, 22, 26, 0.84)',
    borderColor: 'rgba(255, 232, 204, 0.44)',
    ...Shadows.primaryBtn,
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
    color: Burgundy.creamBtnText,
  },
  labelCompact: {
    fontSize: 12,
  },
  labelBurgundy: {
    color: Burgundy.creamBtnText,
  },
  labelCream: {
    color: Burgundy.cream,
  },
});
