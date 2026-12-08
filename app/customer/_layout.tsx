import { Stack } from 'expo-router';
import { Colors } from '@/constants/theme';

export default function CustomerLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#300B0A' } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="product/[id]" />
      <Stack.Screen name="taste-results" />
      <Stack.Screen name="cart" />
      <Stack.Screen name="checkout" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="order-confirmation" />
      <Stack.Screen name="order/[id]" />
      <Stack.Screen name="tracking/[id]" />
      <Stack.Screen name="returns" />
      <Stack.Screen name="complaints" />
      <Stack.Screen name="support" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="wishlist" />
      <Stack.Screen name="orders" />
      <Stack.Screen name="addresses" />
      <Stack.Screen name="taste-feedback" />
      <Stack.Screen name="avakaya-story" />
    </Stack>
  );
}
