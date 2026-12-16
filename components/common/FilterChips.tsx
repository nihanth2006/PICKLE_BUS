import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  GLASS_GRADIENTS,
  Radii,
  UltraGlass,
} from '@/constants/theme';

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
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            style={({ pressed }) => [
              styles.chip,
              isSelected
                ? [styles.chipSelected, UltraGlass.buttonPrimary(Radii.pill)]
                : UltraGlass.pill(),
              pressed && styles.pressed,
            ]}
          >
            {isSelected && (
              <LinearGradient
                pointerEvents="none"
                colors={GLASS_GRADIENTS.primaryButton}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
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
    height: 36,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  chipSelected: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
  text: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.darkText,
  },
  textSelected: {
    color: '#FFFFFF',
    fontFamily: Fonts.sansBold,
  },
});
