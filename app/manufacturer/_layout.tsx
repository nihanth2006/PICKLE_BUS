import React, { useEffect } from 'react';
import { Stack, usePathname, useRouter } from 'expo-router';
import { Colors } from '@/constants/theme';
import { ManufacturerThemePalette } from '@/components/common/newManufacturerThemeCanvas';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { useProtectedRoleGuard } from '@/services/newAuthSecurityGuard';

export default function ManufacturerLayout() {
  useProtectedRoleGuard('manufacturer');

  const router = useRouter();
  const pathname = usePathname();
  const authSessionStatus = useAppStore((s) => s.authSessionStatus);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const isLoggedInSupabaseMfg =
    isSupabaseConfigured() &&
    authSessionStatus === 'authenticated' &&
    Boolean(customerUser?.id) &&
    !isAdmin;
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
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: isAdmin ? Colors.cream : ManufacturerThemePalette.creamBase,
        },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="newSupplierHub" />
      <Stack.Screen name="newSupplierIngredientDetails" />
      <Stack.Screen name="newMyIngredientRequests" />
      <Stack.Screen name="newManufacturerChatInbox" />
      <Stack.Screen name="newManufacturerChatConversation" />
      <Stack.Screen name="newOpenRequests" />
      <Stack.Screen name="newOpenRequestDetails" />
      <Stack.Screen name="newCreateOpenRequest" />
      <Stack.Screen name="newBatchDetails" />
      <Stack.Screen name="newVerifiedBatches" />
      <Stack.Screen name="newBatchRecipeVerification" />
      <Stack.Screen name="newRecipeManagement" />
      <Stack.Screen name="newRecipeDetails" />
      <Stack.Screen name="newRecipeVersion" />
      <Stack.Screen name="newMonthlySalesPlanner" />
      <Stack.Screen name="newPurchaseOrders" />
      <Stack.Screen name="newPurchaseOrderDetails" />
      <Stack.Screen name="newDeliveries" />
      <Stack.Screen name="newDeliveryDetails" />
      <Stack.Screen name="newMaterialReceiving" />
      <Stack.Screen name="newRawMaterialInventory" />
      <Stack.Screen name="newProductionManagement" />
      <Stack.Screen name="newPreservationManagement" />
      <Stack.Screen name="newQualityFinishedStock" />
      <Stack.Screen name="newCustomerExploreStock" />
      <Stack.Screen name="newOutStockManagement" />
      <Stack.Screen name="newCustomerOrders" />
      <Stack.Screen name="newCustomerOrderDetails" />
      <Stack.Screen name="onboarding-status" />
      <Stack.Screen name="admin-approvals" />
      <Stack.Screen name="newBiDashboard" />
      <Stack.Screen name="taste-submissions" />
      <Stack.Screen name="taste-approvals" />
      <Stack.Screen name="complaints" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="tools/cost-simulator" />
      <Stack.Screen name="tools/notebook-digitization" />
      <Stack.Screen name="demand-forecasting" />
      <Stack.Screen name="taste-complaint-classification" />
    </Stack>
  );
}
