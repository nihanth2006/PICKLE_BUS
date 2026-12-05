import React from 'react';
import { Tabs } from 'expo-router';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { useAppStore } from '@/store/useAppStore';
import { TRANSLATIONS } from '@/constants/i18n';

export default function CustomerTabsLayout() {
  const language = useAppStore((s) => s.language);
  const t = TRANSLATIONS[language];

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <BottomTabBar
          {...props}
          iconMap={{
            index: { icon: 'home-outline', activeIcon: 'home' },
            explore: { icon: 'search-outline', activeIcon: 'search' },
            taste: { icon: 'star-outline', activeIcon: 'star' },
            profile: { icon: 'person-outline', activeIcon: 'person' },
          }}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: t.home }} />
      <Tabs.Screen name="explore" options={{ title: t.explore }} />
      <Tabs.Screen name="taste" options={{ title: 'Taste' }} />
      <Tabs.Screen name="profile" options={{ title: t.profile }} />
    </Tabs>
  );
}

