import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';

interface ManufacturerTabConfig {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const MANUFACTURER_TABS_ORDER = [
  'index',
  'newWorkflow',
  'newInventory',
  'newBusinessChat',
  'more',
] as const;

const TAB_CONFIG: Record<string, ManufacturerTabConfig> = {
  index: {
    label: 'Home',
    icon: 'home-outline',
    activeIcon: 'home',
  },
  newWorkflow: {
    label: 'Workflow',
    icon: 'git-network-outline',
    activeIcon: 'git-network',
  },
  newInventory: {
    label: 'Inventory',
    icon: 'cube-outline',
    activeIcon: 'cube',
  },
  newBusinessChat: {
    label: 'Chat',
    icon: 'chatbubbles-outline',
    activeIcon: 'chatbubbles',
  },
  more: {
    label: 'More',
    icon: 'grid-outline',
    activeIcon: 'grid',
  },
};

/**
 * Exclusive 5-section bottom navigation bar for the Manufacturer role:
 * Home · Workflow · Inventory · Chat · More.
 * Styled in Forest Green (#0E6626 / #064D20) with Antique Gold (#D4AF37) accents.
 */
export function NewManufacturerTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const visibleRoutes = MANUFACTURER_TABS_ORDER.map((name) => {
    const idx = state.routes.findIndex((r) => r.name === name);
    return idx >= 0 ? { route: state.routes[idx], index: idx } : null;
  }).filter(Boolean) as Array<{ route: any; index: number }>;

  return (
    <View
      style={[
        styles.floatingContainer,
        { bottom: Math.max(insets.bottom + 8, 12) },
      ]}
      pointerEvents="box-none"
      testID="manufacturer-bottom-tab-bar"
    >
      <View style={styles.barFrame} pointerEvents="box-none">
        <View style={styles.barShell}>
          {visibleRoutes.map(({ route, index }) => {
            const { options } = descriptors[route.key];
            const cfg = TAB_CONFIG[route.name];
            const label =
              cfg?.label ??
              (typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name);
            const isFocused = state.index === index;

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
                testID={`mfg-tab-${route.name}`}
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
                    name={
                      isFocused
                        ? cfg?.activeIcon ?? 'ellipse'
                        : cfg?.icon ?? 'ellipse-outline'
                    }
                    size={19}
                    color={
                      isFocused
                        ? ManufacturerDesignTokens.deepGreen
                        : ManufacturerDesignTokens.ivoryBg
                    }
                  />
                </View>
                <Text
                  style={[styles.label, isFocused && styles.labelActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
                {isFocused && <View style={styles.activeGoldBar} />}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 100,
  },
  barFrame: {
    width: '100%',
    maxWidth: 436,
    position: 'relative',
  },
  barShell: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 30,
    borderWidth: 2,
    borderColor: ManufacturerDesignTokens.gold,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    paddingVertical: 6,
    paddingHorizontal: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      web: {
        boxShadow:
          '0 10px 28px rgba(6, 77, 32, 0.36), 0 0 12px rgba(212, 175, 55, 0.28), inset 0 1px 1px rgba(255, 224, 130, 0.38)',
      } as any,
      default: {
        shadowColor: '#064D20',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.36,
        shadowRadius: 16,
        elevation: 10,
      },
    }),
  },
  tabBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 3,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  tabBtnActive: {
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    ...Platform.select({
      web: {
        boxShadow: '0 2px 8px rgba(6, 77, 32, 0.20)',
      } as any,
      default: {
        shadowColor: '#064D20',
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: ManufacturerDesignTokens.ivoryBg,
    marginTop: 2,
  },
  labelActive: {
    color: ManufacturerDesignTokens.deepGreen,
    fontFamily: Fonts.sansBold,
  },
  activeGoldBar: {
    marginTop: 2,
    width: 18,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: ManufacturerDesignTokens.gold,
  },
});
