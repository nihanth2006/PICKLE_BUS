import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

interface FilterChipsProps {
  options: string[];
  selected: string;
  onSelect: (option: string) => void;
  getLabel?: (option: any) => string;
}

export function FilterChips({ options, selected, onSelect, getLabel }: FilterChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
    >
      {options.map((opt) => {
        const isSelected = opt === selected;
        return (
          <Pressable
            key={opt}
            onPress={() => onSelect(opt)}
            style={({ pressed }) => [
              styles.chip,
              WebGlassStyle.input(16),
              isSelected && styles.chipSelected,
              isSelected &&
                Platform.OS === 'web' &&
                ({
                  boxShadow:
                    'inset 0 1px 1px rgba(255, 240, 224, 0.45), 0 4px 16px rgba(168, 22, 26, 0.48)',
                } as any),
              pressed && styles.pressed,
            ]}
          >
            {isSelected ? (
              <LinearGradient
                pointerEvents="none"
                colors={['rgba(216, 56, 46, 0.92)', 'rgba(168, 22, 26, 0.88)', 'rgba(122, 14, 16, 0.92)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <FrostedBackdrop intensity={18} variant="pill" highlightOpacity={0.18} />
            )}
            <Text style={[styles.text, isSelected && styles.textSelected]}>
              {getLabel ? getLabel(opt) : opt}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    height: 35,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  chipSelected: {
    backgroundColor: 'rgba(168, 22, 26, 0.78)',
    borderColor: Burgundy.glassBorderStrong,
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.97 }],
  },
  text: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.creamSoft,
  },
  textSelected: {
    color: '#FFFFFF',
    fontFamily: Fonts.sansBold,
  },
});
