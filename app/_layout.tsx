import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SplashScreen, Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  DMSerifDisplay_400Regular,
  DMSerifDisplay_400Regular_Italic,
} from '@expo-google-fonts/dm-serif-display';
import { BrandPalette, Colors, injectNewGlassStyles } from '@/constants/theme';
import { ToastBanner } from '@/components/common/ToastBanner';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { loadSavedLanguage } from '@/lib/i18n';
import '@/lib/i18n';
import { b2bSupabaseRepository } from '@/data/repositories/b2bSupabaseRepository';
import { useAppStore } from '@/store/useAppStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const router = useRouter();
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const customerUser = useAppStore((s) => s.customerUser);
  const role = useAppStore((s) => s.role);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    DMSerifDisplay_400Regular,
    DMSerifDisplay_400Regular_Italic,
  });

  useEffect(() => {
    injectNewGlassStyles();
  }, []);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    loadSavedLanguage().then((saved) => {
      if (saved) {
        setLanguage(saved);
      }
    }).catch(() => {});
  }, [setLanguage]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) {
      const store = useAppStore.getState();
      store.setAuthSessionStatus(
        store.isAuthenticated && store.customerUser ? 'authenticated' : 'unauthenticated'
      );
      return;
    }

    const isRecoveryRoute =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/reset-password') ||
        window.location.hash.includes('type=recovery') ||
        window.location.search.includes('type=recovery'));

    if (!isRecoveryRoute) {
      hydrateCustomerFromSupabase().catch(() => {});
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        useAppStore.getState().setPasswordRecoveryActive(true);
        if (
          Platform.OS === 'web' &&
          typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/reset-password')
        ) {
          router.replace('/reset-password');
        }
        return;
      }

      if (event === 'SIGNED_OUT') {
        useAppStore.getState().clearLocalAuthSession();
        return;
      }

      if (event === 'INITIAL_SESSION' && !session) {
        useAppStore.getState().clearLocalAuthSession();
        return;
      }

      if (
        event === 'SIGNED_IN' ||
        event === 'TOKEN_REFRESHED' ||
        (event === 'INITIAL_SESSION' && Boolean(session))
      ) {
        const onResetScreen =
          Platform.OS === 'web' &&
          typeof window !== 'undefined' &&
          window.location.pathname.startsWith('/reset-password');
        if (!onResetScreen && !useAppStore.getState().passwordRecoveryActive) {
          hydrateCustomerFromSupabase().catch(() => {});
        }
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [hydrateCustomerFromSupabase, router]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !customerUser?.id) return;
    const isB2B =
      role === 'supplier' ||
      role === 'manufacturer' ||
      customerUser.role === 'supplier' ||
      customerUser.role === 'manufacturer' ||
      Boolean(customerUser.isAdmin);
    if (!isB2B) return;

    useAppStore.getState().loadMarketplaceData().catch(() => {});

    const unsubscribe = b2bSupabaseRepository.subscribeToMarketplaceRealtime(
      customerUser.id,
      ({ table, notification }) => {
        const store = useAppStore.getState();
        store.loadMarketplaceData().catch(() => {});
        if (table === 'purchase_orders') {
          store.hydrateB2BFromSupabase().catch(() => {});
        }
        if (notification && !notification.isRead) {
          store.showToast(notification.title);
        }
      }
    );

    return () => {
      unsubscribe();
    };
  }, [customerUser?.id, customerUser?.role, customerUser?.isAdmin, role]);

  if (!fontsLoaded && !fontError) {
    return <View style={styles.loadingBg} />;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.frame}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding/splash" />
            <Stack.Screen name="onboarding/index" />
            <Stack.Screen name="onboarding/language" />
            <Stack.Screen name="onboarding/role-select" />
            <Stack.Screen name="auth/login" />
            <Stack.Screen name="auth/register" />
            <Stack.Screen name="reset-password" />
            <Stack.Screen name="customer" />
            <Stack.Screen name="supplier" />
            <Stack.Screen name="manufacturer" />
            <Stack.Screen name="shared/notifications" />
            <Stack.Screen name="shared/conversations" />
            <Stack.Screen name="shared/chat" />
            <Stack.Screen name="shared/chat-attachment" />
          </Stack>
          <ToastBanner />
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    position: 'relative',
  },
  loadingBg: {
    flex: 1,
    backgroundColor: BrandPalette.warmCream,
  },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: BrandPalette.warmCream,
    overflow: 'hidden',
    borderLeftWidth: Platform.OS === 'web' ? 1 : 0,
    borderRightWidth: Platform.OS === 'web' ? 1 : 0,
    borderColor: '#D1D5DB',
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 0 32px rgba(17, 24, 39, 0.10)',
        } as any)
      : {}),
  },
});
