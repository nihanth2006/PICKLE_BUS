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
import { Burgundy, Colors, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { BrandMark } from '@/components/common/BrandMark';
import { ManufacturerOnboardingWizard } from '@/components/manufacturer/ManufacturerOnboardingWizard';
import { useAppStore } from '@/store/useAppStore';
import {
  customerRegisterSchema,
  supplierRegisterSchema,
} from '@/services';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';

type PublicRegistrationRole = 'customer' | 'supplier' | 'manufacturer';

const PUBLIC_REGISTRATION_OPTIONS: {
  role: PublicRegistrationRole;
  title: string;
  subtitle: string;
  badge: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
}[] = [
  {
    role: 'customer',
    title: 'Customer',
    subtitle: 'Shop authentic Andhra pickles, save preferences & track deliveries',
    badge: 'INSTANT ACCESS',
    icon: 'cart-outline',
    iconBg: Burgundy.goldSoft,
    iconColor: Burgundy.goldLight,
  },
  {
    role: 'supplier',
    title: 'FPO / Supplier',
    subtitle: 'Supply mangoes, chillies & cold-pressed oils with bank & Aadhaar KYC',
    badge: 'B2B PARTNER',
    icon: 'cube-outline',
    iconBg: Burgundy.mintBg,
    iconColor: Burgundy.mintText,
  },
  {
    role: 'manufacturer',
    title: 'Manufacturer',
    subtitle: 'Register your pickle facility with GST, PAN, FSSAI & verification docs',
    badge: 'APPROVAL REQUIRED',
    icon: 'flask-outline',
    iconBg: Burgundy.redBg,
    iconColor: Burgundy.redText,
  },
];

const SUPPLIER_TYPES = [
  'Farmer Producer Organization',
  'Agricultural Cooperative',
  'Individual Farmer',
];

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const setAuthorizedRoles = useAppStore((s) => s.setAuthorizedRoles);
  const setSupplierProfile = useAppStore((s) => s.setSupplierProfile);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedRole, setSelectedRole] = useState<PublicRegistrationRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showCustomerPassword, setShowCustomerPassword] = useState(false);
  const [showSupplierPassword, setShowSupplierPassword] = useState(false);
  const [supplierStep, setSupplierStep] = useState<1 | 2>(1);
  const [pendingEmailConfirm, setPendingEmailConfirm] = useState(false);

  const customerForm = useForm({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: {
      fullName: '',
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

  // Role Selection Landing (3 Public Roles Only)
  if (!selectedRole) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar
          title="Create New Account"
          showBack
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/auth/login'))}
        />
        <ScrollView
          contentContainerStyle={[
            styles.pickerScroll,
            { paddingBottom: Math.max(insets.bottom, 24) + 16 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandMini}>
            <BrandMark />
          </View>

          <Text style={styles.kicker}>ROLE-BASED REGISTRATION</Text>
          <Text style={styles.title}>Choose your account type</Text>
          <Text style={styles.subtitle}>
            Select how you participate in the MA INTI PACHALLU ecosystem. Each registration collects only the verification details required for your role.
          </Text>

          <View style={styles.roleCards}>
            {PUBLIC_REGISTRATION_OPTIONS.map((option) => (
              <Pressable
                key={option.role}
                onPress={() => {
                  setSubmitError(null);
                  setPendingEmailConfirm(false);
                  setSupplierStep(1);
                  setSelectedRole(option.role);
                }}
                style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
              >
                <FrostedBackdrop intensity={24} />
                <View style={[styles.roleIconBox, { backgroundColor: option.iconBg }]}>
                  <Ionicons name={option.icon} size={23} color={option.iconColor} />
                </View>
                <View style={styles.roleCopy}>
                  <View style={styles.roleHeadRow}>
                    <Text style={styles.roleTitle}>{option.title}</Text>
                    <View style={styles.roleTag}>
                      <Text style={styles.roleTagText}>{option.badge}</Text>
                    </View>
                  </View>
                  <Text style={styles.roleSub}>{option.subtitle}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Burgundy.creamMuted} />
              </Pressable>
            ))}
          </View>

          <View style={styles.adminInviteNotice}>
            <FrostedBackdrop variant="elevated" intensity={24} />
            <Ionicons name="lock-closed-outline" size={16} color={Burgundy.goldLight} />
            <Text style={styles.adminInviteText}>
              Verification Administrator accounts are invitation-only and assigned exclusively by an authorized Super Admin.
            </Text>
          </View>

          <View style={styles.loginBackRow}>
            <Text style={styles.loginBackLabel}>Already have an account? </Text>
            <Pressable onPress={() => router.replace('/auth/login')}>
              <Text style={styles.loginBackLink}>Sign In</Text>
            </Pressable>
          </View>
        </ScrollView>
      </BurgundyCanvas>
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
  pickerScroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  brandMini: {
    marginBottom: 14,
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
  roleCards: {
    gap: 11,
  },
  roleCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
    ...WebGlassStyle.card(22),
  },
  pressed: {
    opacity: 0.85,
  },
  roleIconBox: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleCopy: {
    flex: 1,
    gap: 4,
  },
  roleHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  roleTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: Burgundy.cream,
  },
  roleTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  roleTagText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    color: Burgundy.goldLight,
  },
  roleSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 16,
    color: Burgundy.creamSoft,
  },
  adminInviteNotice: {
    marginTop: 16,
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  adminInviteText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 16,
    color: Burgundy.creamSoft,
  },
  loginBackRow: {
    marginTop: 22,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginBackLabel: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.creamSoft,
  },
  loginBackLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.goldLight,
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
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.gold,
  },
  typeText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: Burgundy.creamSoft,
  },
  typeTextOn: {
    color: Burgundy.cream,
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
