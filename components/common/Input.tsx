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
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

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
          WebGlassStyle.input(18),
        ]}
      >
        <FrostedBackdrop
          intensity={20}
          variant="input"
          highlightOpacity={focused ? 0.22 : 0.14}
        />
        <TextInput
          placeholderTextColor={Burgundy.creamMuted}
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
    color: Burgundy.cream,
  },
  fieldBox: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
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
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: 'rgba(116, 24, 20, 0.36)',
  },
  fieldError: {
    borderColor: Burgundy.redText,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    paddingVertical: 0,
  },
  multilineInput: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.redText,
  },
  helperText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.creamMuted,
  },
});
