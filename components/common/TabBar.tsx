import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  GLASS_GRADIENTS,
  Radii,
  UltraGlass,
} from '@/constants/theme';

interface TabItem {
  key: string;
  label: string;
  badge?: number;
}

interface TabBarProps {
  tabs: TabItem[];
  activeKey: string;
  onSelect: (key: string) => void;
}

export function TabBar({ tabs, activeKey, onSelect }: TabBarProps) {
  return (
    <View style={[styles.wrapper, UltraGlass.input(Radii.pill)]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {tabs.map((tab) => {
          const active = tab.key === activeKey;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              style={({ pressed }) => [
                styles.tab,
                active && styles.tabActive,
                active && UltraGlass.buttonPrimary(Radii.pill),
                pressed && styles.pressed,
              ]}
            >
              {active && (
                <LinearGradient
                  pointerEvents="none"
                  colors={GLASS_GRADIENTS.primaryButton}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              )}
              <Text style={[styles.label, active && styles.labelActive]}>
                {tab.label}
                {typeof tab.badge === 'number' && tab.badge > 0 ? `  ${tab.badge}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    padding: 5,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  tab: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  tabActive: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
  },
  pressed: {
    opacity: 0.88,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.darkText,
  },
  labelActive: {
    fontFamily: Fonts.sansBold,
    color: '#FFFFFF',
  },
});
