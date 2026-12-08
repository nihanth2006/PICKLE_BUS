import React, { useEffect } from 'react';
import { Stack, usePathname, useRouter } from 'expo-router';
import { Colors } from '@/constants/theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerLayout() {
  const router = useRouter();
  const pathname = usePathname();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const isLoggedInSupabaseMfg =
    isSupabaseConfigured() && Boolean(customerUser?.id) && !isAdmin;
  const isApproved = manufacturerProfile?.status === 'Approved';

  useEffect(() => {
    if (!isLoggedInSupabaseMfg) return;
    if (isApproved) return;
    const allowedUnapprovedPaths = [
      '/manufacturer/onboarding-status',
      '/manufacturer/profile',
    ];
    if (!allowedUnapprovedPaths.includes(pathname)) {
      router.replace('/manufacturer/onboarding-status');
    }
  }, [isLoggedInSupabaseMfg, isApproved, pathname, router]);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#300B0A' } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="onboarding-status" />
      <Stack.Screen name="products" />
      <Stack.Screen name="admin-approvals" />
      <Stack.Screen name="taste-submissions" />
      <Stack.Screen name="taste-approvals" />
      <Stack.Screen name="create-batch" />
      <Stack.Screen name="batch/[id]" />
      <Stack.Screen name="production/batches/[batchId]/index" />
      <Stack.Screen name="production/batches/[batchId]/reconciliation" />
      <Stack.Screen name="production/batches/[batchId]/release" />
      <Stack.Screen name="procurement" />
      <Stack.Screen name="supplier-marketplace" />
      <Stack.Screen name="quotation-comparison" />
      <Stack.Screen name="purchase-orders" />
      <Stack.Screen name="complaints" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="tools/packaging-inspection" />
      <Stack.Screen name="tools/invoice-ocr" />
      <Stack.Screen name="tools/cost-simulator" />
      <Stack.Screen name="tools/notebook-digitization" />
      <Stack.Screen name="demand-forecasting" />
      <Stack.Screen name="slow-moving-stock" />
      <Stack.Screen name="taste-complaint-classification" />
    </Stack>
  );
}
