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
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { ManufacturerOnboardingWizard } from '@/components/manufacturer/ManufacturerOnboardingWizard';
import { useAppStore } from '@/store/useAppStore';
import {
  businessRegisterSchema,
  customerRegisterSchema,
} from '@/services';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';

export default function RegisterScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = useAppStore((s) => s.role);
  const signIn = useAppStore((s) => s.signIn);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const hydrateCustomerFromSupabase = useAppStore((s) => s.hydrateCustomerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);

  const [step, setStep] = useState(1);
  const [supplierType, setSupplierType] = useState('Farmer Producer Organization');
  const [scale, setScale] = useState('500–2,000 kg per month');

  const isCustomer = role === 'customer';
  const isSupplier = role === 'supplier';
  const isManufacturer = role === 'manufacturer';

  const customerForm = useForm({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: {
      fullName: 'Ananya Reddy',
      mobile: '+91 98765 43210',
      email: 'ananya@example.in',
      password: 'password123',
    },
  });

  const businessForm = useForm({
    resolver: zodResolver(businessRegisterSchema),
    defaultValues: {
      orgName: isSupplier ? 'GreenHarvest FPO' : 'Sri Lakshmi Foods',
      contactPerson: isSupplier ? 'Suresh Naidu' : 'K. Narayana',
      mobile: '+91 98765 44321',
      email: isSupplier ? 'contact@greenharvest.in' : 'owner@srilakshmifoods.in',
      fssaiNumber: '13624012000481',
      password: 'password123',
    },
  });

  const completeCustomer = async (values: {
    fullName: string;
    mobile: string;
    email: string;
    password: string;
  }) => {
    if (customerSupabaseRepository.isConfigured()) {
      const res = await customerSupabaseRepository.signUpCustomer(values);
      if (res.error || !res.user) {
        showToast(res.error ?? 'Unable to register account');
        return;
      }
      setCustomerUser(res.user);
      if (res.needsEmailConfirm) {
        showToast('Check your email to confirm your account, then sign in');
        router.replace('/auth/login');
        return;
      }
      await hydrateCustomerFromSupabase();
      signIn('customer');
      showToast('Customer account created');
      router.replace('/customer/(tabs)');
      return;
    }
    setCustomerUser({
      id: values.email.trim().toLowerCase(),
      email: values.email.trim(),
      fullName: values.fullName.trim(),
      mobile: values.mobile.trim(),
      role: 'customer',
    });
    signIn('customer');
    showToast('Customer account created (demo)');
    router.replace('/customer/(tabs)');
  };

  const completeBusiness = async () => {
    if (isSupplier && step === 1) {
      setStep(2);
      return;
    }
    const vals = businessForm.getValues();
    if (customerSupabaseRepository.isConfigured()) {
      const res = await customerSupabaseRepository.signUpCustomer({
        email: vals.email,
        password: vals.password,
        fullName: vals.contactPerson || vals.orgName,
        mobile: vals.mobile,
        role,
        fssaiNumber: vals.fssaiNumber,
        orgName: vals.orgName,
        productionScale: isManufacturer ? scale : undefined,
      });
      if (res.error || !res.user) {
        showToast(res.error ?? 'Unable to register business account');
        return;
      }
      setCustomerUser(res.user);
      if (res.needsEmailConfirm) {
        showToast('Check your email to confirm your account, then sign in');
        router.replace('/auth/login');
        return;
      }
      await hydrateCustomerFromSupabase();
    }
    signIn(role);
    showToast(
      isSupplier
        ? 'Supplier registration submitted for review'
        : 'Business workspace created'
    );
    router.replace(isSupplier ? '/supplier/(tabs)' : '/manufacturer/(tabs)');
  };

  if (isManufacturer) {
    return (
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title="Manufacturer Registration" showBack />
        <ManufacturerOnboardingWizard />
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar
        title={
          isCustomer
            ? 'Customer registration'
            : isSupplier
            ? 'Supplier registration'
            : 'Business registration'
        }
        showBack
      />
      <ScrollView
        style={styles.root}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: Math.max(insets.bottom, 24) + 84 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.progressWrap}>
          <Text style={styles.progressLabel}>
            STEP {step} OF {isSupplier ? 2 : 2} ·{' '}
            {isCustomer ? 'PERSONAL PROFILE' : isSupplier ? 'ORGANIZATION & DOCS' : 'BUSINESS SETUP'}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressSeg, styles.progressOn]} />
            <View style={[styles.progressSeg, step > 1 && styles.progressOn]} />
          </View>
        </View>

        {isCustomer ? (
          <>
            <Text style={styles.title}>Create your customer account</Text>
            <Text style={styles.subtitle}>
              Set up your account to save preferences, orders and addresses.
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Full name *</Text>
              <Controller
                control={customerForm.control}
                name="fullName"
                render={({ field: { onChange, value } }) => (
                  <TextInput value={value} onChangeText={onChange} style={styles.input} />
                )}
              />
              {customerForm.formState.errors.fullName && (
                <Text style={styles.err}>
                  {customerForm.formState.errors.fullName.message}
                </Text>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Mobile number *</Text>
              <Controller
                control={customerForm.control}
                name="mobile"
                render={({ field: { onChange, value } }) => (
                  <TextInput value={value} onChangeText={onChange} style={styles.input} />
                )}
              />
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
                    autoCapitalize="none"
                    style={styles.input}
                  />
                )}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password *</Text>
              <Controller
                control={customerForm.control}
                name="password"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    secureTextEntry
                    style={styles.input}
                  />
                )}
              />
            </View>
          </>
        ) : step === 1 ? (
          <>
            <Text style={styles.title}>
              {isSupplier
                ? 'Tell us about your organization'
                : 'Create your business workspace'}
            </Text>
            <Text style={styles.subtitle}>
              {isSupplier
                ? 'We’ll use these details to create your supplier profile.'
                : 'Verification and team permissions are configured after account creation.'}
            </Text>

            {isSupplier && (
              <View style={styles.field}>
                <Text style={styles.label}>Supplier type *</Text>
                <View style={styles.pillRow}>
                  {[
                    'Farmer Producer Organization',
                    'Agricultural Cooperative',
                    'Individual Farmer',
                  ].map((type) => (
                    <Pressable
                      key={type}
                      onPress={() => setSupplierType(type)}
                      style={[
                        styles.typeChip,
                        supplierType === type && styles.typeChipOn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.typeText,
                          supplierType === type && styles.typeTextOn,
                        ]}
                      >
                        {type}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>
                {isSupplier ? 'Organization name *' : 'Business name *'}
              </Text>
              <Controller
                control={businessForm.control}
                name="orgName"
                render={({ field: { onChange, value } }) => (
                  <TextInput value={value} onChangeText={onChange} style={styles.input} />
                )}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>
                {isSupplier ? 'Contact person *' : 'Owner or authorized contact *'}
              </Text>
              <Controller
                control={businessForm.control}
                name="contactPerson"
                render={({ field: { onChange, value } }) => (
                  <TextInput value={value} onChangeText={onChange} style={styles.input} />
                )}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Mobile number *</Text>
              <Controller
                control={businessForm.control}
                name="mobile"
                render={({ field: { onChange, value } }) => (
                  <TextInput value={value} onChangeText={onChange} style={styles.input} />
                )}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Email address *</Text>
              <Controller
                control={businessForm.control}
                name="email"
                render={({ field: { onChange, value } }) => (
                  <TextInput
                    value={value}
                    onChangeText={onChange}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                )}
              />
            </View>

            {isManufacturer && (
              <View style={styles.field}>
                <Text style={styles.label}>FSSAI number (for verification) *</Text>
                <Controller
                  control={businessForm.control}
                  name="fssaiNumber"
                  render={({ field: { onChange, value } }) => (
                    <TextInput
                      value={value}
                      onChangeText={(text) => onChange(text.replace(/[^0-9]/g, '').slice(0, 14))}
                      placeholder="Enter 14-digit FSSAI license number"
                      placeholderTextColor={Colors.muted}
                      keyboardType="number-pad"
                      maxLength={14}
                      style={styles.input}
                    />
                  )}
                />
                {businessForm.formState.errors.fssaiNumber && (
                  <Text style={styles.err}>
                    {businessForm.formState.errors.fssaiNumber.message}
                  </Text>
                )}
              </View>
            )}

            {isManufacturer && (
              <View style={styles.field}>
                <Text style={styles.label}>Approximate production scale</Text>
                <View style={styles.pillRow}>
                  {['Up to 500 kg/mo', '500–2,000 kg per month', '2,000+ kg/mo'].map((sc) => (
                    <Pressable
                      key={sc}
                      onPress={() => setScale(sc)}
                      style={[styles.typeChip, scale === sc && styles.typeChipOn]}
                    >
                      <Text
                        style={[styles.typeText, scale === sc && styles.typeTextOn]}
                      >
                        {sc}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.pendingBanner}>
              <Ionicons name="shield-checkmark-outline" size={20} color={Colors.turmericText} />
              <View style={styles.bannerCopy}>
                <Text style={styles.bannerTitle}>Business access starts under review</Text>
                <Text style={styles.bannerBody}>
                  No verified status is shown until submitted information has been reviewed.
                </Text>
              </View>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.title}>Business documents</Text>
            <Text style={styles.subtitle}>
              Submit applicable documents for review. Approval is granted only after verification.
            </Text>
            {[
              ['Organization registration', 'PDF, JPG or PNG · Required'],
              ['Applicable licence / FSSAI', 'Add only if relevant to your business'],
              ['Bank & settlement details', 'For approved invoice settlements'],
            ].map(([t, s]) => (
              <Pressable
                key={t}
                onPress={() => showToast(`${t} attached (demo)`)}
                style={styles.uploadCard}
              >
                <Ionicons name="document-text-outline" size={22} color={Colors.primaryGreen} />
                <View style={styles.uploadCopy}>
                  <Text style={styles.uploadTitle}>{t}</Text>
                  <Text style={styles.uploadSub}>{s}</Text>
                </View>
                <Ionicons name="add-circle-outline" size={22} color={Colors.primaryGreen} />
              </Pressable>
            ))}
            <View style={styles.pendingBanner}>
              <Ionicons name="shield-outline" size={20} color={Colors.turmericText} />
              <View style={styles.bannerCopy}>
                <Text style={styles.bannerTitle}>Verification happens after submission</Text>
                <Text style={styles.bannerBody}>
                  Your profile will show “Under review” until our verification team confirms your documents.
                </Text>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {isCustomer ? (
          <Button
            title="Create account & continue"
            fullWidth
            onPress={customerForm.handleSubmit(completeCustomer)}
          />
        ) : (
          <View style={styles.footerRow}>
            <View style={styles.halfLeft}>
              <Button
                title="Save draft"
                variant="secondary"
                onPress={() => showToast('Registration draft saved')}
              />
            </View>
            <View style={styles.halfRight}>
              <Button
                title={isSupplier && step === 1 ? 'Continue' : 'Submit & continue'}
                onPress={businessForm.handleSubmit(completeBusiness)}
              />
            </View>
          </View>
        )}
      </View>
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
    paddingHorizontal: 20,
  },
  progressWrap: {
    paddingTop: 14,
    paddingBottom: 6,
  },
  progressLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: Colors.muted,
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
    backgroundColor: Colors.line,
  },
  progressOn: {
    backgroundColor: Colors.primaryGreen,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 31,
    color: Colors.darkGreen,
    marginTop: 16,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Colors.muted,
    marginBottom: 18,
  },
  field: {
    marginBottom: 13,
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.ink,
    marginBottom: 6,
  },
  input: {
    height: 47,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    paddingHorizontal: 13,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
  },
  err: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.chiliRed,
    marginTop: 4,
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
    borderColor: Colors.line,
    backgroundColor: Colors.white,
  },
  typeChipOn: {
    backgroundColor: Colors.primaryGreen,
    borderColor: Colors.primaryGreen,
  },
  typeText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: Colors.muted,
  },
  typeTextOn: {
    color: Colors.white,
    fontFamily: Fonts.sansBold,
  },
  pendingBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Colors.turmericSoft,
    marginTop: 10,
  },
  bannerCopy: {
    flex: 1,
    gap: 3,
  },
  bannerTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Colors.turmericText,
  },
  bannerBody: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 16,
    color: Colors.turmericText,
  },
  uploadCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    marginBottom: 10,
  },
  uploadCopy: {
    flex: 1,
    gap: 2,
  },
  uploadTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Colors.ink,
  },
  uploadSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.muted,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderTopWidth: 1,
    borderTopColor: Colors.line,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfLeft: { flex: 1 },
  halfRight: { flex: 1.3 },
});
