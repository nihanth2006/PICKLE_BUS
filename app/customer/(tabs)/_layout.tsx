import React from 'react';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';

export default function CustomerTabsLayout() {
  const { t } = useTranslation();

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
      <Tabs.Screen name="index" options={{ title: t('customer.navigation.home', 'Home') }} />
      <Tabs.Screen name="explore" options={{ title: t('customer.navigation.explore', 'Explore') }} />
      <Tabs.Screen name="taste" options={{ title: t('customer.navigation.taste', 'Taste') }} />
      <Tabs.Screen name="profile" options={{ title: t('customer.navigation.profile', 'Profile') }} />
    </Tabs>
  );
}

