import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  Radii,
  Shadows,
} from '@/constants/theme';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';
import { LoginFormValues, loginSchema } from '@/services';
import {
  type AuthPortalRole,
  getRolePortalMeta,
  parsePortalRoleParam,
  resolveDashboardRouteForRole,
  resolvePostLoginRoute,
} from '@/services/authRoleRouting';
import { TRANSLATIONS } from '@/constants/i18n';
import { supabase } from '@/lib/supabase';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { IMAGES } from '@/data/mock/images';
import { ManufacturerApplicationStatus, Role } from '@/types';
import { resolveAuthenticatedHomeRoute } from '@/services/newAuthSessionHelper';

const WORKSPACE_META: Record<
  Role,
  {
    title: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
    iconBg: string;
    iconColor: string;
  }
> = {
  customer: {
    title: 'Customer Pantry',
    subtitle: 'Discover authentic pickles, track orders & taste profile',
    icon: 'cart-outline',
    iconBg: '#FFF3C4',
    iconColor: '#134E18',
  },
  supplier: {
    title: 'FPO / Supplier Workspace',
    subtitle: 'Manage farm lots, quotations, dispatches & settlements',
    icon: 'cube-outline',
    iconBg: '#DCFCE7',
    iconColor: '#14531A',
  },
  manufacturer: {
    title: 'Manufacturer Workspace',
    subtitle: 'Batch production, quality control & procurement intelligence',
    icon: 'flask-outline',
    iconBg: '#FEE2E2',
    iconColor: '#991B1B',
  },
  shop_owner: {
    title: 'Shop Owner Workspace',
    subtitle: 'Request pickle packets, review offers & manage retail bills',
    icon: 'storefront-outline',
    iconBg: '#DBEAFE',
    iconColor: '#1E40AF',
  },
  verification_admin: {
    title: 'Manufacturer Approval Dashboard',
    subtitle: 'Inspect KYC, FSSAI certificates & approve manufacturers',
    icon: 'shield-checkmark-outline',
    iconBg: '#FFF3C4',
    iconColor: '#92400E',
  },
};

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string | string[] }>();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const language = useAppStore((s) => s.language);
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const setAuthorizedRoles = useAppStore((s) => s.setAuthorizedRoles);
  const setSupplierProfile = useAppStore((s) => s.setSupplierProfile);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);
  const authSessionStatus = useAppStore((s) => s.authSessionStatus);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const customerUser = useAppStore((s) => s.customerUser);
  const currentRole = useAppStore((s) => s.role);
  const authorizedRoles = useAppStore((s) => s.authorizedRoles);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const passwordRecoveryActive = useAppStore((s) => s.passwordRecoveryActive);

  const [selectedPortal, setSelectedPortal] = useState<AuthPortalRole>(() =>
    parsePortalRoleParam(params.role)
  );
  const [navigating, setNavigating] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Multi-role workspace selector state (populated only after Supabase authorization succeeds)
  const [availableWorkspaces, setAvailableWorkspaces] = useState<Role[] | null>(null);
  const [mfgStatus, setMfgStatus] = useState<ManufacturerApplicationStatus | null>(null);

  // Invite / password recovery onboarding modal (for invited Verification Admins & reset links)
  const [inviteSetupOpen, setInviteSetupOpen] = useState(false);
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteConfirmPassword, setInviteConfirmPassword] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedPortal(parsePortalRoleParam(params.role));
    setAuthError(null);
  }, [params.role]);

  useFocusEffect(
    useCallback(() => {
      setNavigating(false);
    }, [])
  );

  // If a valid authenticated session is already active, route straight to the user's dashboard
  useEffect(() => {
    if (
      authSessionStatus !== 'authenticated' ||
      submitting ||
      inviteSetupOpen ||
      passwordRecoveryActive ||
      availableWorkspaces !== null
    ) {
      return;
    }
    const targetRoute = resolveAuthenticatedHomeRoute({
      isAuthenticated,
      hasUser: Boolean(customerUser),
      role: currentRole,
      authorizedRoles,
      manufacturerApprovalStatus: manufacturerProfile?.status ?? null,
    });
    if (targetRoute) {
      router.replace(targetRoute);
    }
  }, [
    authSessionStatus,
    isAuthenticated,
    customerUser,
    currentRole,
    authorizedRoles,
    manufacturerProfile?.status,
    submitting,
    inviteSetupOpen,
    passwordRecoveryActive,
    availableWorkspaces,
    router,
  ]);

  const triggerTransitionThen = useCallback((action: () => void) => {
    setNavigating(true);
    action();
  }, []);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const navigateToRoleWorkspace = useCallback(
    (
      targetRole: Role,
      manufacturerApprovalStatus: ManufacturerApplicationStatus | null
    ) => {
      signIn(targetRole);
      router.replace(resolveDashboardRouteForRole(targetRole, manufacturerApprovalStatus));
    },
    [router, signIn]
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !supabase) return;
    const client = supabase;
    const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
    const hashParams = new URLSearchParams(hashRaw);
    const searchParams = new URLSearchParams(window.location.search);

    if (searchParams.get('reset') === 'success') {
      setAuthSuccess('Password updated successfully. Sign in with your new password.');
      window.history.replaceState({}, document.title, window.location.pathname);
      return;
    }

    const errorParam = hashParams.get('error') || searchParams.get('error');
    const errorDescription = hashParams.get('error_description') || searchParams.get('error_description');
    if (errorParam) {
      window.history.replaceState({}, document.title, window.location.pathname);
      const readable = errorDescription
        ? decodeURIComponent(errorDescription.replace(/\+/g, ' '))
        : 'The password reset or invitation link has expired or is invalid. Please request a new link.';
      setAuthError(readable);
      return;
    }

    const accessToken = hashParams.get('access_token');
    const refreshToken = hashParams.get('refresh_token');
    const tokenHash = searchParams.get('token_hash');
    const linkType = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();

    if (linkType === 'recovery') {
      window.location.replace(
        `${window.location.origin}/reset-password${window.location.search}${window.location.hash}`
      );
      return;
    }

    const isInvite = linkType === 'invite' || searchParams.get('invited') === '1';

    if (accessToken && refreshToken) {
      client.auth
        .setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error }) => {
          window.history.replaceState({}, document.title, window.location.pathname);
          if (!error && isInvite) {
            setInviteSetupOpen(true);
          }
        })
        .catch(() => {});
    } else if (tokenHash && linkType === 'invite') {
      client.auth
        .verifyOtp({
          token_hash: tokenHash,
          type: 'invite',
        })
        .then(({ error }) => {
          window.history.replaceState({}, document.title, window.location.pathname);
          if (!error) {
            setInviteSetupOpen(true);
          }
        })
        .catch(() => {});
    } else if (isInvite) {
      client.auth
        .getSession()
        .then(({ data }) => {
          window.history.replaceState({}, document.title, window.location.pathname);
          if (data.session) {
            setInviteSetupOpen(true);
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleCompleteInvitePassword = async () => {
    setInviteError(null);
    if (invitePassword.length < 8) {
      setInviteError('Choose a password with at least 8 characters.');
      return;
    }
    if (invitePassword !== inviteConfirmPassword) {
      setInviteError('Passwords do not match.');
      return;
    }

    setInviteBusy(true);
    try {
      const updateRes = await customerSupabaseRepository.updatePassword(invitePassword);
      if (!updateRes.ok) {
        setInviteError(updateRes.error ?? 'Unable to save password.');
        return;
      }

      await hydrateCustomerFromSupabase();
      const latest = useAppStore.getState();
      const resolvedRoles =
        latest.authorizedRoles.length > 0 ? latest.authorizedRoles : (['customer'] as Role[]);
      const resolvedMfgStatus = latest.manufacturerProfile?.status ?? null;

      setInviteSetupOpen(false);
      setInvitePassword('');
      setInviteConfirmPassword('');
      showToast('Password saved. Opening your MA INTI PACHALLU workspace.');

      if (resolvedRoles.length > 1) {
        triggerTransitionThen(() => {
          setMfgStatus(resolvedMfgStatus);
          setAvailableWorkspaces(resolvedRoles);
        });
        return;
      }

      triggerTransitionThen(() => {
        navigateToRoleWorkspace(resolvedRoles[0] ?? 'customer', resolvedMfgStatus);
      });
    } finally {
      setInviteBusy(false);
    }
  };

  const onSubmit = async (values: LoginFormValues) => {
    if (navigating) return;
    setAuthError(null);

    if (customerSupabaseRepository.isConfigured()) {
      setSubmitting(true);
      try {
        const res = await customerSupabaseRepository.signInCustomer(
          values.identifier,
          values.password
        );
        if (res.error || !res.user) {
          const msg = res.error ?? 'Invalid email or password';
          setAuthError(msg);
          showToast(msg);
          return;
        }

        setCustomerUser(res.user);
        setAuthorizedRoles(res.authorizedRoles);
        setSupplierProfile(res.supplierProfile);

        await hydrateCustomerFromSupabase();
        const latestState = useAppStore.getState();
        const resolvedRoles =
          latestState.authorizedRoles.length > 0
            ? latestState.authorizedRoles
            : res.authorizedRoles;
        const resolvedMfgStatus =
          latestState.manufacturerProfile?.status ?? res.manufacturerStatus;

        const resolution = resolvePostLoginRoute({
          selectedPortal,
          authorizedRoles: resolvedRoles,
          manufacturerApprovalStatus: resolvedMfgStatus,
        });

        if (!resolution.allowed) {
          useAppStore.getState().signOut();
          setAuthError(resolution.reason);
          showToast(resolution.reason);
          return;
        }

        showToast(`Welcome back, ${res.user.fullName}`);

        if (resolution.kind === 'multi_workspace') {
          triggerTransitionThen(() => {
            setMfgStatus(resolvedMfgStatus);
            setAvailableWorkspaces(resolution.roles);
          });
          return;
        }

        triggerTransitionThen(() => {
          navigateToRoleWorkspace(resolution.role, resolvedMfgStatus);
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Offline prototype fallback only when Supabase credentials are not configured
    const resolution = resolvePostLoginRoute({
      selectedPortal,
      authorizedRoles: ['customer'],
      manufacturerApprovalStatus: null,
    });
    if (!resolution.allowed || resolution.kind !== 'dashboard') {
      const deniedMsg = !resolution.allowed
        ? resolution.reason
        : 'Access denied for selected role.';
      setAuthError(deniedMsg);
      showToast(deniedMsg);
      return;
    }

    const email = values.identifier.trim().toLowerCase();
    const emailName = email.split('@')[0] || 'User';
    const fullName =
      emailName
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'User';
    setCustomerUser({
      id: `demo-${email}`,
      email,
      fullName,
      role: 'customer',
      authorizedRoles: ['customer'],
    });
    setAuthorizedRoles(['customer']);
    showToast('Signed in (offline mode)');
    triggerTransitionThen(() => {
      navigateToRoleWorkspace('customer', null);
    });
  };

  const handleOpenForgotPassword = () => {
    setResetEmail(getValues('identifier') || '');
    setResetFeedback(null);
    setForgotOpen(true);
  };

  const handleSendPasswordReset = async () => {
    const trimmed = resetEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setResetFeedback({ ok: false, text: 'Enter a valid registered email address.' });
      return;
    }
    setResetBusy(true);
    setResetFeedback(null);
    const res = await customerSupabaseRepository.resetPasswordForEmail(trimmed);
    setResetBusy(false);
    if (res.ok) {
      setResetFeedback({
        ok: true,
        text: 'Password reset link sent. Check your inbox and spam folder.',
      });
    } else {
      setResetFeedback({
        ok: false,
        text: res.error ?? 'Unable to send password reset email.',
      });
    }
  };

  const frameWidth = Math.min(windowWidth, 460);
  const frameHeight = windowHeight;
  const sideSafeInset = Math.max(26, Math.round(frameWidth * 0.076));
  const topSafeInset = Math.max(insets.top + 10, Math.round(frameHeight * 0.078));
  const bottomSafeInset = Math.max(insets.bottom + 14, Math.round(frameHeight * 0.088));
  const innerSafeHeight = Math.max(460, frameHeight - topSafeInset - bottomSafeInset);
  const isCompactScreen = innerSafeHeight < 650 || frameWidth < 375;

  const brandBlock = (
    <View style={styles.brandLockup}>
      <View style={[styles.brandJarBadge, isCompactScreen && styles.brandJarBadgeCompact]}>
        <Image
          source={{ uri: IMAGES.brandJar }}
          style={styles.brandJarImg}
          contentFit="cover"
        />
      </View>
      <View style={styles.brandTextCol}>
        <Text style={styles.brandTelugu} numberOfLines={1}>
          మా ఇంటి పచ్చళ్ళు
        </Text>
        <Text
          style={[styles.brandEnglish, isCompactScreen && styles.brandEnglishCompact]}
          numberOfLines={1}
        >
          MA INTI PACHALLU
        </Text>
        <View style={styles.brandSubRow}>
          <View style={styles.brandGoldRule} />
          <Text style={styles.brandPicklePro}>PicklePro</Text>
          <View style={styles.brandGoldRule} />
        </View>
      </View>
    </View>
  );

  if (availableWorkspaces && availableWorkspaces.length > 1) {
    return (
      <View style={styles.royalFrameRoot}>
        <Image
          source={{ uri: '/assets/aistudio/Ornate_Gold_and_Green_Shield_Frame_1__1300bce9.png' }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
          pointerEvents="none"
        />
        <View
          style={[
            styles.greenInnerSafeFrame,
            {
              paddingTop: topSafeInset,
              paddingBottom: bottomSafeInset,
              paddingHorizontal: sideSafeInset,
            },
          ]}
        >
          <ScrollView
            style={styles.root}
            contentContainerStyle={styles.scrollInner}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.brandCenterWrap}>{brandBlock}</View>

            <View style={styles.kickerRow}>
              <Ionicons name="leaf" size={14} color="#86EFAC" style={styles.kickerLeafLeft} />
              <View style={styles.kickerPill}>
                <Text style={styles.kickerPillText}>AUTHORIZED WORKSPACES</Text>
              </View>
              <Ionicons name="leaf" size={14} color="#86EFAC" />
            </View>

            <Text style={styles.title}>Select where to continue</Text>
            <Text style={styles.subtitle}>
              Your account has access to multiple MA INTI PACHALLU workspaces. Choose one to open.
            </Text>

            <View style={styles.flourishRow}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0)', '#E5B94C']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.flourishLine}
              />
              <View style={styles.flourishDiamond} />
              <LinearGradient
                colors={['#E5B94C', 'rgba(255, 255, 255, 0)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.flourishLine}
              />
            </View>

            <View style={styles.workspaceList}>
              {availableWorkspaces.map((wsRole) => {
                const meta = WORKSPACE_META[wsRole];
                const mfgBadgeLabel =
                  wsRole === 'manufacturer'
                    ? mfgStatus === 'Approved'
                      ? 'APPROVED'
                      : (mfgStatus ?? 'PENDING').toUpperCase()
                    : null;

                return (
                  <Pressable
                    key={wsRole}
                    onPress={() => navigateToRoleWorkspace(wsRole, mfgStatus)}
                    style={({ pressed }) => [styles.workspaceCard, pressed && styles.pressed]}
                  >
                    <View style={[styles.workspaceIconBox, { backgroundColor: meta.iconBg }]}>
                      <Ionicons name={meta.icon} size={22} color={meta.iconColor} />
                    </View>
                    <View style={styles.workspaceCopy}>
                      <View style={styles.workspaceTitleRow}>
                        <Text style={styles.workspaceTitle}>{meta.title}</Text>
                        {mfgBadgeLabel && (
                          <StatusBadge
                            label={mfgBadgeLabel}
                            tone={mfgStatus === 'Approved' ? 'green' : 'amber'}
                          />
                        )}
                      </View>
                      <Text style={styles.workspaceSub}>{meta.subtitle}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#134E18" />
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                setAvailableWorkspaces(null);
                setNavigating(false);
                useAppStore.getState().signOut();
              }}
              style={styles.switchAccountBtn}
            >
              <Text style={styles.switchAccountText}>Sign in with a different account</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.royalFrameRoot}>
      <Image
        source={{ uri: '/assets/aistudio/Ornate_Gold_and_Green_Shield_Frame_1__1300bce9.png' }}
        style={StyleSheet.absoluteFill}
        contentFit="fill"
        pointerEvents="none"
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Complete Sign In container strictly inside the deep-green inner area */}
        <View
          style={[
            styles.greenInnerSafeFrame,
            {
              paddingTop: topSafeInset,
              paddingBottom: bottomSafeInset,
              paddingHorizontal: sideSafeInset,
            },
          ]}
        >
          <ScrollView
            style={styles.root}
            contentContainerStyle={styles.scrollInner}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* 1. HEADER SECTION (Language Top-Right + Centered Logo + Heading + Description) */}
            <View style={styles.headerSection}>
              <View style={styles.topRow}>
                <Pressable
                  onPress={() => router.push('/onboarding/language')}
                  style={({ pressed }) => [styles.langPill, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel="Change app language"
                  testID="login-language-btn"
                >
                  <Ionicons name="language-outline" size={13} color="#FFF7DF" />
                  <Text style={styles.langPillText}>Language</Text>
                </Pressable>
              </View>

              <View style={[styles.brandCenterWrap, isCompactScreen && styles.brandCenterWrapCompact]}>
                {brandBlock}
              </View>

              <View style={styles.kickerRow}>
                <Ionicons name="leaf" size={14} color="#86EFAC" style={styles.kickerLeafLeft} />
                <View style={styles.kickerPill}>
                  <Text style={styles.kickerPillText}>
                    {selectedPortal === 'auto'
                      ? 'UNIFIED SIGN IN'
                      : `${getRolePortalMeta(selectedPortal).shortLabel.toUpperCase()} PORTAL`}
                  </Text>
                </View>
                <Ionicons name="leaf" size={14} color="#86EFAC" />
              </View>

              <Text
                style={[styles.title, isCompactScreen && styles.titleCompact]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {selectedPortal === 'auto'
                  ? 'Welcome back.'
                  : getRolePortalMeta(selectedPortal).loginContextTitle}
              </Text>

              <Text style={[styles.subtitle, isCompactScreen && styles.subtitleCompact]}>
                {selectedPortal === 'auto'
                  ? 'Sign in with your email and password. We automatically open your authorized workspace.'
                  : getRolePortalMeta(selectedPortal).loginContextSubtitle}
              </Text>

              <View style={styles.flourishRow}>
                <LinearGradient
                  colors={['rgba(255, 255, 255, 0)', '#E5B94C']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.flourishLine}
                />
                <View style={styles.flourishDiamond} />
                <LinearGradient
                  colors={['#E5B94C', 'rgba(255, 255, 255, 0)']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.flourishLine}
                />
              </View>
            </View>

            {/* Auth status feedback inside green safe frame */}
            {authSuccess && (
              <View style={styles.successBanner}>
                <Ionicons name="checkmark-circle" size={17} color="#134E18" />
                <Text style={styles.successBannerText}>{authSuccess}</Text>
              </View>
            )}

            {authError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={17} color="#991B1B" />
                <Text style={styles.errorBannerText}>{authError}</Text>
              </View>
            )}

            {/* 2. SOLID WARM IVORY/CREAM LOGIN CARD WITH GOLD OUTLINE & GREEN INPUT BORDERS */}
            <View style={[styles.creamLoginCard, isCompactScreen && styles.creamLoginCardCompact]}>
              <View style={[styles.fieldGroup, isCompactScreen && styles.fieldGroupCompact]}>
                <View style={styles.labelRow}>
                  <Ionicons name="mail-outline" size={14} color="#14531A" />
                  <Text style={styles.label}>Email address</Text>
                </View>
                <Controller
                  control={control}
                  name="identifier"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={(text) => {
                        if (authError) setAuthError(null);
                        onChange(text);
                      }}
                      onBlur={onBlur}
                      placeholder="name@company.in"
                      placeholderTextColor="#6B7280"
                      autoCapitalize="none"
                      keyboardType="email-address"
                      autoComplete="email"
                      style={[
                        styles.input,
                        isCompactScreen && styles.inputCompact,
                        errors.identifier && styles.inputError,
                      ]}
                    />
                  )}
                />
                {errors.identifier && (
                  <Text style={styles.errorText}>{errors.identifier.message}</Text>
                )}
              </View>

              <View style={[styles.fieldGroup, isCompactScreen && styles.fieldGroupCompact]}>
                <View style={styles.labelRow}>
                  <Ionicons name="lock-closed" size={14} color="#14531A" />
                  <Text style={styles.label}>Password</Text>
                </View>
                <View
                  style={[
                    styles.passwordBox,
                    isCompactScreen && styles.inputCompact,
                    errors.password && styles.inputError,
                  ]}
                >
                  <Controller
                    control={control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        value={value}
                        onChangeText={(text) => {
                          if (authError) setAuthError(null);
                          onChange(text);
                        }}
                        onBlur={onBlur}
                        placeholder="Enter your password"
                        placeholderTextColor="#6B7280"
                        secureTextEntry={!showPassword}
                        autoComplete="password"
                        style={styles.passwordInput}
                      />
                    )}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <View style={styles.showBtnRow}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={16}
                        color="#14531A"
                      />
                      <Text style={styles.showBtn}>{showPassword ? 'Hide' : 'Show'}</Text>
                    </View>
                  </Pressable>
                </View>
                {errors.password && (
                  <Text style={styles.errorText}>{errors.password.message}</Text>
                )}
              </View>

              <Pressable
                onPress={handleOpenForgotPassword}
                style={[styles.forgotBtn, isCompactScreen && styles.forgotBtnCompact]}
                accessibilityRole="button"
                accessibilityLabel="Forgot password"
              >
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  void handleSubmit(onSubmit)();
                }}
                disabled={submitting || navigating}
                accessibilityRole="button"
                accessibilityLabel={TRANSLATIONS[language].signInSecurely}
                testID="login-submit-btn"
                style={({ pressed }) => [
                  styles.signInBtn,
                  isCompactScreen && styles.signInBtnCompact,
                  (submitting || navigating) && styles.signInBtnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {submitting || navigating ? (
                  <ActivityIndicator size="small" color="#FFF7DF" />
                ) : (
                  <Ionicons name="shield-checkmark-outline" size={17} color="#FFF7DF" />
                )}
                <Text style={styles.signInBtnText}>
                  {TRANSLATIONS[language].signInSecurely}
                </Text>
              </Pressable>
            </View>

            {/* 3. COMPACT GOLD-OUTLINED CREATE ACCOUNT SECTION (strictly inside green) */}
            <View style={[styles.createAccountBox, isCompactScreen && styles.createAccountBoxCompact]}>
              <View style={styles.createAccountTopRow}>
                <View style={styles.createAccountLeft}>
                  <Ionicons name="person-add-outline" size={17} color="#FFF3C4" />
                  <Text style={[styles.bottomText, isCompactScreen && styles.bottomTextCompact]}>
                    New to MA INTI PACHALLU?
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    const regRole =
                      selectedPortal === 'customer' ||
                      selectedPortal === 'supplier' ||
                      selectedPortal === 'manufacturer'
                        ? selectedPortal
                        : undefined;
                    triggerTransitionThen(() =>
                      router.push(
                        regRole
                          ? { pathname: '/auth/register', params: { role: regRole } }
                          : '/auth/register'
                      )
                    );
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Create New Account"
                  testID="login-create-account-btn"
                  style={({ pressed }) => [
                    styles.createAccountPill,
                    isCompactScreen && styles.createAccountPillCompact,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.createAccountPillText,
                      isCompactScreen && styles.createAccountPillTextCompact,
                    ]}
                  >
                    Create New Account
                  </Text>
                </Pressable>
              </View>

              <View style={styles.securityNote}>
                <Ionicons name="shield-checkmark" size={14} color="#EAB308" />
                <Text
                  style={[
                    styles.securityNoteText,
                    isCompactScreen && styles.securityNoteTextCompact,
                  ]}
                >
                  Unified authentication for Customers, Suppliers, Manufacturers & Super Admins
                </Text>
              </View>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {/* Forgot Password Modal (Solid Warm Cream & Gold) */}
      <Modal
        visible={forgotOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setForgotOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setForgotOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Reset password</Text>
              <Pressable onPress={() => setForgotOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color="#134E18" />
              </Pressable>
            </View>
            <Text style={styles.modalSub}>
              Enter your registered email address and we will send a password reset link.
            </Text>

            <TextInput
              value={resetEmail}
              onChangeText={setResetEmail}
              placeholder="name@company.in"
              placeholderTextColor="#6B7280"
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />

            {resetFeedback && (
              <View
                style={[
                  styles.resetFeedbackBox,
                  resetFeedback.ok ? styles.resetFeedbackOk : styles.resetFeedbackErr,
                ]}
              >
                <Text
                  style={[
                    styles.resetFeedbackText,
                    { color: resetFeedback.ok ? '#134E18' : '#991B1B' },
                  ]}
                >
                  {resetFeedback.text}
                </Text>
              </View>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={handleSendPasswordReset}
                disabled={resetBusy}
                style={({ pressed }) => [
                  styles.signInBtn,
                  resetBusy && styles.signInBtnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {resetBusy && <ActivityIndicator size="small" color="#FFF7DF" />}
                <Text style={styles.signInBtnText}>Send reset link</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Invite / Recovery Password Setup Modal (Solid Warm Cream & Gold) */}
      <Modal
        visible={inviteSetupOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteSetupOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Set account password</Text>
              <Pressable onPress={() => setInviteSetupOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color="#134E18" />
              </Pressable>
            </View>
            <Text style={styles.modalSub}>
              Create a password for your MA INTI PACHALLU account. You will automatically be routed to your assigned workspace.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>New password (min. 8 characters)</Text>
              <TextInput
                value={invitePassword}
                onChangeText={setInvitePassword}
                placeholder="Enter password"
                placeholderTextColor="#6B7280"
                secureTextEntry
                style={styles.input}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Confirm password</Text>
              <TextInput
                value={inviteConfirmPassword}
                onChangeText={setInviteConfirmPassword}
                placeholder="Re-enter password"
                placeholderTextColor="#6B7280"
                secureTextEntry
                style={styles.input}
              />
            </View>

            {inviteError && (
              <View style={[styles.resetFeedbackBox, styles.resetFeedbackErr]}>
                <Text style={[styles.resetFeedbackText, { color: '#991B1B' }]}>
                  {inviteError}
                </Text>
              </View>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={handleCompleteInvitePassword}
                disabled={inviteBusy}
                style={({ pressed }) => [
                  styles.signInBtn,
                  inviteBusy && styles.signInBtnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                {inviteBusy && <ActivityIndicator size="small" color="#FFF7DF" />}
                <Text style={styles.signInBtnText}>Save Password & Continue</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  royalFrameRoot: {
    flex: 1,
    backgroundColor: '#0E4D14',
    overflow: 'hidden',
  },
  greenInnerSafeFrame: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  root: {
    flex: 1,
    width: '100%',
    backgroundColor: 'transparent',
  },
  scrollInner: {
    width: '100%',
    flexGrow: 1,
    justifyContent: 'space-evenly',
    alignItems: 'center',
    gap: 8,
  },
  headerSection: {
    width: '100%',
    alignItems: 'center',
  },
  topRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 2,
    marginBottom: 2,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: '#0D4B14',
    borderWidth: 1.3,
    borderColor: '#E5B94C',
  },
  langPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFF7DF',
  },
  brandCenterWrap: {
    alignItems: 'center',
    marginTop: 2,
    marginBottom: 8,
  },
  brandCenterWrapCompact: {
    marginTop: 0,
    marginBottom: 5,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  brandJarBadge: {
    width: 40,
    height: 40,
    borderRadius: 11,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: '#E5B94C',
    backgroundColor: '#FFF7DF',
    ...Shadows.card,
  },
  brandJarBadgeCompact: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  brandJarImg: {
    width: '100%',
    height: '100%',
  },
  brandTextCol: {
    alignItems: 'center',
  },
  brandTelugu: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#FFF3C4',
    lineHeight: 12.5,
    textAlign: 'center',
  },
  brandEnglish: {
    fontFamily: Fonts.serif,
    fontSize: 14.5,
    color: BrandPalette.white,
    letterSpacing: 0.7,
    lineHeight: 17,
    textAlign: 'center',
  },
  brandEnglishCompact: {
    fontSize: 13.5,
    lineHeight: 15.5,
  },
  brandSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 1,
  },
  brandGoldRule: {
    width: 20,
    height: 1,
    backgroundColor: '#E5B94C',
  },
  brandPicklePro: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#FFF3C4',
    letterSpacing: 0.4,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 4,
  },
  kickerLeafLeft: {
    transform: [{ scaleX: -1 }],
  },
  kickerPill: {
    backgroundColor: '#FFF3C4',
    borderWidth: 1,
    borderColor: '#E5B94C',
    paddingHorizontal: 14,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  kickerPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.0,
    color: '#134E18',
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 31,
    color: '#FFFDF5',
    textAlign: 'center',
    marginBottom: 4,
  },
  titleCompact: {
    fontSize: 23,
    lineHeight: 27,
    marginBottom: 2,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 16.5,
    color: '#F0FDF4',
    textAlign: 'center',
    paddingHorizontal: 10,
    maxWidth: 315,
  },
  subtitleCompact: {
    fontSize: 11,
    lineHeight: 15,
  },
  flourishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 6,
    marginBottom: 4,
  },
  flourishLine: {
    width: 58,
    height: 1.3,
  },
  flourishDiamond: {
    width: 6,
    height: 6,
    backgroundColor: '#E5B94C',
    transform: [{ rotate: '45deg' }],
  },
  successBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
    borderWidth: 1.2,
    borderColor: '#15803D',
    marginBottom: 8,
  },
  successBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: '#134E18',
  },
  errorBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FEE2E2',
    borderWidth: 1.2,
    borderColor: '#DC2626',
    marginBottom: 8,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: '#991B1B',
  },
  creamLoginCard: {
    width: '100%',
    backgroundColor: '#FFF9EB',
    borderWidth: 1.6,
    borderColor: '#E5B94C',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 15,
    ...Shadows.card,
  },
  creamLoginCardCompact: {
    borderRadius: 17,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  fieldGroup: {
    marginBottom: 11,
  },
  fieldGroupCompact: {
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#134E18',
  },
  input: {
    height: 44,
    borderWidth: 1.3,
    borderColor: '#2E6F34',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: '#111827',
  },
  inputCompact: {
    height: 40,
    fontSize: 12.5,
  },
  passwordBox: {
    height: 44,
    borderWidth: 1.3,
    borderColor: '#2E6F34',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: '#111827',
  },
  showBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 8,
    flexShrink: 0,
  },
  showBtn: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#14531A',
  },
  inputError: {
    borderColor: '#DC2626',
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#B91C1C',
    marginTop: 3,
    paddingHorizontal: 6,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: 12,
    paddingVertical: 2,
  },
  forgotBtnCompact: {
    marginBottom: 8,
  },
  forgotText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#14531A',
    textDecorationLine: 'underline',
  },
  signInBtn: {
    width: '100%',
    minHeight: 45,
    borderRadius: 999,
    backgroundColor: '#0E5317',
    borderWidth: 1.5,
    borderColor: '#E5B94C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  signInBtnCompact: {
    minHeight: 40,
  },
  signInBtnDisabled: {
    opacity: 0.72,
  },
  signInBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#FFFDF5',
    letterSpacing: 0.2,
  },
  createAccountBox: {
    width: '100%',
    backgroundColor: '#0E5216',
    borderWidth: 1.4,
    borderColor: '#E5B94C',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    marginTop: 4,
  },
  createAccountBoxCompact: {
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  createAccountTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  createAccountLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bottomText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  bottomTextCompact: {
    fontSize: 10.6,
  },
  createAccountPill: {
    backgroundColor: '#FFF3C4',
    borderWidth: 1.2,
    borderColor: '#E5B94C',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  createAccountPillCompact: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  createAccountPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.2,
    color: '#134E18',
  },
  createAccountPillTextCompact: {
    fontSize: 10.4,
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 2,
  },
  securityNoteText: {
    fontFamily: Fonts.sans,
    fontSize: 10.6,
    lineHeight: 14,
    color: '#F0FDF4',
    flex: 1,
  },
  securityNoteTextCompact: {
    fontSize: 10,
    lineHeight: 13.5,
  },
  workspaceList: {
    width: '100%',
    gap: 10,
    marginTop: 8,
  },
  workspaceCard: {
    backgroundColor: '#FFF9EB',
    borderWidth: 1.5,
    borderColor: '#E5B94C',
    borderRadius: 18,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...Shadows.card,
  },
  pressed: {
    opacity: 0.86,
  },
  workspaceIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5B94C',
  },
  workspaceCopy: {
    flex: 1,
    gap: 3,
  },
  workspaceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  workspaceTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#134E18',
  },
  workspaceSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: '#374151',
  },
  switchAccountBtn: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: '#FFF3C4',
    borderWidth: 1.2,
    borderColor: '#E5B94C',
  },
  switchAccountText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#134E18',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 28, 9, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFF9EB',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1.6,
    borderColor: '#E5B94C',
    ...Shadows.card,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: '#134E18',
  },
  modalSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17.5,
    color: '#374151',
    marginBottom: 14,
  },
  resetFeedbackBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  resetFeedbackOk: {
    backgroundColor: '#DCFCE7',
    borderColor: '#15803D',
  },
  resetFeedbackErr: {
    backgroundColor: '#FEE2E2',
    borderColor: '#DC2626',
  },
  resetFeedbackText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
  },
  modalActions: {
    marginTop: 16,
  },
});
