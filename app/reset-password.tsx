import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Colors, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandMark } from '@/components/common/BrandMark';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { supabase } from '@/lib/supabase';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { useAppStore } from '@/store/useAppStore';

type RecoveryStatus = 'verifying' | 'ready' | 'error';

function formatRecoveryError(rawMessage?: string | null, errorCode?: string | null): string {
  const code = (errorCode || '').toLowerCase();
  const msg = (rawMessage || '').trim();
  if (
    code === 'otp_expired' ||
    msg.toLowerCase().includes('expired') ||
    msg.toLowerCase().includes('already been used') ||
    msg.toLowerCase().includes('invalid')
  ) {
    return 'This password reset link is invalid, has expired, or has already been used. Request a new reset link below.';
  }
  return (
    msg ||
    'Unable to verify your password reset link. Please request a new password reset email.'
  );
}

export default function ResetPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const showToast = useAppStore((s) => s.showToast);
  const signOut = useAppStore((s) => s.signOut);
  const setPasswordRecoveryActive = useAppStore((s) => s.setPasswordRecoveryActive);

  const [status, setStatus] = useState<RecoveryStatus>('verifying');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);

  // New password form state
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Request new link form state (shown when link expired / invalid / already used)
  const [requestEmail, setRequestEmail] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const resolvedRef = useRef(false);

  useEffect(() => {
    if (!supabase) {
      setStatus('error');
      setStatusError('Supabase authentication is not configured.');
      return;
    }

    const client = supabase;
    let active = true;

    const markReady = (email?: string | null) => {
      if (!active) return;
      resolvedRef.current = true;
      if (email) setAccountEmail(email);
      setStatusError(null);
      setStatus('ready');
    };

    const markError = (message: string) => {
      if (!active) return;
      resolvedRef.current = true;
      setPasswordRecoveryActive(false);
      setStatusError(message);
      setStatus('error');
    };

    const { data: authSub } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryActive(true);
        markReady(session?.user?.email ?? null);
      }
    });

    const verifyRecoverySession = async () => {
      try {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          const preHashRaw = window.location.hash.startsWith('#')
            ? window.location.hash.slice(1)
            : '';
          const preHashParams = new URLSearchParams(preHashRaw);
          const preSearchParams = new URLSearchParams(window.location.search);

          const urlError = preHashParams.get('error') || preSearchParams.get('error');
          const urlErrorCode =
            preHashParams.get('error_code') || preSearchParams.get('error_code');
          const urlErrorDesc =
            preHashParams.get('error_description') || preSearchParams.get('error_description');

          if (urlError || urlErrorCode || urlErrorDesc) {
            window.history.replaceState({}, document.title, window.location.pathname);
            const decoded = urlErrorDesc
              ? decodeURIComponent(urlErrorDesc.replace(/\+/g, ' '))
              : null;
            markError(formatRecoveryError(decoded, urlErrorCode || urlError));
            return;
          }

          // Await initializePromise via getSession() first so detectSessionInUrl finishes cleanly
          const initialSessionRes = await client.auth.getSession();

          // Re-read URL params AFTER initializePromise has had a chance to consume & clear them
          const hashRaw = window.location.hash.startsWith('#')
            ? window.location.hash.slice(1)
            : '';
          const hashParams = new URLSearchParams(hashRaw);
          const searchParams = new URLSearchParams(window.location.search);

          const code = searchParams.get('code');
          const tokenHash = searchParams.get('token_hash') || hashParams.get('token_hash');
          const linkType = (
            hashParams.get('type') ||
            searchParams.get('type') ||
            ''
          ).toLowerCase();
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');

          if (
            useAppStore.getState().passwordRecoveryActive &&
            initialSessionRes.data.session
          ) {
            window.history.replaceState({}, document.title, window.location.pathname);
            markReady(initialSessionRes.data.session.user?.email ?? null);
            return;
          }

          // PKCE callback (?code=...) — only if still present in URL after initializePromise
          if (code) {
            const { data, error } = await client.auth.exchangeCodeForSession(code);
            window.history.replaceState({}, document.title, window.location.pathname);
            if (error || !data.session) {
              // If initializePromise exchanged it concurrently, verify session before showing error
              const postCodeSession = await client.auth.getSession();
              if (postCodeSession.data.session) {
                setPasswordRecoveryActive(true);
                markReady(postCodeSession.data.session.user?.email ?? null);
                return;
              }
              markError(formatRecoveryError(error?.message));
              return;
            }
            setPasswordRecoveryActive(true);
            markReady(data.session.user?.email ?? null);
            return;
          }

          // Token hash callback (?token_hash=...&type=recovery)
          if (tokenHash && (!linkType || linkType === 'recovery')) {
            const { data, error } = await client.auth.verifyOtp({
              token_hash: tokenHash,
              type: 'recovery',
            });
            window.history.replaceState({}, document.title, window.location.pathname);
            if (error || !data.session) {
              markError(formatRecoveryError(error?.message));
              return;
            }
            setPasswordRecoveryActive(true);
            markReady(data.session.user?.email ?? null);
            return;
          }

          // Implicit grant callback (#access_token=...&refresh_token=...&type=recovery)
          if (accessToken && refreshToken) {
            const { data, error } = await client.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            window.history.replaceState({}, document.title, window.location.pathname);
            if (error || !data.session) {
              markError(formatRecoveryError(error?.message));
              return;
            }
            setPasswordRecoveryActive(true);
            markReady(data.session.user?.email ?? null);
            return;
          }

          // Fallback: if Supabase detectSessionInUrl processed the hash/code before mount
          if (initialSessionRes.data.session) {
            markReady(initialSessionRes.data.session.user?.email ?? null);
            return;
          }
        } else {
          const { data } = await client.auth.getSession();
          if (data.session) {
            markReady(data.session.user?.email ?? null);
            return;
          }
        }

        // Wait briefly in case PASSWORD_RECOVERY event fires asynchronously right after _initialize()
        await new Promise((resolve) => setTimeout(resolve, 350));
        if (!active || resolvedRef.current) return;

        const retrySession = await client.auth.getSession();
        if (retrySession.data.session) {
          markReady(retrySession.data.session.user?.email ?? null);
          return;
        }

        markError(
          'No active password recovery session was found. Your reset link may have expired or already been used.'
        );
      } catch (err: any) {
        markError(formatRecoveryError(err?.message));
      }
    };

    void verifyRecoverySession();

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [setPasswordRecoveryActive]);

  const handleUpdatePassword = async () => {
    setFormError(null);

    if (newPassword.length < 8) {
      setFormError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match. Please re-enter carefully.');
      return;
    }
    if (!supabase) {
      setFormError('Supabase authentication is not configured.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        const msg = error.message || 'Unable to update password.';
        if (
          msg.toLowerCase().includes('session') ||
          msg.toLowerCase().includes('expired') ||
          msg.toLowerCase().includes('jwt')
        ) {
          setPasswordRecoveryActive(false);
          setStatusError(formatRecoveryError(msg));
          setStatus('error');
          return;
        }
        setFormError(msg);
        return;
      }

      setPasswordRecoveryActive(false);
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      signOut();
      showToast('Password updated successfully. Please sign in.');
      router.replace('/auth/login?reset=success');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestNewLink = async () => {
    const trimmed = requestEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setRequestFeedback({ ok: false, text: 'Enter a valid registered email address.' });
      return;
    }
    setRequestBusy(true);
    setRequestFeedback(null);
    const res = await customerSupabaseRepository.resetPasswordForEmail(trimmed);
    setRequestBusy(false);

    if (res.ok) {
      setRequestFeedback({
        ok: true,
        text: 'A new password reset link has been sent. Please check your inbox and spam folder.',
      });
    } else {
      setRequestFeedback({
        ok: false,
        text: res.error ?? 'Unable to send a new reset link right now.',
      });
    }
  };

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
            { paddingTop: Math.max(insets.top, 24) + 16, paddingBottom: Math.max(insets.bottom, 28) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandWrap}>
            <BrandMark />
          </View>

          {status === 'verifying' && (
            <View style={styles.card}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.verifyingBox}>
                <ActivityIndicator size="large" color={Burgundy.gold} />
                <Text style={styles.titleCenter}>Verifying reset link...</Text>
                <Text style={styles.subtitleCenter}>
                  Validating your Supabase password recovery session. Please wait a moment.
                </Text>
              </View>
            </View>
          )}

          {status === 'ready' && (
            <>
              <View style={styles.titleBlock}>
                <Text style={styles.kicker}>PASSWORD RECOVERY</Text>
                <Text style={styles.title}>Create a new password</Text>
                <Text style={styles.subtitle}>
                  {accountEmail
                    ? `Enter a new password for ${accountEmail}. After saving, you will sign in with your updated credentials.`
                    : 'Enter and confirm your new password below. After saving, you will be redirected to Sign In.'}
                </Text>
              </View>

              {formError && (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
                  <Text style={styles.errorBannerText}>{formError}</Text>
                </View>
              )}

              <View style={styles.card}>
                <FrostedBackdrop variant="elevated" intensity={28} />
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>New password (min. 8 characters)</Text>
                  <View style={styles.passwordBox}>
                    <TextInput
                      value={newPassword}
                      onChangeText={(text) => {
                        if (formError) setFormError(null);
                        setNewPassword(text);
                      }}
                      placeholder="Enter new password"
                      placeholderTextColor={Burgundy.creamMuted}
                      secureTextEntry={!showNewPassword}
                      autoComplete="new-password"
                      style={styles.passwordInput}
                    />
                    <Pressable
                      onPress={() => setShowNewPassword((v) => !v)}
                      hitSlop={8}
                      accessibilityLabel={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      <View style={styles.showBtnRow}>
                        <Ionicons
                          name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={16}
                          color={Burgundy.goldLight}
                        />
                        <Text style={styles.showBtn}>{showNewPassword ? 'Hide' : 'Show'}</Text>
                      </View>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Confirm new password</Text>
                  <View style={styles.passwordBox}>
                    <TextInput
                      value={confirmPassword}
                      onChangeText={(text) => {
                        if (formError) setFormError(null);
                        setConfirmPassword(text);
                      }}
                      placeholder="Re-enter new password"
                      placeholderTextColor={Burgundy.creamMuted}
                      secureTextEntry={!showConfirmPassword}
                      autoComplete="new-password"
                      style={styles.passwordInput}
                    />
                    <Pressable
                      onPress={() => setShowConfirmPassword((v) => !v)}
                      hitSlop={8}
                      accessibilityLabel={
                        showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                      }
                    >
                      <View style={styles.showBtnRow}>
                        <Ionicons
                          name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={16}
                          color={Burgundy.goldLight}
                        />
                        <Text style={styles.showBtn}>{showConfirmPassword ? 'Hide' : 'Show'}</Text>
                      </View>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.actionsWrap}>
                  <Button
                    title="Update Password"
                    fullWidth
                    loading={submitting}
                    onPress={handleUpdatePassword}
                  />
                </View>
              </View>
            </>
          )}

          {status === 'error' && (
            <>
              <View style={styles.titleBlock}>
                <Text style={styles.kicker}>LINK EXPIRED OR INVALID</Text>
                <Text style={styles.title}>Reset link cannot be used</Text>
                <Text style={styles.subtitle}>
                  For security, password reset links work only once and expire quickly. Request a fresh link below.
                </Text>
              </View>

              {statusError && (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
                  <Text style={styles.errorBannerText}>{statusError}</Text>
                </View>
              )}

              <View style={styles.card}>
                <FrostedBackdrop variant="elevated" intensity={28} />
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Registered email address</Text>
                  <TextInput
                    value={requestEmail}
                    onChangeText={(txt) => {
                      if (requestFeedback) setRequestFeedback(null);
                      setRequestEmail(txt);
                    }}
                    placeholder="name@company.in"
                    placeholderTextColor={Burgundy.creamMuted}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    autoComplete="email"
                    style={styles.input}
                  />
                </View>

                {requestFeedback && (
                  <View
                    style={[
                      styles.feedbackBox,
                      requestFeedback.ok ? styles.feedbackOk : styles.feedbackErr,
                    ]}
                  >
                    <Ionicons
                      name={requestFeedback.ok ? 'checkmark-circle' : 'alert-circle'}
                      size={16}
                      color={requestFeedback.ok ? Burgundy.mintText : Burgundy.redText}
                    />
                    <Text
                      style={[
                        styles.feedbackText,
                        { color: requestFeedback.ok ? Burgundy.mintText : Burgundy.redText },
                      ]}
                    >
                      {requestFeedback.text}
                    </Text>
                  </View>
                )}

                <Button
                  title="Request New Reset Link"
                  fullWidth
                  loading={requestBusy}
                  onPress={handleRequestNewLink}
                />
              </View>
            </>
          )}

          <Pressable onPress={() => router.replace('/auth/login')} style={styles.backLinkBtn}>
            <Ionicons name="arrow-back" size={15} color={Burgundy.goldLight} />
            <Text style={styles.backLinkText}>Back to Sign In</Text>
          </Pressable>
        </ScrollView>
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
    paddingHorizontal: 22,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  brandWrap: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 24,
  },
  titleBlock: {
    marginBottom: 18,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: Burgundy.goldLight,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 30,
    lineHeight: 34,
    color: Burgundy.cream,
    marginTop: 6,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: Burgundy.creamSoft,
  },
  verifyingBox: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 10,
  },
  titleCenter: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: Burgundy.cream,
    textAlign: 'center',
  },
  subtitleCenter: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: Burgundy.creamSoft,
    textAlign: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: Burgundy.redText,
  },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 18,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
    ...WebGlassStyle.card(24),
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 13,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  passwordBox: {
    height: 48,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    ...WebGlassStyle.input(14),
  },
  passwordInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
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
    color: Burgundy.goldLight,
  },
  actionsWrap: {
    marginTop: 6,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
    padding: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  feedbackOk: {
    backgroundColor: Burgundy.mintBg,
    borderColor: 'rgba(167, 227, 184, 0.35)',
  },
  feedbackErr: {
    backgroundColor: Burgundy.redBg,
    borderColor: 'rgba(255, 180, 172, 0.35)',
  },
  feedbackText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
  },
  backLinkBtn: {
    marginTop: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  backLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.goldLight,
  },
});
