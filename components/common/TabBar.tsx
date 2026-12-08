import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from './FrostedBackdrop';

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
    <View style={[styles.wrapper, WebGlassStyle.input(18)]}>
      <FrostedBackdrop intensity={20} variant="input" highlightOpacity={0.18} />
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
                    boxShadow:
                      'inset 0 1px 1px rgba(255, 240, 224, 0.42), 0 4px 14px rgba(168, 22, 26, 0.46)',
                  } as any),
                pressed && styles.pressed,
              ]}
            >
              {active && (
                <LinearGradient
                  pointerEvents="none"
                  colors={['rgba(216, 56, 46, 0.92)', 'rgba(168, 22, 26, 0.88)', 'rgba(122, 14, 16, 0.92)']}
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
    borderColor: Burgundy.glassBorderBright,
    backgroundColor: Burgundy.glassInput,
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
    backgroundColor: Burgundy.chilliRed,
    borderColor: 'rgba(255, 236, 214, 0.42)',
  },
  pressed: {
    opacity: 0.86,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.creamSoft,
  },
  labelActive: {
    fontFamily: Fonts.sansBold,
    color: '#FFFFFF',
  },
});
