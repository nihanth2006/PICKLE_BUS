import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Burgundy, Colors, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandMark } from '@/components/common/BrandMark';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { WaterDropletGlassPanel } from '@/components/auth/WaterDropletGlassPanel';
import { useAppStore } from '@/store/useAppStore';
import { LoginFormValues, loginSchema } from '@/services';
import {
  type AuthPortalRole,
  getRolePortalMeta,
  parsePortalRoleParam,
  resolveDashboardRouteForRole,
  resolvePostLoginRoute,
} from '@/services/authRoleRouting';
import type { DropletPhase } from '@/services/waterDropletAnimation';
import { TRANSLATIONS } from '@/constants/i18n';
import { supabase } from '@/lib/supabase';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { ManufacturerApplicationStatus, Role } from '@/types';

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
    iconBg: Burgundy.goldSoft,
    iconColor: Burgundy.goldLight,
  },
  supplier: {
    title: 'FPO / Supplier Workspace',
    subtitle: 'Manage farm lots, quotations, dispatches & settlements',
    icon: 'cube-outline',
    iconBg: Burgundy.mintBg,
    iconColor: Burgundy.mintText,
  },
  manufacturer: {
    title: 'Manufacturer Workspace',
    subtitle: 'Batch production, quality control & procurement intelligence',
    icon: 'flask-outline',
    iconBg: Burgundy.redBg,
    iconColor: Burgundy.redText,
  },
  verification_admin: {
    title: 'Manufacturer Approval Dashboard',
    subtitle: 'Inspect KYC, FSSAI certificates & approve manufacturers',
    icon: 'shield-checkmark-outline',
    iconBg: Burgundy.goldSoft,
    iconColor: Burgundy.goldLight,
  },
};

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string | string[] }>();
  const insets = useSafeAreaInsets();
  const language = useAppStore((s) => s.language);
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const setAuthorizedRoles = useAppStore((s) => s.setAuthorizedRoles);
  const setSupplierProfile = useAppStore((s) => s.setSupplierProfile);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedPortal, setSelectedPortal] = useState<AuthPortalRole>(() =>
    parsePortalRoleParam(params.role)
  );
  const [panelPhase, setPanelPhase] = useState<DropletPhase>('assembling');
  const pendingPostDissolveRef = useRef<(() => void) | null>(null);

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
      if (!pendingPostDissolveRef.current) {
        setPanelPhase('assembling');
      }
    }, [])
  );

  const triggerDissolveThen = useCallback((action: () => void) => {
    pendingPostDissolveRef.current = action;
    setPanelPhase('dissolving');
  }, []);

  const handleAssembleComplete = useCallback(() => {
    setPanelPhase((prev) => (prev === 'assembling' ? 'assembled' : prev));
  }, []);

  const handleDissolveComplete = useCallback(() => {
    const fn = pendingPostDissolveRef.current;
    pendingPostDissolveRef.current = null;
    fn?.();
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
        triggerDissolveThen(() => {
          setMfgStatus(resolvedMfgStatus);
          setAvailableWorkspaces(resolvedRoles);
        });
        return;
      }

      triggerDissolveThen(() => {
        navigateToRoleWorkspace(resolvedRoles[0] ?? 'customer', resolvedMfgStatus);
      });
    } finally {
      setInviteBusy(false);
    }
  };

  const onSubmit = async (values: LoginFormValues) => {
    if (panelPhase === 'dissolving') return;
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
          triggerDissolveThen(() => {
            setMfgStatus(resolvedMfgStatus);
            setAvailableWorkspaces(resolution.roles);
          });
          return;
        }

        triggerDissolveThen(() => {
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
    triggerDissolveThen(() => {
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

  if (availableWorkspaces && availableWorkspaces.length > 1) {
    return (
      <BurgundyCanvas style={styles.flex}>
        <ScrollView
          style={styles.root}
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: Math.max(insets.top, 20) + 12, paddingBottom: Math.max(insets.bottom, 24) },
          ]}
        >
          {/* TOP ZONE — EMERALD GREEN (#10B981) */}
          <View
            style={[
              styles.emeraldHeaderZone,
              { paddingTop: Math.max(insets.top, 20) + 12 },
            ]}
          >
            <View style={styles.brandWrap}>
              <BrandMark light />
            </View>

            <View style={styles.titleBlock}>
              <Text style={styles.kicker}>AUTHORIZED WORKSPACES</Text>
              <Text style={styles.title}>Select where to continue</Text>
              <Text style={styles.subtitle}>
                Your account has access to multiple MA INTI PACHALLU workspaces. Choose one to open.
              </Text>
            </View>
          </View>

          <View style={styles.middleZone}>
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
                    <FrostedBackdrop intensity={26} />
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
                    <Ionicons name="chevron-forward" size={18} color={BrandPalette.textMuted} />
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                setAvailableWorkspaces(null);
                setPanelPhase('assembling');
                useAppStore.getState().signOut();
              }}
              style={styles.switchAccountBtn}
            >
              <Text style={styles.switchAccountText}>Sign in with a different account</Text>
            </Pressable>
          </View>
        </ScrollView>
      </BurgundyCanvas>
    );
  }

  return (
    <BurgundyCanvas style={styles.flex}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.root}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: Math.max(insets.bottom, 28) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* TOP ZONE — EMERALD GREEN (#10B981) */}
          <View
            style={[
              styles.emeraldHeaderZone,
              { paddingTop: Math.max(insets.top, 16) + 10 },
            ]}
          >
            <View style={styles.topRow}>
              <Pressable
                onPress={() => router.push('/onboarding/language')}
                style={styles.langPill}
                accessibilityLabel="Change app language"
              >
                <Ionicons name="language-outline" size={14} color={BrandPalette.white} />
                <Text style={styles.langPillText}>Language</Text>
              </Pressable>
            </View>

            <View style={styles.brandWrap}>
              <BrandMark light />
            </View>

            <View style={styles.titleBlock}>
              <Text style={styles.kicker}>
                {selectedPortal === 'auto'
                  ? 'UNIFIED SIGN IN'
                  : `${getRolePortalMeta(selectedPortal).shortLabel.toUpperCase()} PORTAL`}
              </Text>
              <Text style={styles.title}>
                {selectedPortal === 'auto'
                  ? 'Welcome back.'
                  : getRolePortalMeta(selectedPortal).loginContextTitle}
              </Text>
              <Text style={styles.subtitle}>
                {selectedPortal === 'auto'
                  ? 'Sign in with your email and password. We automatically open your authorized workspace.'
                  : getRolePortalMeta(selectedPortal).loginContextSubtitle}
              </Text>
            </View>
          </View>

          {/* MIDDLE ZONE — BLUE ACCENT & WATER-DROPLET GLASS SIGN-IN PANEL */}
          <View style={styles.middleZone}>
            {authSuccess && (
              <View style={styles.successBanner}>
                <Ionicons name="checkmark-circle" size={18} color={BrandPalette.emeraldDeep} />
                <Text style={styles.successBannerText}>{authSuccess}</Text>
              </View>
            )}

            {authError && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color={BrandPalette.dangerDark} />
                <Text style={styles.errorBannerText}>{authError}</Text>
              </View>
            )}

            <WaterDropletGlassPanel
              phase={panelPhase}
              onAssembleComplete={handleAssembleComplete}
              onDissolveComplete={handleDissolveComplete}
            >
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email address</Text>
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
                      placeholderTextColor={BrandPalette.textMuted}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      autoComplete="email"
                      style={[styles.input, errors.identifier && styles.inputError]}
                    />
                  )}
                />
                {errors.identifier && (
                  <Text style={styles.errorText}>{errors.identifier.message}</Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Password</Text>
                <View style={[styles.passwordBox, errors.password && styles.inputError]}>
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
                        placeholderTextColor={BrandPalette.textMuted}
                        secureTextEntry={!showPassword}
                        autoComplete="password"
                        style={styles.passwordInput}
                      />
                    )}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={8}
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <View style={styles.showBtnRow}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={16}
                        color={BrandPalette.blue}
                      />
                      <Text style={styles.showBtn}>{showPassword ? 'Hide' : 'Show'}</Text>
                    </View>
                  </Pressable>
                </View>
                {errors.password && (
                  <Text style={styles.errorText}>{errors.password.message}</Text>
                )}
              </View>

              <Pressable onPress={handleOpenForgotPassword} style={styles.forgotBtn}>
                <Text style={styles.forgotText}>Forgot password?</Text>
              </Pressable>

              <Button
                title={TRANSLATIONS[language].signInSecurely}
                fullWidth
                loading={submitting || panelPhase === 'dissolving'}
                onPress={handleSubmit(onSubmit)}
              />
            </WaterDropletGlassPanel>
          </View>

          {/* BOTTOM ZONE — PURPLE (#7C3AED) FOOTER & ACCOUNT CREATION */}
          <View style={styles.purpleBottomZone}>
            <View style={styles.bottomRow}>
              <Text style={styles.bottomText}>New to MA INTI PACHALLU? </Text>
              <Pressable
                onPress={() => {
                  const regRole =
                    selectedPortal === 'customer' ||
                    selectedPortal === 'supplier' ||
                    selectedPortal === 'manufacturer'
                      ? selectedPortal
                      : undefined;
                  triggerDissolveThen(() =>
                    router.push(
                      regRole
                        ? { pathname: '/auth/register', params: { role: regRole } }
                        : '/auth/register'
                    )
                  );
                }}
              >
                <Text style={styles.bottomLink}>Create New Account</Text>
              </Pressable>
            </View>

            <View style={styles.securityNote}>
              <Ionicons name="shield-checkmark-outline" size={14} color={BrandPalette.warmCream} />
              <Text style={styles.securityNoteText}>
                Unified authentication for Customers, Suppliers, Manufacturers & Super Admins
              </Text>
            </View>
          </View>
        </ScrollView>

        <Modal
          visible={forgotOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setForgotOpen(false)}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setForgotOpen(false)}>
            <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Reset password</Text>
                <Pressable onPress={() => setForgotOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={20} color={Burgundy.creamSoft} />
                </Pressable>
              </View>
              <Text style={styles.modalSub}>
                Enter your registered email address and we will send a password reset link.
              </Text>

              <TextInput
                value={resetEmail}
                onChangeText={setResetEmail}
                placeholder="name@company.in"
                placeholderTextColor={Burgundy.creamMuted}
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
                      { color: resetFeedback.ok ? Burgundy.mintText : Burgundy.redText },
                    ]}
                  >
                    {resetFeedback.text}
                  </Text>
                </View>
              )}

              <View style={styles.modalActions}>
                <Button
                  title="Send reset link"
                  fullWidth
                  loading={resetBusy}
                  onPress={handleSendPasswordReset}
                />
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        <Modal
          visible={inviteSetupOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setInviteSetupOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Set account password</Text>
                <Pressable onPress={() => setInviteSetupOpen(false)} hitSlop={8}>
                  <Ionicons name="close" size={20} color={Burgundy.creamSoft} />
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
                  placeholderTextColor={Burgundy.creamMuted}
                  secureTextEntry
                  style={styles.input}
                />
              </View>

              <View style={[styles.fieldGroup, { marginTop: 10 }]}>
                <Text style={styles.label}>Confirm password</Text>
                <TextInput
                  value={inviteConfirmPassword}
                  onChangeText={setInviteConfirmPassword}
                  placeholder="Re-enter password"
                  placeholderTextColor={Burgundy.creamMuted}
                  secureTextEntry
                  style={styles.input}
                />
              </View>

              {inviteError && (
                <View style={[styles.resetFeedbackBox, styles.resetFeedbackErr]}>
                  <Text style={[styles.resetFeedbackText, { color: Burgundy.redText }]}>
                    {inviteError}
                  </Text>
                </View>
              )}

              <View style={styles.modalActions}>
                <Button
                  title="Save Password & Continue"
                  fullWidth
                  loading={inviteBusy}
                  onPress={handleCompleteInvitePassword}
                />
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  emeraldHeaderZone: {
    backgroundColor: BrandPalette.emerald,
    paddingHorizontal: 22,
    paddingBottom: 26,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    ...Shadows.card,
  },
  middleZone: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 14,
  },
  purpleBottomZone: {
    marginHorizontal: 18,
    marginTop: 8,
    backgroundColor: BrandPalette.purple,
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 18,
    ...Shadows.card,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    overflow: 'hidden',
    position: 'relative',
  },
  langPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.white,
  },
  brandWrap: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 16,
  },
  titleBlock: {
    marginBottom: 2,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: BrandPalette.warmCream,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 30,
    lineHeight: 34,
    color: BrandPalette.white,
    marginTop: 5,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    marginBottom: 14,
  },
  successBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.emeraldDeep,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.dangerSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.dangerDark,
  },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    borderRadius: Radii.xl,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.darkText,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.surfaceMuted,
    paddingHorizontal: 13,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
  },
  passwordBox: {
    height: 48,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.surfaceMuted,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
  },
  showBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 10,
  },
  showBtn: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blue,
  },
  inputError: {
    borderColor: BrandPalette.danger,
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.dangerDark,
    marginTop: 4,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: 18,
    paddingVertical: 4,
  },
  forgotText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blue,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  bottomText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  bottomLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.warmCream,
    textDecorationLine: 'underline',
  },
  securityNote: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  securityNoteText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.88)',
    textAlign: 'center',
    flex: 1,
  },
  workspaceList: {
    gap: 10,
  },
  workspaceCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pressed: {
    opacity: 0.85,
  },
  workspaceIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontSize: 14,
    color: BrandPalette.darkText,
  },
  workspaceSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  switchAccountBtn: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 10,
  },
  switchAccountText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.purple,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.54)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: BrandPalette.white,
    borderRadius: Radii.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.elevated,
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
    color: BrandPalette.darkText,
  },
  modalSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: BrandPalette.textSecondary,
    marginBottom: 14,
  },
  resetFeedbackBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  resetFeedbackOk: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: '#A7F3D0',
  },
  resetFeedbackErr: {
    backgroundColor: BrandPalette.dangerSoft,
    borderColor: '#FECACA',
  },
  resetFeedbackText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
  },
  modalActions: {
    marginTop: 16,
  },
});
