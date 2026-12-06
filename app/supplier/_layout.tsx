import { Stack } from 'expo-router';
import { Colors } from '@/constants/theme';

export default function SupplierLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="publish-raw-material" />
      <Stack.Screen name="incoming-requests" />
      <Stack.Screen name="add-ingredient" />
      <Stack.Screen name="edit-ingredient/[id]" />
      <Stack.Screen name="ingredient/[id]" />
      <Stack.Screen name="stock-update/[id]" />
      <Stack.Screen name="quotations" />
      <Stack.Screen name="quotation/[id]" />
      <Stack.Screen name="order/[id]" />
      <Stack.Screen name="dispatch/[id]" />
      <Stack.Screen name="quality" />
      <Stack.Screen name="quality-certificates/[id]" />
      <Stack.Screen name="invoices" />
      <Stack.Screen name="analytics" />
      <Stack.Screen name="profile" />
    </Stack>
  );
}
