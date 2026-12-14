import { Stack } from 'expo-router';
import { Colors } from '@/constants/theme';

export default function ShopOwnerLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.cream },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="newMyShop" />
      <Stack.Screen name="newIncomingRequests" />
      <Stack.Screen name="newRequestPickles" />
      <Stack.Screen name="newPurchaseBills" />
      <Stack.Screen name="newMyOrders" />
    </Stack>
  );
}
