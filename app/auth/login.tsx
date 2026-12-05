import React, { useState } from 'react';
import {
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
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { BrandMark } from '@/components/common/BrandMark';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { LoginFormValues, loginSchema } from '@/services';
import { TRANSLATIONS } from '@/constants/i18n';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';

const ROLE_COPY = {
  customer: {
    badge: 'CUSTOMER ACCOUNT',
    title: 'Welcome back to your pantry.',
    subtitle: 'Discover flavours and manage your orders.',
    icon: 'cart-outline' as const,
    demoEmail: 'ananya.reddy@example.in',
  },
  supplier: {
    badge: 'SUPPLIER WORKSPACE',
    title: 'Your supply network in your pocket.',
    subtitle: 'Manage inventory, orders and payments.',
    icon: 'cube-outline' as const,
    demoEmail: 'contact@greenharvest.in',
  },
  manufacturer: {
    badge: 'MANUFACTURER WORKSPACE',
    title: 'Run your pickle business smarter.',
    subtitle: 'Production, quality and business intelligence.',
    icon: 'flask-outline' as const,
    demoEmail: 'owner@srilakshmifoods.in',
  },
  verification_admin: {
    badge: 'VERIFICATION ADMIN WORKSPACE',
    title: 'Inspect KYC, FSSAI & approve plants.',
    subtitle: 'Manage verification queue and compliance governance.',
    icon: 'shield-checkmark-outline' as const,
    demoEmail: 'admin@picklepro.in',
  },
};

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = useAppStore((s) => s.role);
  const language = useAppStore((s) => s.language);
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const copy = ROLE_COPY[role];

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: copy.demoEmail,
      password: 'demo-password',
    },
  });

  const enterWorkspace = (isMfgApprovedOrAdmin?: boolean) => {
    signIn(role);
    if (role === 'customer') router.replace('/customer/(tabs)');
    else if (role === 'supplier') router.replace('/supplier/(tabs)');
    else if (role === 'verification_admin') router.replace('/manufacturer/admin-approvals');
    else if (isMfgApprovedOrAdmin === false) router.replace('/manufacturer/onboarding-status');
    else router.replace('/manufacturer/(tabs)');
  };

  const onSubmit = async (values: LoginFormValues) => {
    if (customerSupabaseRepository.isConfigured()) {
      setSubmitting(true);
      const res = await customerSupabaseRepository.signInCustomer(
        values.identifier,
        values.password
      );
      setSubmitting(false);
      if (res.error || !res.user) {
        showToast(res.error ?? 'Unable to sign in');
        return;
      }
      setCustomerUser(res.user);
      await hydrateCustomerFromSupabase();
      const stateAfter = useAppStore.getState();
      const mfgOk =
        Boolean(res.user.isAdmin || res.user.role === 'admin') ||
        stateAfter.manufacturerProfile?.status === 'Approved';
      showToast(`Signed in as ${res.user.fullName}`);
      enterWorkspace(mfgOk);
      return;
    }
    if (role === 'customer') {
      const email = values.identifier.trim();
      const emailName = email.includes('@') ? email.split('@')[0] : '';
      const fullName =
        emailName
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Customer';
      setCustomerUser({
        id: `demo-${email.toLowerCase()}`,
        email,
        fullName,
        role: 'customer',
      });
    }
    showToast(`Signed in to ${copy.badge.toLowerCase()}`);
    enterWorkspace(true);
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 24) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          accessibilityLabel="Back to role selection"
        >
          <Ionicons name="chevron-back" size={24} color={Colors.ink} />
        </Pressable>

        <View style={styles.brandWrap}>
          <BrandMark />
        </View>

        <View style={styles.selectedRole}>
          <Ionicons name={copy.icon} size={20} color={Colors.primaryGreen} />
          <View style={styles.roleText}>
            <Text style={styles.roleBadge}>{copy.badge}</Text>
            <Text style={styles.roleSub}>Role-specific demo sign in</Text>
          </View>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.kicker}>WELCOME BACK</Text>
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>{copy.subtitle}</Text>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Email or mobile number</Text>
          <Controller
            control={control}
            name="identifier"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="Enter email or mobile number"
                placeholderTextColor={Colors.muted}
                autoCapitalize="none"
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
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder="Enter your password"
                  placeholderTextColor={Colors.muted}
                  secureTextEntry={!showPassword}
                  style={styles.passwordInput}
                />
              )}
            />
            <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
              <Text style={styles.showBtn}>{showPassword ? 'Hide' : 'Show'}</Text>
            </Pressable>
          </View>
          {errors.password && (
            <Text style={styles.errorText}>{errors.password.message}</Text>
          )}
        </View>

        <Pressable
          onPress={() => showToast('Demo mode: tap Sign in securely to continue')}
          style={styles.forgotBtn}
        >
          <Text style={styles.forgotText}>Forgot password?</Text>
        </Pressable>

        <Button
          title={TRANSLATIONS[language].signInSecurely}
          fullWidth
          loading={submitting}
          onPress={handleSubmit(onSubmit)}
        />

        <View style={styles.bottomRow}>
          <Text style={styles.bottomText}>New to MA INTI PACHALLU? </Text>
          <Pressable onPress={() => router.push('/auth/register')}>
            <Text style={styles.bottomLink}>
              Create {role === 'customer' ? 'an account' : 'a business account'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: Colors.cream,
  },
  scroll: {
    paddingHorizontal: 22,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  brandWrap: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 28,
  },
  selectedRole: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Colors.paleGreen,
    marginBottom: 22,
  },
  roleText: {
    flex: 1,
    gap: 2,
  },
  roleBadge: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Colors.primaryGreen,
    letterSpacing: 0.5,
  },
  roleSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.muted,
  },
  titleBlock: {
    marginBottom: 22,
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: Colors.primaryGreen,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 31,
    lineHeight: 35,
    color: Colors.darkGreen,
    marginTop: 6,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.muted,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.ink,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    paddingHorizontal: 13,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  passwordBox: {
    height: 48,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  showBtn: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.primaryGreen,
    paddingLeft: 10,
  },
  inputError: {
    borderColor: Colors.chiliRed,
  },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.chiliRed,
    marginTop: 4,
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginBottom: 20,
    paddingVertical: 4,
  },
  forgotText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.primaryGreen,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  bottomText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
  },
  bottomLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.primaryGreen,
  },
});
