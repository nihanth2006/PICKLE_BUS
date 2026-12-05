import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SplashScreen, Stack } from 'expo-router';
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
import { Colors } from '@/constants/theme';
import { ToastBanner } from '@/components/common/ToastBanner';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    DMSerifDisplay_400Regular,
    DMSerifDisplay_400Regular_Italic,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) return;
    hydrateCustomerFromSupabase().catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        hydrateCustomerFromSupabase().catch(() => {});
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [hydrateCustomerFromSupabase]);

  if (!fontsLoaded && !fontError) {
    return <View style={styles.loadingBg} />;
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <View style={styles.frame}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.cream } }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding/splash" />
            <Stack.Screen name="onboarding/index" />
            <Stack.Screen name="onboarding/language" />
            <Stack.Screen name="onboarding/role-select" />
            <Stack.Screen name="auth/login" />
            <Stack.Screen name="auth/register" />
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
    backgroundColor: '#E7E7E2',
  },
  loadingBg: {
    flex: 1,
    backgroundColor: Colors.darkGreen,
  },
  frame: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    backgroundColor: Colors.cream,
    overflow: 'hidden',
  },
});
