import React from 'react';
import { Tabs } from 'expo-router';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';

export default function ManufacturerTabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <BottomTabBar
          {...props}
          iconMap={{
            index: { icon: 'home-outline', activeIcon: 'home' },
            newBusinessChat: { icon: 'chatbubbles-outline', activeIcon: 'chatbubbles' },
            'notebook-digitization': { icon: 'journal-outline', activeIcon: 'journal' },
            more: { icon: 'ellipsis-horizontal', activeIcon: 'ellipsis-horizontal' },
          }}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="newBusinessChat" options={{ title: 'Chat' }} />
      <Tabs.Screen name="notebook-digitization" options={{ title: 'Notebook OCR' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}
