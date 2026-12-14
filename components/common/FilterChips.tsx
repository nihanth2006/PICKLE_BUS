import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette, Fonts, Radii, ZoneGradients } from '@/constants/theme';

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
              isSelected && styles.chipSelected,
              isSelected &&
                Platform.OS === 'web' &&
                ({
                  boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)',
                } as any),
              pressed && styles.pressed,
            ]}
          >
            {isSelected && (
              <LinearGradient
                pointerEvents="none"
                colors={ZoneGradients.blueMiddle}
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
    borderColor: BrandPalette.borderMedium,
    backgroundColor: BrandPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  chipSelected: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blueDark,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.97 }],
  },
  text: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  textSelected: {
    color: BrandPalette.white,
    fontFamily: Fonts.sansBold,
  },
});
