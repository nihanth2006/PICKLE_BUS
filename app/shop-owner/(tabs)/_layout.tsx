import React from 'react';
import { Tabs } from 'expo-router';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';
import { useAppStore } from '@/store/useAppStore';

export default function ShopOwnerTabsLayout() {
  const outletRequests = useAppStore((s) => s.outletRequests || []);
  const pendingRequests = outletRequests.filter((r) => r.status === 'NEW' || r.status === 'REVISED_OFFER_SENT').length;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <BottomTabBar
          {...props}
          iconMap={{
            index: { icon: 'home-outline', activeIcon: 'home' },
            'newIncomingRequests': { icon: 'notifications-outline', activeIcon: 'notifications', badgeCount: pendingRequests },
            'newRequestPickles': { icon: 'add-circle-outline', activeIcon: 'add-circle' },
            'newPurchaseBills': { icon: 'receipt-outline', activeIcon: 'receipt' },
            'newMyOrders': { icon: 'cart-outline', activeIcon: 'cart' },
            'newMyShop': { icon: 'storefront-outline', activeIcon: 'storefront' },
          }}
        />
      )}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="newIncomingRequests" options={{ title: 'Requests' }} />
      <Tabs.Screen name="newRequestPickles" options={{ title: 'Request' }} />
      <Tabs.Screen name="newPurchaseBills" options={{ title: 'Bills' }} />
      <Tabs.Screen name="newMyOrders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="newMyShop" options={{ title: 'Shop' }} />
    </Tabs>
  );
}
