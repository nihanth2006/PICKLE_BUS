import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Redirect } from 'expo-router';
import { BrandPalette } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { resolveRootStartupRoute } from '@/services/newSplashTimeline';
import { resolveAuthenticatedHomeRoute } from '@/services/newAuthSessionHelper';

export default function EntryIndex() {
  const passwordRecoveryActive = useAppStore((s) => s.passwordRecoveryActive);
  const hasHydrated = useAppStore((s) => s._hasHydrated);
  const authSessionStatus = useAppStore((s) => s.authSessionStatus);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const customerUser = useAppStore((s) => s.customerUser);
  const role = useAppStore((s) => s.role);
  const authorizedRoles = useAppStore((s) => s.authorizedRoles);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const [checkedWebCallback, setCheckedWebCallback] = useState(Platform.OS !== 'web');
  const [autostartSkip, setAutostartSkip] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      setCheckedWebCallback(true);
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const hashParams = new URLSearchParams(hashRaw);

    if (searchParams.get('autostart') === '1') {
      setAutostartSkip(true);
    }

    const linkType = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();
    const hasCode = Boolean(searchParams.get('code'));
    const hasTokenHash = Boolean(searchParams.get('token_hash') || hashParams.get('token_hash'));
    const hasAccessToken = Boolean(hashParams.get('access_token'));
    const hasError = Boolean(
      hashParams.get('error') ||
        searchParams.get('error') ||
        hashParams.get('error_code') ||
        searchParams.get('error_code')
    );

    if (linkType === 'invite' || searchParams.get('invited') === '1') {
      window.location.replace(
        `${window.location.origin}/auth/login${window.location.search}${window.location.hash}`
      );
      return;
    }

    if (
      linkType === 'recovery' ||
      passwordRecoveryActive ||
      hasCode ||
      hasTokenHash ||
      hasError ||
      (hasAccessToken && linkType !== 'signup' && linkType !== 'magiclink')
    ) {
      window.location.replace(
        `${window.location.origin}/reset-password${window.location.search}${window.location.hash}`
      );
      return;
    }

    setCheckedWebCallback(true);
  }, [passwordRecoveryActive]);

  const waitingForSessionCheck =
    !checkedWebCallback ||
    !hasHydrated ||
    authSessionStatus === 'idle' ||
    authSessionStatus === 'hydrating';

  if (waitingForSessionCheck) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#FFFDF7',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator size="small" color={BrandPalette.emerald} />
      </View>
    );
  }

  // Restore valid authenticated sessions directly to the active role dashboard
  const restoredDashboard = resolveAuthenticatedHomeRoute({
    isAuthenticated,
    hasUser: Boolean(customerUser),
    role,
    authorizedRoles,
    manufacturerApprovalStatus: manufacturerProfile?.status ?? null,
  });

  if (restoredDashboard) {
    return <Redirect href={restoredDashboard} />;
  }

  const targetRoute = resolveRootStartupRoute({ autostartSkip });
  return <Redirect href={targetRoute} />;
}
