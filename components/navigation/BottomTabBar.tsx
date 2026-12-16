import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '@/constants/theme';
import { CustomerRoyalPalette } from '@/constants/newCustomerRoyalTheme';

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
            size={19}
            color={isFocused ? CustomerRoyalPalette.royalForest : CustomerRoyalPalette.warmCream}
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
      <View style={styles.barFrame} pointerEvents="box-none">
        <View style={styles.barShell}>
          {state.routes.map((route, idx) => renderTabButton(route, idx))}
        </View>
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
  barFrame: {
    width: '100%',
    maxWidth: 432,
    position: 'relative',
  },
  barShell: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 34,
    borderWidth: 2,
    borderColor: CustomerRoyalPalette.goldBorder,
    backgroundColor: CustomerRoyalPalette.royalForest,
    paddingVertical: 6,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      web: {
        boxShadow:
          '0 10px 28px rgba(0, 40, 20, 0.38), 0 0 12px rgba(212, 166, 42, 0.28), inset 0 1px 1px rgba(255, 217, 90, 0.45)',
      } as any,
      default: {
        shadowColor: '#002814',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.38,
        shadowRadius: 16,
        elevation: 10,
      },
    }),
  },
  tabBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 4,
    paddingVertical: 4,
    overflow: 'hidden',
    zIndex: 2,
  },
  tabBtnActive: {
    backgroundColor: CustomerRoyalPalette.warmCream,
    borderWidth: 1,
    borderColor: CustomerRoyalPalette.brightGold,
    ...Platform.select({
      web: {
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
      } as any,
      default: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.18,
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
    backgroundColor: CustomerRoyalPalette.brightGold,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.royalForest,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: CustomerRoyalPalette.darkText,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10.5,
    color: CustomerRoyalPalette.warmCream,
    marginTop: 2,
  },
  labelActive: {
    color: CustomerRoyalPalette.royalForest,
    fontFamily: Fonts.sansBold,
  },
});
