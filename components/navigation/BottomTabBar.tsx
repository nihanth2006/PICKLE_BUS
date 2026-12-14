import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Fonts, WebGlassStyle, ZoneGradients } from '@/constants/theme';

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

  const renderTabButton = (route: any, index: number) => {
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
        style={({ pressed }) => [
          styles.tabBtn,
          isFocused && styles.tabBtnActive,
          pressed && styles.tabPressed,
        ]}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={label}
      >
        <View style={styles.iconWrap}>
          <Ionicons
            name={isFocused ? cfg.activeIcon : cfg.icon}
            size={20}
            color={isFocused ? BrandPalette.purple : 'rgba(255, 255, 255, 0.86)'}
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
  };

  return (
    <View
      style={[
        styles.floatingContainer,
        { bottom: Math.max(insets.bottom + 8, 12) },
      ]}
      pointerEvents="box-none"
    >
      <View style={[styles.barShell, WebGlassStyle.capsule(24)]}>
        <LinearGradient
          pointerEvents="none"
          colors={ZoneGradients.purpleBottom}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {state.routes.map((route, idx) => renderTabButton(route, idx))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 100,
  },
  barShell: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 432,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    backgroundColor: BrandPalette.purple,
    paddingVertical: 6,
    paddingHorizontal: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#5B21B6',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
    elevation: 10,
  },
  tabBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 4,
    paddingVertical: 5,
    zIndex: 2,
  },
  tabBtnActive: {
    backgroundColor: BrandPalette.white,
    ...Platform.select({
      web: {
        boxShadow: '0 2px 10px rgba(91, 33, 182, 0.22)',
      } as any,
      default: {
        shadowColor: '#5B21B6',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  tabPressed: {
    transform: [{ scale: 0.96 }],
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: -10,
    top: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: BrandPalette.emerald,
    borderWidth: 1.5,
    borderColor: BrandPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: BrandPalette.white,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.88)',
    marginTop: 2,
  },
  labelActive: {
    color: BrandPalette.purple,
    fontFamily: Fonts.sansBold,
  },
});
