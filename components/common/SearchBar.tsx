import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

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
        WebGlassStyle.input(20),
      ]}
    >
      <FrostedBackdrop
        intensity={22}
        variant="input"
        highlightOpacity={focused ? 0.24 : 0.15}
      />
      <Ionicons
        name="search-outline"
        size={18}
        color={focused ? Burgundy.goldLight : Burgundy.creamSoft}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Burgundy.creamMuted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.input}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={8}>
          <Ionicons name="close-circle" size={18} color={Burgundy.creamMuted} />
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
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginVertical: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  containerFocused: {
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: 'rgba(116, 24, 20, 0.42)',
  },
  input: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    paddingVertical: 0,
  },
  rightLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.goldLight,
  },
});
