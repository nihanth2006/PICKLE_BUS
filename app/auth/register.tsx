import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Burgundy, Colors, Fonts, Radii, Shadows, WebGlassStyle, ZoneGradients } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { ManufacturerOnboardingWizard } from '@/components/manufacturer/ManufacturerOnboardingWizard';
import { RoleSelectionCarousel } from '@/components/auth/RoleSelectionCarousel';
import { useAppStore } from '@/store/useAppStore';
import {
  CUSTOMER_GENDER_OPTIONS,
  type CustomerGender,
  customerRegisterSchema,
  supplierRegisterSchema,
} from '@/services';
import {
  ADMIN_SECURITY_NOTICE,
  type RoleSlideId,
} from '@/services/roleCarouselEngine';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { IMAGES } from '@/data/mock/images';

type PublicRegistrationRole = 'customer' | 'supplier' | 'manufacturer';


const SUPPLIER_TYPES = [
  'Farmer Producer Organization',
  'Agricultural Cooperative',
  'Individual Farmer',
];

function parsePublicRegisterRoleParam(
  raw?: string | string[] | null
): PublicRegistrationRole | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'customer' || normalized === 'supplier' || normalized === 'manufacturer') {
    return normalized;
  }
  return null;
}

export default function RegisterScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ role?: string | string[] }>();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const setAuthorizedRoles = useAppStore((s) => s.setAuthorizedRoles);
  const setSupplierProfile = useAppStore((s) => s.setSupplierProfile);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedRole, setSelectedRole] = useState<PublicRegistrationRole | null>(() =>
    parsePublicRegisterRoleParam(params.role)
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showCustomerPassword, setShowCustomerPassword] = useState(false);
  const [showSupplierPassword, setShowSupplierPassword] = useState(false);
  const [supplierStep, setSupplierStep] = useState<1 | 2>(1);
  const [pendingEmailConfirm, setPendingEmailConfirm] = useState(false);

  useEffect(() => {
    const next = parsePublicRegisterRoleParam(params.role);
    if (next) {
      setSelectedRole(next);
    }
  }, [params.role]);

  const handleRoleContinue = useCallback((roleId: RoleSlideId) => {
    setSubmitError(null);
    setPendingEmailConfirm(false);
    setSupplierStep(1);
    setSelectedRole(roleId);
  }, []);

  const customerForm = useForm({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: {
      fullName: '',
      gender: '' as CustomerGender,
      mobile: '',
      email: '',
      password: '',
    },
  });

  const supplierForm = useForm({
    resolver: zodResolver(supplierRegisterSchema),
    defaultValues: {
      orgName: '',
      supplierType: 'Farmer Producer Organization',
      contactPerson: '',
      email: '',
      mobile: '',
      aadhaarNumber: '',
      aadhaarConsent: false,
      accountHolderName: '',
      bankName: '',
      accountNumber: '',
      confirmAccountNumber: '',
      ifscCode: '',
      branchName: '',
      password: '',
    },
  });

  const aadhaarValue = supplierForm.watch('aadhaarNumber');
  const aadhaarValid = /^\d{12}$/.test(aadhaarValue.trim());
  const maskedAadhaar = aadhaarValid
    ? `XXXX-XXXX-${aadhaarValue.trim().slice(-4)}`
    : null;

  const completeCustomer = async (values: {
    fullName: string;
    gender: CustomerGender;
    mobile: string;
    email: string;
    password: string;
  }) => {
    setSubmitError(null);

    if (customerSupabaseRepository.isConfigured()) {
      setSubmitting(true);
      try {
        const res = await customerSupabaseRepository.signUpCustomer(values);
        if (res.error || !res.user) {
          const msg = res.error ?? 'Unable to create customer account';
          setSubmitError(msg);
          showToast(msg);
          return;
        }
        setCustomerUser(res.user);
        setAuthorizedRoles(['customer']);
        if (res.needsEmailConfirm) {
          showToast('Confirmation link sent — verify your email then sign in');
          router.replace('/auth/login');
          return;
        }
        await hydrateCustomerFromSupabase();
        signIn('customer');
        showToast('Customer account created');
        router.replace('/customer/(tabs)');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setCustomerUser({
      id: `demo-${values.email.trim().toLowerCase()}`,
      email: values.email.trim(),
      fullName: values.fullName.trim(),
      gender: values.gender,
      mobile: values.mobile.trim(),
      role: 'customer',
      authorizedRoles: ['customer'],
    });
    setAuthorizedRoles(['customer']);
    signIn('customer');
    showToast('Customer account created (offline mode)');
    router.replace('/customer/(tabs)');
  };

  const handleSupplierNext = async () => {
    setSubmitError(null);
    const step1Valid = await supplierForm.trigger([
      'orgName',
      'supplierType',
      'contactPerson',
      'email',
      'mobile',
      'password',
    ]);
    if (step1Valid) {
      setSupplierStep(2);
    }
  };

  const completeSupplier = async (values: {
    orgName: string;
    supplierType: string;
    contactPerson: string;
    email: string;
    mobile: string;
    aadhaarNumber: string;
    aadhaarConsent: boolean;
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    confirmAccountNumber: string;
    ifscCode: string;
    branchName: string;
    password: string;
  }) => {
    setSubmitError(null);

    if (customerSupabaseRepository.isConfigured()) {
      setSubmitting(true);
      try {
        // 1. Create auth account (strictly lowest-privilege default role; no metadata role trust)
        const signUpRes = await customerSupabaseRepository.signUpCustomer({
          email: values.email,
          password: values.password,
          fullName: values.contactPerson,
          mobile: values.mobile,
        });

        if (signUpRes.error || !signUpRes.user) {
          const msg = signUpRes.error ?? 'Unable to create supplier account';
          setSubmitError(msg);
          showToast(msg);
          return;
        }

        setCustomerUser(signUpRes.user);

        if (signUpRes.needsEmailConfirm) {
          setPendingEmailConfirm(true);
          showToast('Verify your email link, then tap Complete Verification below');
          return;
        }

        // 2. Persist supplier KYC, Aadhaar & bank details + grant supplier role server-side
        const supRes = await customerSupabaseRepository.registerSupplierProfile({
          orgName: values.orgName,
          supplierType: values.supplierType,
          contactPerson: values.contactPerson,
          email: values.email,
          mobile: values.mobile,
          aadhaarNumber: values.aadhaarNumber,
          aadhaarVerified: values.aadhaarConsent,
          accountHolderName: values.accountHolderName,
          bankName: values.bankName,
          accountNumber: values.accountNumber,
          ifscCode: values.ifscCode,
          branchName: values.branchName,
        });

        if (supRes.error || !supRes.supplierProfile) {
          const msg = supRes.error ?? 'Unable to save supplier onboarding profile';
          setSubmitError(msg);
          showToast(msg);
          return;
        }

        setSupplierProfile(supRes.supplierProfile);
        setAuthorizedRoles(['supplier']);
        await hydrateCustomerFromSupabase();
        signIn('supplier');
        showToast('FPO / Supplier account created');
        router.replace('/supplier/(tabs)');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSupplierProfile({
      id: `demo-sup-${Date.now()}`,
      orgName: values.orgName.trim(),
      supplierType: values.supplierType,
      contactPerson: values.contactPerson.trim(),
      email: values.email.trim(),
      mobile: values.mobile.trim(),
      aadhaarLast4: values.aadhaarNumber.slice(-4),
      aadhaarVerified: values.aadhaarConsent,
      accountHolderName: values.accountHolderName.trim(),
      bankName: values.bankName.trim(),
      accountNumber: values.accountNumber.trim(),
      ifscCode: values.ifscCode.trim().toUpperCase(),
      branchName: values.branchName.trim(),
      verificationStatus: 'Pending',
    });
    setAuthorizedRoles(['supplier']);
    signIn('supplier');
    showToast('FPO / Supplier account created (offline mode)');
    router.replace('/supplier/(tabs)');
  };

  const handleCompleteConfirmedSupplier = async () => {
    const vals = supplierForm.getValues();
    setSubmitting(true);
    setSubmitError(null);
    try {
      const signInRes = await customerSupabaseRepository.signInCustomer(
        vals.email,
        vals.password
      );
      if (signInRes.error || !signInRes.user) {
        setSubmitError('Please confirm your email link first, then tap again.');
        return;
      }

      const supRes = await customerSupabaseRepository.registerSupplierProfile({
        orgName: vals.orgName,
        supplierType: vals.supplierType,
        contactPerson: vals.contactPerson,
        email: vals.email,
        mobile: vals.mobile,
        aadhaarNumber: vals.aadhaarNumber,
        aadhaarVerified: vals.aadhaarConsent,
        accountHolderName: vals.accountHolderName,
        bankName: vals.bankName,
        accountNumber: vals.accountNumber,
        ifscCode: vals.ifscCode,
        branchName: vals.branchName,
      });

      if (supRes.error || !supRes.supplierProfile) {
        setSubmitError(supRes.error ?? 'Unable to save supplier onboarding profile');
        return;
      }

      setSupplierProfile(supRes.supplierProfile);
      setAuthorizedRoles(['supplier']);
      await hydrateCustomerFromSupabase();
      signIn('supplier');
      showToast('FPO / Supplier workspace activated');
      router.replace('/supplier/(tabs)');
    } finally {
      setSubmitting(false);
    }
  };

  // Role Selection Landing — Mobile-First 3D Sliding Role Carousel strictly inside deep-green inner frame
  if (!selectedRole) {
    const frameWidth = Math.min(windowWidth, 460);
    const frameHeight = windowHeight;
    const sideSafeInset = Math.max(26, Math.round(frameWidth * 0.076));
    const topSafeInset = Math.max(insets.top + 10, Math.round(frameHeight * 0.078));
    const bottomSafeInset = Math.max(insets.bottom + 12, Math.round(frameHeight * 0.082));
    const innerSafeWidth = Math.max(268, frameWidth - sideSafeInset * 2);
    const innerSafeHeight = Math.max(460, frameHeight - topSafeInset - bottomSafeInset);
    const isCompactScreen = innerSafeHeight < 660 || frameWidth < 375;
    const reservedNonCarouselHeight = isCompactScreen ? 268 : 292;
    const maxCarouselStageHeight = Math.max(300, innerSafeHeight - reservedNonCarouselHeight);
    const headingFontSize = isCompactScreen ? 21 : frameWidth >= 420 ? 25 : 23;

    return (
      <View style={styles.carouselScreenRoot}>
        <Image
          source={{ uri: '/assets/aistudio/Ornate_Gold_and_Green_Shield_Frame_1__1300bce9.png' }}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
          pointerEvents="none"
        />

        {/* Complete content container strictly inset inside the deep-green inner shield area */}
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
            style={styles.greenInnerScroll}
            contentContainerStyle={styles.carouselScrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* 1 & 2. Brand Header + Gold-Ringed Back Button (inside green) */}
            <View style={styles.mobileHeaderRow}>
              <View style={styles.brandLockup}>
                <View style={styles.brandJarBadge}>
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
                  <Text style={styles.brandEnglish} numberOfLines={1}>
                    MA INTI PACHALLU
                  </Text>
                  <View style={styles.brandSubRow}>
                    <View style={styles.brandGoldRule} />
                    <Text style={styles.brandPicklePro}>PicklePro</Text>
                    <View style={styles.brandGoldRule} />
                  </View>
                </View>
              </View>

              <Pressable
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace('/auth/login')
                }
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Back to Sign In"
                style={({ pressed }) => [
                  styles.headerBackBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="arrow-back" size={16} color="#FFF7DF" />
              </Pressable>
            </View>

            {/* 3. Small Cream Pill with Leaf Accents: ROLE-BASED REGISTRATION */}
            <View style={styles.kickerRow}>
              <Ionicons name="leaf" size={14} color="#86EFAC" style={styles.kickerLeafLeft} />
              <View style={styles.kickerPill}>
                <Text style={styles.kickerPillText}>ROLE-BASED REGISTRATION</Text>
              </View>
              <Ionicons name="leaf" size={14} color="#86EFAC" />
            </View>

            {/* 4. Main Heading */}
            <Text
              style={[
                styles.heroHeading,
                { fontSize: headingFontSize, lineHeight: headingFontSize + 5 },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              Choose Your Account Type
            </Text>

            {/* 5. Subtitle + Subtle Diamond Flourish */}
            <Text style={[styles.heroSubtitle, isCompactScreen && styles.heroSubtitleCompact]}>
              Swipe and select the role that fits you in the MA INTI PACHALLU ecosystem.
            </Text>
            <View style={styles.heroFlourishRow}>
              <LinearGradient
                colors={['rgba(255, 255, 255, 0)', 'rgba(255, 243, 196, 0.78)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.heroFlourishLine}
              />
              <View style={styles.heroFlourishDiamond} />
              <LinearGradient
                colors={['rgba(255, 243, 196, 0.78)', 'rgba(255, 255, 255, 0)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={styles.heroFlourishLine}
              />
            </View>

            {/* 6 & 7. Horizontal 3D Sliding Card Carousel + Dots (strictly inside green container) */}
            <View style={[styles.carouselFrameMask, { width: innerSafeWidth }]}>
              <RoleSelectionCarousel
                initialIndex={0}
                maxStageWidth={innerSafeWidth}
                maxStageHeight={maxCarouselStageHeight}
                onSelectRoleContinue={handleRoleContinue}
              />
            </View>

            {/* 8. Invitation-Only Administrator Security Notice (Glowing Green Card) */}
            <View
              style={[
                styles.securityNoticeCard,
                Platform.OS === 'web'
                  ? ({ boxShadow: '0 0 18px rgba(74, 222, 128, 0.24)' } as any)
                  : undefined,
              ]}
            >
              <View style={styles.securityIconWrap}>
                <Ionicons name="lock-closed" size={16} color="#7C3AED" />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.securityNoticeText}>
                  {ADMIN_SECURITY_NOTICE}
                </Text>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/auth/login',
                      params: { role: 'verification_admin' },
                    })
                  }
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel="Authorized Super Admin Sign In"
                  testID="register-admin-signin-link"
                >
                  <Text style={styles.adminPortalLink}>Authorized Super Admin Sign In →</Text>
                </Pressable>
              </View>
            </View>

            {/* 9. Already have an account? Sign In (inside green safe container) */}
            <View style={styles.bottomSignInRow}>
              <Text
                style={[
                  styles.bottomSignInPrompt,
                  isCompactScreen && styles.bottomSignInPromptCompact,
                ]}
              >
                Already have an account?
              </Text>
              <Pressable
                onPress={() => router.replace('/auth/login')}
                accessibilityRole="button"
                accessibilityLabel="Sign In"
                testID="role-signin-btn"
                style={({ pressed }) => [
                  styles.bottomSignInPill,
                  isCompactScreen && styles.bottomSignInPillCompact,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.bottomSignInBtnText}>Sign In</Text>
                <Ionicons name="arrow-forward" size={13} color="#111827" />
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    );
  }

  // Manufacturer Role Form (Full Onboarding Wizard)
  if (selectedRole === 'manufacturer') {
    return (
      <BurgundyCanvas style={styles.flex}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TopBar
            title="Manufacturer Registration"
            showBack
            onBack={() => setSelectedRole(null)}
          />
          <ManufacturerOnboardingWizard />
        </KeyboardAvoidingView>
      </BurgundyCanvas>
    );
  }

  // Customer Role Form
  if (selectedRole === 'customer') {
    return (
      <BurgundyCanvas style={styles.flex}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TopBar
            title="Customer Registration"
            showBack
            onBack={() => setSelectedRole(null)}
          />
          <ScrollView
            style={styles.root}
            contentContainerStyle={[
              styles.scroll,
              { paddingBottom: Math.max(insets.bottom, 24) + 92 },
            ]}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.kicker}>CUSTOMER ACCOUNT</Text>
            <Text style={styles.title}>Create your pantry account</Text>
            <Text style={styles.subtitle}>
              Save your taste preferences, delivery addresses, and track artisanal pickle orders.
            </Text>

            {submitError && (
              <View style={styles.errBanner}>
                <Ionicons name="alert-circle" size={17} color={Burgundy.redText} />
                <Text style={styles.errBannerText}>{submitError}</Text>
              </View>
            )}

            <View style={styles.formCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.field}>
                <Text style={styles.label}>Full name *</Text>
                <Controller
                  control={customerForm.control}
                  name="fullName"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g. Ananya Reddy"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={[
                        styles.input,
                        customerForm.formState.errors.fullName && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {customerForm.formState.errors.fullName && (
                  <Text style={styles.err}>
                    {customerForm.formState.errors.fullName.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Gender *</Text>
                <Controller
                  control={customerForm.control}
                  name="gender"
                  render={({ field: { onChange, value } }) => (
                    <View style={styles.genderRow} accessibilityRole="radiogroup" accessibilityLabel="Gender">
                      {CUSTOMER_GENDER_OPTIONS.map((option) => {
                        const selected = value === option;
                        return (
                          <Pressable
                            key={option}
                            onPress={() => onChange(option)}
                            accessibilityRole="radio"
                            accessibilityLabel={option}
                            accessibilityState={{ checked: selected, selected }}
                            testID={`customer-gender-${option.toLowerCase()}`}
                            style={({ pressed }) => [
                              styles.genderOption,
                              selected && styles.genderOptionSelected,
                              customerForm.formState.errors.gender && !selected && styles.genderOptionErr,
                              pressed && styles.pressed,
                            ]}
                          >
                            <View style={[styles.genderRadio, selected && styles.genderRadioSelected]}>
                              {selected && <View style={styles.genderRadioDot} />}
                            </View>
                            <Text
                              style={[
                                styles.genderOptionText,
                                selected && styles.genderOptionTextSelected,
                              ]}
                            >
                              {option}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                />
                {customerForm.formState.errors.gender && (
                  <Text style={styles.err}>
                    {customerForm.formState.errors.gender.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Email address *</Text>
                <Controller
                  control={customerForm.control}
                  name="email"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="ananya@example.in"
                      placeholderTextColor={Burgundy.creamMuted}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      style={[
                        styles.input,
                        customerForm.formState.errors.email && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {customerForm.formState.errors.email && (
                  <Text style={styles.err}>{customerForm.formState.errors.email.message}</Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Mobile number *</Text>
                <Controller
                  control={customerForm.control}
                  name="mobile"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="+91 98765 43210"
                      placeholderTextColor={Burgundy.creamMuted}
                      keyboardType="phone-pad"
                      style={[
                        styles.input,
                        customerForm.formState.errors.mobile && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {customerForm.formState.errors.mobile && (
                  <Text style={styles.err}>{customerForm.formState.errors.mobile.message}</Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password *</Text>
                <View
                  style={[
                    styles.passwordBox,
                    customerForm.formState.errors.password && styles.inputErr,
                  ]}
                >
                  <Controller
                    control={customerForm.control}
                    name="password"
                    render={({ field: { onChange, value } }) => (
                      <TextInput
                        value={value}
                        onChangeText={onChange}
                        placeholder="Minimum 6 characters"
                        placeholderTextColor={Burgundy.creamMuted}
                        secureTextEntry={!showCustomerPassword}
                        style={styles.passwordInput}
                      />
                    )}
                  />
                  <Pressable onPress={() => setShowCustomerPassword((v) => !v)} hitSlop={8}>
                    <Text style={styles.showText}>
                      {showCustomerPassword ? 'Hide' : 'Show'}
                    </Text>
                  </Pressable>
                </View>
                {customerForm.formState.errors.password && (
                  <Text style={styles.err}>
                    {customerForm.formState.errors.password.message}
                  </Text>
                )}
              </View>
            </View>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <FrostedBackdrop variant="capsule" intensity={36} />
            <View style={styles.footerInner}>
              <Button
                title="Create Customer Account"
                fullWidth
                loading={submitting}
                onPress={customerForm.handleSubmit(completeCustomer)}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </BurgundyCanvas>
    );
  }

  // FPO / Supplier Role Form (Organization, Contact, Aadhaar Verification, Bank Details, Password)
  return (
    <BurgundyCanvas style={styles.flex}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar
          title="FPO / Supplier Registration"
          showBack
          onBack={() => {
            if (supplierStep === 2 && !pendingEmailConfirm) setSupplierStep(1);
            else setSelectedRole(null);
          }}
        />
        <ScrollView
          style={styles.root}
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: Math.max(insets.bottom, 24) + 96 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.progressWrap}>
            <Text style={styles.progressLabel}>
              STEP {supplierStep} OF 2 ·{' '}
              {supplierStep === 1 ? 'ORGANIZATION & CONTACT' : 'AADHAAR & BANK SETTLEMENT'}
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressSeg, styles.progressOn]} />
              <View style={[styles.progressSeg, supplierStep === 2 && styles.progressOn]} />
            </View>
          </View>

          {submitError && (
            <View style={styles.errBanner}>
              <Ionicons name="alert-circle" size={17} color={Burgundy.redText} />
              <Text style={styles.errBannerText}>{submitError}</Text>
            </View>
          )}

          {pendingEmailConfirm ? (
            <View style={styles.formCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.confirmBox}>
                <Ionicons name="mail-outline" size={26} color={Burgundy.goldLight} />
                <Text style={styles.confirmTitle}>Confirm your email address</Text>
                <Text style={styles.confirmBody}>
                  We sent a verification link to {supplierForm.getValues('email')}. Open the link in your inbox, then tap below to finish saving your Aadhaar & bank details.
                </Text>
              </View>
              <Button
                title="I've verified my email · Complete registration"
                fullWidth
                loading={submitting}
                onPress={handleCompleteConfirmedSupplier}
              />
            </View>
          ) : supplierStep === 1 ? (
          <>
            <Text style={styles.title}>Tell us about your organization</Text>
            <Text style={styles.subtitle}>
              Register as an FPO or agricultural supplier to list produce lots and receive manufacturer orders.
            </Text>

            <View style={styles.formCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.field}>
                <Text style={styles.label}>Supplier type *</Text>
                <Controller
                  control={supplierForm.control}
                  name="supplierType"
                  render={({ field: { onChange, value } }) => (
                    <View style={styles.pillRow}>
                      {SUPPLIER_TYPES.map((type) => (
                        <Pressable
                          key={type}
                          onPress={() => onChange(type)}
                          style={[styles.typeChip, value === type && styles.typeChipOn]}
                        >
                          <Text
                            style={[styles.typeText, value === type && styles.typeTextOn]}
                          >
                            {type}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Organization name *</Text>
                <Controller
                  control={supplierForm.control}
                  name="orgName"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g. GreenHarvest FPO"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={[
                        styles.input,
                        supplierForm.formState.errors.orgName && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.orgName && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.orgName.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Contact person *</Text>
                <Controller
                  control={supplierForm.control}
                  name="contactPerson"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g. Suresh Naidu"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={[
                        styles.input,
                        supplierForm.formState.errors.contactPerson && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.contactPerson && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.contactPerson.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Email address *</Text>
                <Controller
                  control={supplierForm.control}
                  name="email"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="contact@fpo.in"
                      placeholderTextColor={Burgundy.creamMuted}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      style={[
                        styles.input,
                        supplierForm.formState.errors.email && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.email && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.email.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Mobile number *</Text>
                <Controller
                  control={supplierForm.control}
                  name="mobile"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="+91 98765 44321"
                      placeholderTextColor={Burgundy.creamMuted}
                      keyboardType="phone-pad"
                      style={[
                        styles.input,
                        supplierForm.formState.errors.mobile && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.mobile && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.mobile.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password *</Text>
                <View
                  style={[
                    styles.passwordBox,
                    supplierForm.formState.errors.password && styles.inputErr,
                  ]}
                >
                  <Controller
                    control={supplierForm.control}
                    name="password"
                    render={({ field: { onChange, onBlur, value } }) => (
                      <TextInput
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        placeholder="Minimum 6 characters"
                        placeholderTextColor={Burgundy.creamMuted}
                        secureTextEntry={!showSupplierPassword}
                        style={styles.passwordInput}
                      />
                    )}
                  />
                  <Pressable onPress={() => setShowSupplierPassword((v) => !v)} hitSlop={8}>
                    <Text style={styles.showText}>
                      {showSupplierPassword ? 'Hide' : 'Show'}
                    </Text>
                  </Pressable>
                </View>
                {supplierForm.formState.errors.password && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.password.message}
                  </Text>
                )}
              </View>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.title}>Aadhaar & bank settlement</Text>
            <Text style={styles.subtitle}>
              Verify your Aadhaar identity and provide your bank settlement account for FPO purchase orders.
            </Text>

            <View style={styles.formCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <Text style={styles.sectionHeader}>Aadhaar Verification</Text>
              <View style={styles.field}>
                <Text style={styles.label}>12-digit Aadhaar number *</Text>
                <Controller
                  control={supplierForm.control}
                  name="aadhaarNumber"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={(txt) => onChange(txt.replace(/\D/g, '').slice(0, 12))}
                      placeholder="Enter 12-digit Aadhaar number"
                      placeholderTextColor={Burgundy.creamMuted}
                      keyboardType="number-pad"
                      maxLength={12}
                      style={[
                        styles.input,
                        supplierForm.formState.errors.aadhaarNumber && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {maskedAadhaar && (
                  <Text style={styles.helperGreen}>
                    Masked verification ID: {maskedAadhaar}
                  </Text>
                )}
                {supplierForm.formState.errors.aadhaarNumber && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.aadhaarNumber.message}
                  </Text>
                )}
              </View>

              <Controller
                control={supplierForm.control}
                name="aadhaarConsent"
                render={({ field: { onChange, value } }) => (
                  <Pressable
                    onPress={() => onChange(!value)}
                    style={styles.checkRow}
                  >
                    <View style={[styles.checkbox, value && styles.checkboxOn]}>
                      {value && <Ionicons name="checkmark" size={14} color={Burgundy.cream} />}
                    </View>
                    <Text style={styles.checkLabel}>
                      I authorize Aadhaar identity verification (only the masked last 4 digits are stored).
                    </Text>
                  </Pressable>
                )}
              />
              {supplierForm.formState.errors.aadhaarConsent && (
                <Text style={styles.err}>
                  {supplierForm.formState.errors.aadhaarConsent.message}
                </Text>
              )}

              <View style={styles.divider} />
              <Text style={styles.sectionHeader}>Bank Account Details</Text>

              <View style={styles.field}>
                <Text style={styles.label}>Account holder name *</Text>
                <Controller
                  control={supplierForm.control}
                  name="accountHolderName"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="As per bank passbook"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={[
                        styles.input,
                        supplierForm.formState.errors.accountHolderName && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.accountHolderName && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.accountHolderName.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Bank name *</Text>
                <Controller
                  control={supplierForm.control}
                  name="bankName"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={onChange}
                      placeholder="e.g. State Bank of India"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={[
                        styles.input,
                        supplierForm.formState.errors.bankName && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.bankName && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.bankName.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Account number *</Text>
                <Controller
                  control={supplierForm.control}
                  name="accountNumber"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={(txt) => onChange(txt.replace(/\D/g, '').slice(0, 18))}
                      placeholder="9 to 18 digits"
                      placeholderTextColor={Burgundy.creamMuted}
                      keyboardType="number-pad"
                      style={[
                        styles.input,
                        supplierForm.formState.errors.accountNumber && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.accountNumber && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.accountNumber.message}
                  </Text>
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Confirm account number *</Text>
                <Controller
                  control={supplierForm.control}
                  name="confirmAccountNumber"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={(txt) => onChange(txt.replace(/\D/g, '').slice(0, 18))}
                      placeholder="Re-enter account number"
                      placeholderTextColor={Burgundy.creamMuted}
                      keyboardType="number-pad"
                      style={[
                        styles.input,
                        supplierForm.formState.errors.confirmAccountNumber && styles.inputErr,
                      ]}
                    />
                  )}
                />
                {supplierForm.formState.errors.confirmAccountNumber && (
                  <Text style={styles.err}>
                    {supplierForm.formState.errors.confirmAccountNumber.message}
                  </Text>
                )}
              </View>

              <View style={styles.rowTwo}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>IFSC code *</Text>
                  <Controller
                    control={supplierForm.control}
                    name="ifscCode"
                    render={({ field: { onChange, value } }) => (
                      <TextInput
                        value={value}
                        onChangeText={(txt) => onChange(txt.toUpperCase().slice(0, 11))}
                        placeholder="SBIN0001234"
                        placeholderTextColor={Burgundy.creamMuted}
                        autoCapitalize="characters"
                        maxLength={11}
                        style={[
                          styles.input,
                          supplierForm.formState.errors.ifscCode && styles.inputErr,
                        ]}
                      />
                    )}
                  />
                  {supplierForm.formState.errors.ifscCode && (
                    <Text style={styles.err}>
                      {supplierForm.formState.errors.ifscCode.message}
                    </Text>
                  )}
                </View>

                <View style={styles.colHalf}>
                  <Text style={styles.label}>Branch name *</Text>
                  <Controller
                    control={supplierForm.control}
                    name="branchName"
                    render={({ field: { onChange, value } }) => (
                      <TextInput
                        value={value}
                        onChangeText={onChange}
                        placeholder="e.g. Chittoor Main"
                        placeholderTextColor={Burgundy.creamMuted}
                        style={[
                          styles.input,
                          supplierForm.formState.errors.branchName && styles.inputErr,
                        ]}
                      />
                    )}
                  />
                  {supplierForm.formState.errors.branchName && (
                    <Text style={styles.err}>
                      {supplierForm.formState.errors.branchName.message}
                    </Text>
                  )}
                </View>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      {!pendingEmailConfirm && (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <FrostedBackdrop variant="capsule" intensity={36} />
          <View style={styles.footerInner}>
            {supplierStep === 1 ? (
              <Button
                title="Continue to Aadhaar & Bank Details"
                fullWidth
                onPress={handleSupplierNext}
              />
            ) : (
              <View style={styles.footerRow}>
                <View style={styles.halfLeft}>
                  <Button
                    title="Back"
                    variant="secondary"
                    onPress={() => setSupplierStep(1)}
                  />
                </View>
                <View style={styles.halfRight}>
                  <Button
                    title="Submit Supplier Registration"
                    loading={submitting}
                    onPress={supplierForm.handleSubmit(completeSupplier)}
                  />
                </View>
              </View>
            )}
          </View>
        </View>
      )}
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
  carouselScreenRoot: {
    flex: 1,
    backgroundColor: '#0E4D14',
    overflow: 'hidden',
  },
  greenInnerSafeFrame: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  greenInnerScroll: {
    width: '100%',
    flex: 1,
  },
  carouselScrollContent: {
    width: '100%',
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  mobileHeaderRow: {
    width: '100%',
    paddingHorizontal: 38,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 4,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  brandJarBadge: {
    width: 38,
    height: 38,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: '#E5B94C',
    backgroundColor: BrandPalette.warmCream,
    ...Shadows.card,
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
    fontSize: 14,
    color: BrandPalette.white,
    letterSpacing: 0.6,
    lineHeight: 16,
    textAlign: 'center',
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
    backgroundColor: 'rgba(255, 243, 196, 0.55)',
  },
  brandPicklePro: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#FFF3C4',
    letterSpacing: 0.4,
  },
  headerBackBtn: {
    position: 'absolute',
    right: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.3,
    borderColor: '#E5B94C',
    backgroundColor: 'rgba(10, 48, 14, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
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
    backgroundColor: '#FFF7DF',
    borderWidth: 1,
    borderColor: '#E5B94C',
    paddingHorizontal: 13,
    paddingVertical: 3.5,
    borderRadius: 999,
    ...Shadows.card,
  },
  kickerPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.0,
    color: '#134E18',
  },
  heroHeading: {
    fontFamily: Fonts.serif,
    fontSize: 23,
    lineHeight: 28,
    color: '#FFFDF5',
    textAlign: 'center',
    paddingHorizontal: 6,
    marginBottom: 3,
    textShadowColor: 'rgba(6, 30, 8, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  heroSubtitle: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 15.5,
    color: 'rgba(255, 255, 255, 0.92)',
    textAlign: 'center',
    paddingHorizontal: 12,
    maxWidth: 300,
  },
  heroSubtitleCompact: {
    fontSize: 10.8,
    lineHeight: 14.5,
  },
  heroFlourishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 2,
  },
  heroFlourishLine: {
    width: 44,
    height: 1.2,
  },
  heroFlourishDiamond: {
    width: 5,
    height: 5,
    backgroundColor: '#FFF3C4',
    transform: [{ rotate: '45deg' }],
  },
  carouselFrameMask: {
    overflow: 'hidden',
    alignItems: 'center',
    borderRadius: 18,
  },
  securityNoticeCard: {
    width: '96%',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(13, 66, 22, 0.78)',
    borderWidth: 1.2,
    borderColor: 'rgba(134, 239, 172, 0.78)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  securityIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(243, 232, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  securityNoticeText: {
    fontFamily: Fonts.sans,
    fontSize: 10.8,
    lineHeight: 14.5,
    color: '#F0FDF4',
  },
  adminPortalLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.2,
    color: '#FDE047',
  },
  bottomSignInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  bottomSignInPrompt: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.94)',
  },
  bottomSignInPromptCompact: {
    fontSize: 11.2,
  },
  bottomSignInPill: {
    minHeight: 35,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.3,
    borderColor: '#E5B94C',
    backgroundColor: '#FFF7DF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bottomSignInPillCompact: {
    minHeight: 32,
    paddingHorizontal: 13,
  },
  bottomSignInBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.2,
    color: '#111827',
  },
  pressed: {
    opacity: 0.85,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  kicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.2,
    color: Burgundy.goldLight,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 31,
    color: Burgundy.cream,
    marginTop: 6,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Burgundy.creamSoft,
    marginBottom: 18,
  },
  progressWrap: {
    paddingBottom: 10,
  },
  progressLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: Burgundy.goldLight,
    marginBottom: 8,
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 6,
  },
  progressSeg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 243, 223, 0.2)',
  },
  progressOn: {
    backgroundColor: Burgundy.gold,
  },
  errBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    marginBottom: 12,
  },
  errBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: Burgundy.redText,
  },
  formCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
    ...WebGlassStyle.card(22),
  },
  sectionHeader: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
    marginBottom: 10,
  },
  divider: {
    height: 1,
    backgroundColor: Burgundy.glassBorder,
    marginVertical: 14,
  },
  field: {
    marginBottom: 13,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
    marginBottom: 6,
  },
  input: {
    height: 47,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 13,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  inputErr: {
    borderColor: Colors.chiliRed,
  },
  passwordBox: {
    height: 47,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  showText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.goldLight,
    paddingLeft: 10,
  },
  err: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.redText,
    marginTop: 4,
  },
  helperGreen: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.mintText,
    marginTop: 5,
  },
  genderRow: {
    flexDirection: 'row',
    gap: 10,
  },
  genderOption: {
    flex: 1,
    height: 47,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  genderOptionSelected: {
    borderWidth: 1.5,
    borderColor: BrandPalette.blue,
    backgroundColor: BrandPalette.blueSoft,
  },
  genderOptionErr: {
    borderColor: Colors.chiliRed,
  },
  genderRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorderBright,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BrandPalette.white,
  },
  genderRadioSelected: {
    borderColor: BrandPalette.blue,
  },
  genderRadioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: BrandPalette.blue,
  },
  genderOptionText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
  },
  genderOptionTextSelected: {
    fontFamily: Fonts.sansBold,
    color: BrandPalette.blueDark,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  typeChipOn: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  typeText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: Burgundy.creamSoft,
  },
  typeTextOn: {
    color: BrandPalette.white,
    fontFamily: Fonts.sansBold,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassInput,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.gold,
  },
  checkLabel: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: Burgundy.creamSoft,
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  colHalf: {
    flex: 1,
    marginBottom: 6,
  },
  confirmBox: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  confirmTitle: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: Burgundy.cream,
  },
  confirmBody: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Burgundy.creamSoft,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Burgundy.glassCapsule,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorderBright,
    paddingHorizontal: 18,
    paddingTop: 12,
    alignItems: 'center',
    overflow: 'hidden',
    ...WebGlassStyle.capsule(28),
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfLeft: { flex: 1 },
  halfRight: { flex: 1.8 },
});
