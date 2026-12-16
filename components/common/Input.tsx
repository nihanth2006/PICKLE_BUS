import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import {
  BrandPalette,
  Fonts,
  Radii,
  WebGlassStyle,
} from '@/constants/theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  rightAdornment?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function Input({
  label,
  error,
  helperText,
  rightAdornment,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.fieldBox,
          multiline && styles.multilineBox,
          focused && styles.fieldFocused,
          !!error && styles.fieldError,
          WebGlassStyle.input(12),
        ]}
      >
        <TextInput
          placeholderTextColor={BrandPalette.textMuted}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            multiline && styles.multilineInput,
            style,
          ]}
          {...rest}
        />
        {rightAdornment}
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.darkText,
  },
  fieldBox: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: Radii.md,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  multilineBox: {
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  fieldFocused: {
    borderColor: BrandPalette.emerald,
    backgroundColor: '#FFFFFF',
  },
  fieldError: {
    borderColor: BrandPalette.danger,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
    paddingVertical: 0,
  },
  multilineInput: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.dangerDark,
  },
  helperText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textMuted,
  },
});
