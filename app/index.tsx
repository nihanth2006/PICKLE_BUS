import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAppStore } from '@/store/useAppStore';
import { resolveRootStartupRoute } from '@/services/newSplashTimeline';

export default function EntryIndex() {
  const passwordRecoveryActive = useAppStore((s) => s.passwordRecoveryActive);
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

  if (!checkedWebCallback) {
    return <View style={{ flex: 1, backgroundColor: '#FFF2D9' }} />;
  }

  const targetRoute = resolveRootStartupRoute({ autostartSkip });
  return <Redirect href={targetRoute} />;
}
