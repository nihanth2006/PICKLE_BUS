import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';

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
  const activeRouteName = state.routes[state.index]?.name ?? 'index';

  const tabColorConfig = useMemo(() => {
    switch (activeRouteName) {
      case 'explore':
        return {
          gradient: ['#3896FA', '#2585E8', '#1A64BD'] as const,
          glow: 'rgba(37, 133, 232, 0.65)',
          border: 'rgba(188, 224, 247, 0.58)',
        };
      case 'taste':
        return {
          gradient: ['#34C766', '#26A65B', '#1B7F44'] as const,
          glow: 'rgba(38, 166, 91, 0.62)',
          border: 'rgba(167, 227, 184, 0.58)',
        };
      case 'profile':
        return {
          gradient: ['#F6D065', '#EAB52D', '#C89318'] as const,
          glow: 'rgba(234, 181, 45, 0.60)',
          border: 'rgba(255, 242, 204, 0.62)',
        };
      case 'index':
      default:
        return {
          gradient: ['#ED4242', '#E52B2B', '#BE1A1F'] as const,
          glow: 'rgba(229, 43, 43, 0.62)',
          border: 'rgba(255, 236, 214, 0.52)',
        };
    }
  }, [activeRouteName]);

  const midPoint = state.routes.length === 4 ? 2 : Math.ceil(state.routes.length / 2);
  const leftRoutes = state.routes.slice(0, midPoint);
  const rightRoutes = state.routes.slice(midPoint);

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
          pressed && styles.tabPressed,
        ]}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
      >
        {isFocused && (
          <View
            style={[
              styles.activeBg,
              {
                borderColor: tabColorConfig.border,
                shadowColor: tabColorConfig.glow,
              },
              Platform.OS === 'web' &&
                ({
                  boxShadow: `inset 0 1px 1px rgba(255, 246, 232, 0.52), 0 6px 22px ${tabColorConfig.glow}`,
                } as any),
            ]}
          >
            <LinearGradient
              colors={tabColorConfig.gradient}
              locations={[0, 0.55, 1]}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={['rgba(255, 246, 232, 0.36)', 'rgba(255, 246, 232, 0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.capsuleTopSheen}
            />
          </View>
        )}

        <View style={styles.iconWrap}>
          <Ionicons
            name={isFocused ? cfg.activeIcon : cfg.icon}
            size={20}
            color={isFocused ? '#FFFFFF' : Burgundy.creamSoft}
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
        { bottom: Math.max(insets.bottom + 8, 16) },
      ]}
      pointerEvents="box-none"
    >
      <View style={styles.capsulesRow} pointerEvents="box-none">
        {/* Left Capsule: Home & Explore */}
        <View style={[styles.capsule, WebGlassStyle.capsule(28)]}>
          <FrostedBackdrop intensity={42} variant="capsule" highlightOpacity={0.28} />
          {leftRoutes.map((route) => {
            const globalIndex = state.routes.findIndex((r) => r.key === route.key);
            return renderTabButton(route, globalIndex);
          })}
        </View>

        {/* Right Capsule: Taste & Profile */}
        <View style={[styles.capsule, WebGlassStyle.capsule(28)]}>
          <FrostedBackdrop intensity={42} variant="capsule" highlightOpacity={0.28} />
          {rightRoutes.map((route) => {
            const globalIndex = state.routes.findIndex((r) => r.key === route.key);
            return renderTabButton(route, globalIndex);
          })}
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
  capsulesRow: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 432,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  capsule: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 31,
    borderWidth: 1,
    borderColor: 'rgba(255, 240, 222, 0.34)',
    backgroundColor: Burgundy.glassCapsule,
    paddingVertical: 7,
    paddingHorizontal: 7,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#0E0202',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.52,
    shadowRadius: 24,
    elevation: 12,
  },
  activeBg: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    right: 4,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 6,
  },
  capsuleTopSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '46%',
  },
  tabBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 4,
    zIndex: 2,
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
    backgroundColor: Burgundy.gold,
    borderWidth: 1.5,
    borderColor: Burgundy.wineDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: Burgundy.wineDeep,
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: Burgundy.creamSoft,
    marginTop: 2,
  },
  labelActive: {
    color: '#FFFFFF',
    fontFamily: Fonts.sansBold,
  },
});
