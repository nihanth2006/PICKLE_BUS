import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts } from '@/constants/theme';

interface TabIconConfig {
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  badgeCount?: number;
}

type CustomBottomTabBarProps = BottomTabBarProps & {
  iconMap: Record<string, TabIconConfig>;
};

export function BottomTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  iconMap,
}: CustomBottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label =
          typeof options.tabBarLabel === 'string'
            ? options.tabBarLabel
            : options.title ?? route.name;
        const isFocused = state.index === index;
        const cfg = iconMap[route.name] ?? {
          icon: 'ellipse-outline',
          activeIcon: 'ellipse',
        };

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            style={styles.tabBtn}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
          >
            {isFocused && <View style={styles.activeIndicator} />}
            <View style={styles.iconWrap}>
              <Ionicons
                name={isFocused ? cfg.activeIcon : cfg.icon}
                size={21}
                color={isFocused ? Colors.primaryGreen : Colors.mutedLight}
              />
              {typeof cfg.badgeCount === 'number' && cfg.badgeCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{cfg.badgeCount}</Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.label, isFocused && styles.labelActive]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  tabBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    gap: 3,
  },
  activeIndicator: {
    position: 'absolute',
    top: -8,
    width: 30,
    height: 3,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: Colors.primaryGreen,
  },
  iconWrap: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    right: -8,
    top: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.chiliRed,
    borderWidth: 1.5,
    borderColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: Colors.white,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: Colors.mutedLight,
  },
  labelActive: {
    fontFamily: Fonts.sansBold,
    color: Colors.primaryGreen,
  },
});
