import React from 'react';
import { Tabs } from 'expo-router';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerTabsLayout() {
  const batches = useAppStore((s) => s.batches);
  const reviewCount = batches.filter(
    (b) => b.status === 'QUALITY REVIEW' || b.status === 'AWAITING APPROVAL'
  ).length;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <BottomTabBar
          {...props}
          iconMap={{
            index: { icon: 'home-outline', activeIcon: 'home' },
            production: {
              icon: 'flask-outline',
              activeIcon: 'flask',
              badgeCount: reviewCount,
            },
            inventory: { icon: 'cube-outline', activeIcon: 'cube' },
            'notebook-digitization': { icon: 'journal-outline', activeIcon: 'journal' },
            more: { icon: 'ellipsis-horizontal', activeIcon: 'ellipsis-horizontal' },
          }}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="production" options={{ title: 'Production' }} />
      <Tabs.Screen name="inventory" options={{ title: 'Inventory' }} />
      <Tabs.Screen name="notebook-digitization" options={{ title: 'Notebook OCR' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
