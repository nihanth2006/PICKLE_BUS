import React from 'react';
import { Tabs } from 'expo-router';
import { NewManufacturerTabBar } from '@/components/navigation/newManufacturerTabBar';

export default function ManufacturerTabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <NewManufacturerTabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="newWorkflow" options={{ title: 'Workflow' }} />
      <Tabs.Screen name="newInventory" options={{ title: 'Inventory' }} />
      <Tabs.Screen name="newBusinessChat" options={{ title: 'Chat' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
      <Tabs.Screen name="notebook-digitization" options={{ href: null }} />
    </Tabs>
  );
}
