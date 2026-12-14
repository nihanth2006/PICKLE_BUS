import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette, Fonts, Radii, WebGlassStyle, ZoneGradients } from '@/constants/theme';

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
    <View style={[styles.wrapper, WebGlassStyle.input()]}>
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
                active &&
                  Platform.OS === 'web' &&
                  ({
                    boxShadow: '0 3px 10px rgba(37, 99, 235, 0.24)',
                  } as any),
                pressed && styles.pressed,
              ]}
            >
              {active && (
                <LinearGradient
                  pointerEvents="none"
                  colors={ZoneGradients.blueMiddle}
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
    borderColor: BrandPalette.blueBorder,
    backgroundColor: BrandPalette.blueSoft,
    padding: 4,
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
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blueDark,
  },
  pressed: {
    opacity: 0.88,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  labelActive: {
    fontFamily: Fonts.sansBold,
    color: BrandPalette.white,
  },
});
