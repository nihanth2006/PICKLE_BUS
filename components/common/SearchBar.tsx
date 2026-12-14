import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Fonts, Radii, WebGlassStyle } from '@/constants/theme';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  rightLabel?: string;
  onRightPress?: () => void;
}

export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search...',
  rightLabel,
  onRightPress,
}: SearchBarProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.container,
        focused && styles.containerFocused,
        WebGlassStyle.input(),
      ]}
    >
      <Ionicons
        name="search-outline"
        size={18}
        color={focused ? BrandPalette.emerald : BrandPalette.textMuted}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={BrandPalette.textMuted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as any),
        ]}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={8} accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={18} color={BrandPalette.textMuted} />
        </Pressable>
      )}
      {rightLabel && onRightPress && (
        <Pressable onPress={onRightPress} hitSlop={8}>
          <Text style={styles.rightLabel}>{rightLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 46,
    borderWidth: 1,
    borderColor: BrandPalette.borderMedium,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginVertical: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  containerFocused: {
    borderColor: BrandPalette.emerald,
    backgroundColor: BrandPalette.white,
  },
  input: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
    paddingVertical: 0,
  },
  rightLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.blue,
  },
});
