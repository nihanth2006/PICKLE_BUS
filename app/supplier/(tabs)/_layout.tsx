import React from 'react';
import { Tabs } from 'expo-router';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { useAppStore } from '@/store/useAppStore';

export default function SupplierTabsLayout() {
  const supplierOrders = useAppStore((s) => s.supplierOrders);
  const newOrderCount = supplierOrders.filter((o) => o.status === 'NEW').length;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <BottomTabBar
          {...props}
          iconMap={{
            index: { icon: 'home-outline', activeIcon: 'home' },
            inventory: { icon: 'cube-outline', activeIcon: 'cube' },
            orders: {
              icon: 'clipboard-outline',
              activeIcon: 'clipboard',
              badgeCount: newOrderCount,
            },
            deliveries: { icon: 'car-outline', activeIcon: 'car' },
            more: { icon: 'ellipsis-horizontal', activeIcon: 'ellipsis-horizontal' },
          }}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="inventory" options={{ title: 'Inventory' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="deliveries" options={{ title: 'Deliveries' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
