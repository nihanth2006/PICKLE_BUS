import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { Burgundy, Colors, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  BUSINESS_TYPE_OPTIONS,
  PACKAGING_TYPE_OPTIONS,
  PICKLE_TYPE_OPTIONS,
  PRODUCTION_CAPACITY_OPTIONS,
  manufacturerAccountSchema,
  manufacturerBankSchema,
  manufacturerBusinessSchema,
  manufacturerManufacturingSchema,
} from '@/services';
import {
  pickLocalFile,
  uploadManufacturerDocument,
  validateManufacturerFile,
} from '@/lib/supabaseStorage';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import { manufacturerSupabaseRepository } from '@/data/repositories/manufacturerSupabaseRepository';
import { useAppStore } from '@/store/useAppStore';
import {
  BusinessType,
  ManufacturerDocType,
  ManufacturerDocument,
} from '@/types';
import { translateCategory, translateStatus, useTranslation } from '@/lib/i18n';

interface ManufacturerOnboardingWizardProps {
  initialStep?: number;
  onSubmitted?: () => void;
}

const STEP_LABELS = ['ACCOUNT', 'BUSINESS', 'MANUFACTURING', 'DOCUMENTS'] as const;

const DOC_SLOTS: {
  docType: ManufacturerDocType;
  title: string;
  subtitle: string;
  required: boolean;
  accept: string;
  multiple?: boolean;
}[] = [
  {
    docType: 'fssai_certificate',
    title: 'FSSAI License Certificate',
    subtitle: 'PDF, JPG or PNG · Max 10 MB',
    required: true,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*',
  },
  {
    docType: 'business_registration',
    title: 'Business Registration Proof',
    subtitle: 'Udyam / Partnership Deed / Incorporation · PDF, JPG or PNG',
    required: true,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*',
  },
  {
    docType: 'pan_card',
    title: 'Company / Proprietor PAN Card',
    subtitle: 'PDF, JPG or PNG · Max 10 MB',
    required: true,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*',
  },
  {
    docType: 'owner_id_proof',
    title: 'Owner / Signatory ID Proof',
    subtitle: 'Aadhaar / Passport / Voter ID · PDF, JPG or PNG',
    required: true,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*',
  },
  {
    docType: 'gst_certificate',
    title: 'GST Registration Certificate',
    subtitle: 'Upload if GST registered · PDF, JPG or PNG',
    required: false,
    accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*',
  },
  {
    docType: 'factory_photo',
    title: 'Manufacturing Unit / Curing Area Photo',
    subtitle: 'Recent facility & hygiene photo · JPG or PNG',
    required: false,
    accept: '.jpg,.jpeg,.png,.webp,image/*',
  },
  {
    docType: 'product_image',
    title: 'Product Jar & Packaging Sample Images',
    subtitle: 'Optional · You can upload multiple jar photos',
    required: false,
    accept: '.jpg,.jpeg,.png,.webp,image/*',
    multiple: true,
  },
];

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ManufacturerOnboardingWizard({
  initialStep,
  onSubmitted,
}: ManufacturerOnboardingWizardProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerBankDetails = useAppStore((s) => s.manufacturerBankDetails);
  const manufacturerDocuments = useAppStore((s) => s.manufacturerDocuments);
  const setCustomerUser = useAppStore((s) => s.setCustomerUser);
  const signIn = useAppStore((s) => s.signIn);
  const hydrateManufacturerFromSupabase = useAppStore((s) => s.hydrateManufacturerFromSupabase);
  const showToast = useAppStore((s) => s.showToast);

  const hasAccountSession = Boolean(customerUser?.id && manufacturerProfile?.id);

  const [step, setStep] = useState<number>(
    initialStep ?? (hasAccountSession ? Math.max(2, manufacturerProfile?.currentStep ?? 2) : 1)
  );
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [needsEmailConfirmNotice, setNeedsEmailConfirmNotice] = useState(false);

  // Mobile OTP local UI state
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [smsProviderFallback, setSmsProviderFallback] = useState(false);

  // Step 1 fields
  const [fullName, setFullName] = useState(
    manufacturerProfile?.fullName || customerUser?.fullName || ''
  );
  const [businessEmail, setBusinessEmail] = useState(
    manufacturerProfile?.businessEmail || customerUser?.email || ''
  );
  const [mobileNumber, setMobileNumber] = useState(
    manufacturerProfile?.mobileNumber || customerUser?.mobile || ''
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(
    Boolean(manufacturerProfile?.termsAccepted)
  );

  // Step 2 Business fields
  const [companyName, setCompanyName] = useState(manufacturerProfile?.companyName ?? '');
  const [businessType, setBusinessType] = useState<BusinessType>(
    manufacturerProfile?.businessType ?? 'Sole Proprietorship'
  );
  const [businessRegNumber, setBusinessRegNumber] = useState(
    manufacturerProfile?.businessRegNumber ?? ''
  );
  const [gstin, setGstin] = useState(manufacturerProfile?.gstin ?? '');
  const [panNumber, setPanNumber] = useState(manufacturerProfile?.panNumber ?? '');
  const [yearOfEstablishment, setYearOfEstablishment] = useState(
    manufacturerProfile?.yearOfEstablishment
      ? String(manufacturerProfile.yearOfEstablishment)
      : '2018'
  );
  const [businessAddress, setBusinessAddress] = useState(
    manufacturerProfile?.businessAddress ?? ''
  );
  const [stateName, setStateName] = useState(manufacturerProfile?.state ?? '');
  const [district, setDistrict] = useState(manufacturerProfile?.district ?? '');
  const [city, setCity] = useState(manufacturerProfile?.city ?? '');
  const [pinCode, setPinCode] = useState(manufacturerProfile?.pinCode ?? '');
  const [manufacturingUnitAddress, setManufacturingUnitAddress] = useState(
    manufacturerProfile?.manufacturingUnitAddress ?? ''
  );
  const [contactPersonName, setContactPersonName] = useState(
    manufacturerProfile?.contactPersonName || manufacturerProfile?.fullName || ''
  );
  const [designation, setDesignation] = useState(
    manufacturerProfile?.designation || 'Managing Owner'
  );
  const [alternateMobile, setAlternateMobile] = useState(
    manufacturerProfile?.alternateMobile ?? ''
  );

  // Optional Bank Details
  const [showBankSection, setShowBankSection] = useState(
    Boolean(manufacturerBankDetails?.accountNumber)
  );
  const [accountHolderName, setAccountHolderName] = useState(
    manufacturerBankDetails?.accountHolderName ?? ''
  );
  const [bankName, setBankName] = useState(manufacturerBankDetails?.bankName ?? '');
  const [accountNumber, setAccountNumber] = useState(
    manufacturerBankDetails?.accountNumber ?? ''
  );
  const [confirmAccountNumber, setConfirmAccountNumber] = useState(
    manufacturerBankDetails?.accountNumber ?? ''
  );
  const [ifscCode, setIfscCode] = useState(manufacturerBankDetails?.ifscCode ?? '');
  const [branchName, setBranchName] = useState(manufacturerBankDetails?.branchName ?? '');

  // Step 3 Manufacturing fields
  const [pickleTypes, setPickleTypes] = useState<string[]>(
    manufacturerProfile?.pickleTypes?.length ? manufacturerProfile.pickleTypes : ['Mango Pickles']
  );
  const [productionCapacity, setProductionCapacity] = useState(
    manufacturerProfile?.productionCapacity || '500–2,000 kg/month'
  );
  const [fssaiNumber, setFssaiNumber] = useState(manufacturerProfile?.fssaiNumber ?? '');
  const [fssaiExpiryDate, setFssaiExpiryDate] = useState(
    manufacturerProfile?.fssaiExpiryDate || '2028-03-31'
  );
  const [packagingTypes, setPackagingTypes] = useState<string[]>(
    manufacturerProfile?.packagingTypes?.length
      ? manufacturerProfile.packagingTypes
      : ['Glass Jars']
  );
  const [shelfLifeStandards, setShelfLifeStandards] = useState(
    manufacturerProfile?.shelfLifeStandards || '12 months sealed ambient storage'
  );
  const [rawMaterialSources, setRawMaterialSources] = useState(
    manufacturerProfile?.rawMaterialSources ?? ''
  );
  const [hygieneCertifications, setHygieneCertifications] = useState(
    manufacturerProfile?.hygieneCertifications ?? ''
  );

  // Step 4 Document upload states
  const [localDocs, setLocalDocs] = useState<ManufacturerDocument[]>(manufacturerDocuments);
  const [uploadingDocType, setUploadingDocType] = useState<ManufacturerDocType | null>(null);
  const [uploadProgressPct, setUploadProgressPct] = useState<number>(0);

  useEffect(() => {
    setLocalDocs(manufacturerDocuments);
  }, [manufacturerDocuments]);

  useEffect(() => {
    if (manufacturerProfile) {
      if (!fullName) setFullName(manufacturerProfile.fullName);
      if (!businessEmail) setBusinessEmail(manufacturerProfile.businessEmail);
      if (!mobileNumber) setMobileNumber(manufacturerProfile.mobileNumber);
      if (!contactPersonName && manufacturerProfile.fullName) {
        setContactPersonName(manufacturerProfile.fullName);
      }
    }
  }, [manufacturerProfile]);

  const toggleMulti = (list: string[], value: string, setter: (v: string[]) => void) => {
    if (list.includes(value)) {
      setter(list.filter((item) => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const handleStep1CreateAccount = async () => {
    setFormError(null);
    if (hasAccountSession) {
      setStep(2);
      return;
    }

    const parsed = manufacturerAccountSchema.safeParse({
      fullName,
      businessEmail,
      mobileNumber,
      password,
      confirmPassword,
      termsAccepted,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Please check account fields');
      return;
    }

    setBusy(true);
    try {
      const res = await customerSupabaseRepository.signUpCustomer({
        email: parsed.data.businessEmail,
        password: parsed.data.password,
        fullName: parsed.data.fullName,
        mobile: parsed.data.mobileNumber,
      });
      if (res.error || !res.user) {
        setFormError(res.error ?? 'Unable to create manufacturer account');
        return;
      }

      setCustomerUser(res.user);

      if (res.needsEmailConfirm) {
        setNeedsEmailConfirmNotice(true);
        showToast('Verification link sent to your business email');
        return;
      }

      signIn('manufacturer');
      const saveRes = await manufacturerSupabaseRepository.saveProfileDraft({
        fullName: parsed.data.fullName,
        businessEmail: parsed.data.businessEmail,
        mobileNumber: parsed.data.mobileNumber,
        emailVerified: true,
        mobileVerified: false,
        termsAccepted: true,
        contactPersonName: parsed.data.fullName,
        currentStep: 2,
        status: 'Draft',
      });

      if (saveRes.error) {
        setFormError(saveRes.error);
        return;
      }
      useAppStore.getState().setAuthorizedRoles(['manufacturer']);
      await useAppStore.getState().hydrateCustomerFromSupabase();
      await hydrateManufacturerFromSupabase();
      showToast('Manufacturer account created · Continue with business details');
      setStep(2);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEmailStatus = async () => {
    setBusy(true);
    const res = await manufacturerSupabaseRepository.checkEmailVerification();
    setBusy(false);
    if (res.verified) {
      setNeedsEmailConfirmNotice(false);
      signIn('manufacturer');
      useAppStore.getState().setAuthorizedRoles(['manufacturer']);
      await useAppStore.getState().hydrateCustomerFromSupabase();
      await hydrateManufacturerFromSupabase();
      showToast('Business email verified');
      setStep(2);
    } else {
      showToast('Email verification pending — check your inbox and tap again');
    }
  };

  const handleResendEmail = async () => {
    setBusy(true);
    const res = await manufacturerSupabaseRepository.resendVerificationEmail(businessEmail);
    setBusy(false);
    showToast(res.ok ? 'Verification email re-sent' : res.error ?? 'Unable to resend email');
  };

  const handleRequestMobileOtp = async () => {
    setBusy(true);
    const res = await manufacturerSupabaseRepository.requestMobileVerificationOtp(mobileNumber);
    setBusy(false);
    if (res.sent) {
      setOtpRequested(true);
      setSmsProviderFallback(false);
      showToast('Verification OTP sent to your mobile number');
    } else if (!res.smsProviderAvailable) {
      setSmsProviderFallback(true);
      showToast('SMS OTP provider not enabled on project — use instant mobile confirmation below');
    } else {
      showToast(res.error ?? 'Could not send mobile OTP');
    }
  };

  const handleVerifyMobileOtp = async () => {
    if (otpInput.trim().length < 4) {
      showToast('Enter the verification code sent to your mobile');
      return;
    }
    setBusy(true);
    const res = await manufacturerSupabaseRepository.verifyMobileOtp(mobileNumber, otpInput);
    setBusy(false);
    if (res.verified) {
      await hydrateManufacturerFromSupabase();
      setOtpRequested(false);
      showToast('Mobile number verified');
    } else {
      showToast(res.error ?? 'Invalid verification code');
    }
  };

  const handleConfirmMobileDirect = async () => {
    setBusy(true);
    const res = await manufacturerSupabaseRepository.markMobileConfirmed();
    setBusy(false);
    if (res.ok) {
      await hydrateManufacturerFromSupabase();
      showToast('Mobile contact confirmed');
    } else {
      showToast(res.error ?? 'Unable to confirm mobile');
    }
  };

  const persistBusinessAndOptionalBank = async (
    nextStep: number,
    validateStrict: boolean
  ): Promise<boolean> => {
    setFormError(null);
    if (validateStrict) {
      const parsed = manufacturerBusinessSchema.safeParse({
        companyName,
        businessType,
        businessRegNumber,
        gstin,
        panNumber,
        yearOfEstablishment,
        businessAddress,
        state: stateName,
        district,
        city,
        pinCode,
        manufacturingUnitAddress,
        contactPersonName,
        designation,
        alternateMobile,
      });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? 'Please review business information');
        return false;
      }
      const anyBankFilled =
        showBankSection &&
        (accountHolderName.trim() ||
          bankName.trim() ||
          accountNumber.trim() ||
          ifscCode.trim() ||
          branchName.trim());
      if (anyBankFilled) {
        const bankParsed = manufacturerBankSchema.safeParse({
          accountHolderName,
          bankName,
          accountNumber,
          confirmAccountNumber,
          ifscCode,
          branchName,
        });
        if (!bankParsed.success) {
          setFormError(bankParsed.error.issues[0]?.message ?? 'Please verify bank details');
          return false;
        }
      }
    }

    setBusy(true);
    try {
      const yr = parseInt(yearOfEstablishment, 10);
      const res = await manufacturerSupabaseRepository.saveProfileDraft({
        fullName: fullName || contactPersonName,
        businessEmail,
        mobileNumber,
        companyName,
        businessType,
        businessRegNumber,
        gstin: gstin.toUpperCase(),
        panNumber: panNumber.toUpperCase(),
        yearOfEstablishment: Number.isFinite(yr) ? yr : undefined,
        businessAddress,
        state: stateName,
        district,
        city,
        pinCode,
        manufacturingUnitAddress,
        contactPersonName,
        designation,
        alternateMobile,
        currentStep: nextStep,
      });
      if (res.error) {
        setFormError(res.error);
        return false;
      }

      if (
        showBankSection &&
        accountNumber.trim() &&
        ifscCode.trim() &&
        accountHolderName.trim() &&
        bankName.trim()
      ) {
        const bankRes = await manufacturerSupabaseRepository.saveBankDetails({
          accountHolderName,
          bankName,
          accountNumber,
          ifscCode,
          branchName,
        });
        if (bankRes.error) {
          setFormError(bankRes.error);
          return false;
        }
      }

      await hydrateManufacturerFromSupabase();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const persistManufacturing = async (
    nextStep: number,
    validateStrict: boolean
  ): Promise<boolean> => {
    setFormError(null);
    if (validateStrict) {
      const parsed = manufacturerManufacturingSchema.safeParse({
        pickleTypes,
        productionCapacity,
        fssaiNumber,
        fssaiExpiryDate,
        packagingTypes,
        shelfLifeStandards,
        rawMaterialSources,
        hygieneCertifications,
      });
      if (!parsed.success) {
        setFormError(
          parsed.error.issues[0]?.message ?? 'Please review manufacturing details'
        );
        return false;
      }
    }

    setBusy(true);
    try {
      const res = await manufacturerSupabaseRepository.saveProfileDraft({
        pickleTypes,
        productionCapacity,
        fssaiNumber,
        fssaiExpiryDate,
        packagingTypes,
        shelfLifeStandards,
        rawMaterialSources,
        hygieneCertifications,
        currentStep: nextStep,
      });
      if (res.error) {
        setFormError(res.error);
        return false;
      }
      await hydrateManufacturerFromSupabase();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!hasAccountSession) {
      setFormError('Create your Step 1 account first so your draft can be saved securely.');
      return;
    }
    let ok = true;
    if (step === 2) ok = await persistBusinessAndOptionalBank(2, false);
    else if (step === 3) ok = await persistManufacturing(3, false);
    else {
      setBusy(true);
      await manufacturerSupabaseRepository.saveProfileDraft({ currentStep: step });
      setBusy(false);
    }
    if (ok) {
      showToast('Draft saved to your PicklePro account');
    }
  };

  const handlePickAndUploadDoc = async (docType: ManufacturerDocType, accept: string) => {
    if (Platform.OS !== 'web') {
      showToast('Document upload picker works cleanly on web; use web preview to attach PDF/JPG/PNG.');
      return;
    }
    const picked = await pickLocalFile(accept);
    if (!picked) return;

    const validationErr = validateManufacturerFile({
      name: picked.name,
      mimeType: picked.mimeType,
      size: picked.size,
    });
    if (validationErr) {
      setFormError(validationErr);
      showToast(validationErr);
      return;
    }

    setFormError(null);
    setUploadingDocType(docType);
    setUploadProgressPct(35);

    const uploaded = await uploadManufacturerDocument({
      docType,
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
      manufacturerId: customerUser?.id,
    });

    if (uploaded.error || !uploaded.data) {
      setUploadingDocType(null);
      setUploadProgressPct(0);
      setFormError(uploaded.error ?? 'Upload failed');
      showToast(uploaded.error ?? 'Upload failed');
      return;
    }

    setUploadProgressPct(80);
    const saved = await manufacturerSupabaseRepository.saveDocumentRecord({
      docType,
      fileName: uploaded.data.fileName,
      mimeType: uploaded.data.mimeType,
      fileSizeBytes: uploaded.data.sizeBytes,
      storageBucket: uploaded.data.bucket,
      storagePath: uploaded.data.path,
    });

    setUploadProgressPct(100);
    setUploadingDocType(null);

    if (saved.error || !saved.document) {
      setFormError(saved.error ?? 'Unable to record uploaded document');
      return;
    }

    await hydrateManufacturerFromSupabase();
    showToast(`${picked.name} uploaded securely`);
  };

  const handleSubmitFinal = async () => {
    setFormError(null);
    const missingRequired = DOC_SLOTS.filter(
      (slot) => slot.required && !localDocs.some((d) => d.docType === slot.docType)
    );
    if (missingRequired.length > 0) {
      setFormError(
        `Upload required document(s): ${missingRequired.map((d) => d.title).join(', ')}`
      );
      return;
    }

    setBusy(true);
    try {
      const res = await manufacturerSupabaseRepository.submitApplication();
      if (res.error || !res.profile) {
        setFormError(res.error ?? 'Unable to submit application');
        return;
      }
      await hydrateManufacturerFromSupabase();
      showToast('Manufacturer application submitted for Admin verification');
      if (onSubmitted) {
        onSubmitted();
      } else {
        router.replace('/manufacturer/onboarding-status');
      }
    } finally {
      setBusy(false);
    }
  };

  const renderLabel = (label: string, required?: boolean) => (
    <Text style={styles.label}>
      {label}
      {required ? ' *' : ''}
    </Text>
  );

  return (
    <BurgundyCanvas style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 96 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.innerColumn}>
          {/* Progress Header */}
          <View style={styles.progressWrap}>
            <Text style={styles.progressLabel}>
              {t('manufacturer.onboardingWizard.stepOf', { step })} ·{' '}
              {
                [
                  t('manufacturer.onboardingWizard.step1Pill'),
                  t('manufacturer.onboardingWizard.step2Pill'),
                  t('manufacturer.onboardingWizard.step3Pill'),
                  t('manufacturer.onboardingWizard.step4Pill'),
                ][step - 1]
              }
            </Text>
            <View style={styles.progressTrack}>
              {[1, 2, 3, 4].map((num) => (
                <Pressable
                  key={num}
                  disabled={!hasAccountSession || num > Math.max(step, manufacturerProfile?.currentStep ?? 1)}
                  onPress={() => hasAccountSession && setStep(num)}
                  style={[styles.progressSeg, step >= num && styles.progressOn]}
                />
              ))}
            </View>
            <View style={styles.stepPillRow}>
              {[
                t('manufacturer.onboardingWizard.step1Pill'),
                t('manufacturer.onboardingWizard.step2Pill'),
                t('manufacturer.onboardingWizard.step3Pill'),
                t('manufacturer.onboardingWizard.step4Pill'),
              ].map((lbl, idx) => {
                const sNum = idx + 1;
                const active = step === sNum;
                const done = step > sNum;
                return (
                  <Text
                    key={lbl}
                    style={[
                      styles.stepMini,
                      active && styles.stepMiniActive,
                      done && styles.stepMiniDone,
                    ]}
                  >
                    {lbl}
                  </Text>
                );
              })}
            </View>
          </View>

          {manufacturerProfile?.status === 'Rejected' && Boolean(manufacturerProfile.rejectionReason) && (
            <View style={styles.rejectionBanner}>
              <Ionicons name="alert-circle" size={18} color={Colors.chiliRedDark} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rejectionTitle}>Corrections Requested by Admin</Text>
                <Text style={styles.rejectionBody}>{manufacturerProfile.rejectionReason}</Text>
              </View>
            </View>
          )}

          {Boolean(manufacturerProfile?.requestedDocsNote) && (
            <View style={styles.pendingBanner}>
              <Ionicons name="document-attach-outline" size={18} color={Colors.turmericText} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.bannerTitle}>Additional Document Request</Text>
                <Text style={styles.bannerBody}>{manufacturerProfile?.requestedDocsNote}</Text>
              </View>
            </View>
          )}

          {formError && (
            <View style={styles.errorBanner}>
              <Ionicons name="warning-outline" size={18} color={Colors.chiliRedDark} />
              <Text style={styles.errorBannerText}>{formError}</Text>
            </View>
          )}

          {/* STEP 1: ACCOUNT */}
          {step === 1 && (
            <>
              <Text style={styles.title}>{t('manufacturer.onboardingWizard.step1Heading')}</Text>
              <Text style={styles.subtitle}>
                {t('onboardingStatus.statuses.Draft.description')}
              </Text>

              {hasAccountSession && (
                <View style={styles.verifyCard}>
                  <FrostedBackdrop />
                  <View style={styles.verifyRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.verifyTitle}>Email Verification</Text>
                      <Text style={styles.verifySub}>{businessEmail}</Text>
                    </View>
                    <StatusBadge
                      label={manufacturerProfile?.emailVerified ? 'VERIFIED' : 'CHECK INBOX'}
                      tone={manufacturerProfile?.emailVerified ? 'green' : 'amber'}
                    />
                  </View>
                  {!manufacturerProfile?.emailVerified && (
                    <View style={styles.verifyActions}>
                      <Button
                        title="Refresh status"
                        variant="secondary"
                        compact
                        onPress={handleCheckEmailStatus}
                      />
                      <Button
                        title="Resend email"
                        variant="ghost"
                        compact
                        onPress={handleResendEmail}
                      />
                    </View>
                  )}

                  <View style={[styles.verifyRow, { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: Colors.line }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.verifyTitle}>Mobile Number Verification</Text>
                      <Text style={styles.verifySub}>{mobileNumber}</Text>
                    </View>
                    <StatusBadge
                      label={manufacturerProfile?.mobileVerified ? 'VERIFIED' : 'PENDING'}
                      tone={manufacturerProfile?.mobileVerified ? 'green' : 'amber'}
                    />
                  </View>
                  {!manufacturerProfile?.mobileVerified && (
                    <View style={{ gap: 8, marginTop: 6 }}>
                      {!otpRequested ? (
                        <View style={styles.verifyActions}>
                          <Button
                            title="Send SMS OTP"
                            variant="secondary"
                            compact
                            onPress={handleRequestMobileOtp}
                          />
                          {smsProviderFallback && (
                            <Button
                              title="Confirm mobile number"
                              compact
                              onPress={handleConfirmMobileDirect}
                            />
                          )}
                        </View>
                      ) : (
                        <View style={styles.verifyActions}>
                          <TextInput
                            value={otpInput}
                            onChangeText={setOtpInput}
                            placeholder="Enter 6-digit OTP"
                            placeholderTextColor={Colors.muted}
                            keyboardType="number-pad"
                            style={[styles.input, { flex: 1, height: 38 }]}
                          />
                          <Button title="Verify OTP" compact onPress={handleVerifyMobileOtp} />
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}

              {needsEmailConfirmNotice && (
                <View style={styles.pendingBanner}>
                  <Ionicons name="mail-unread-outline" size={20} color={Colors.turmericText} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.bannerTitle}>Confirm your business email</Text>
                    <Text style={styles.bannerBody}>
                      We sent a verification link to {businessEmail}. Click it, then tap Check verification status or Sign in.
                    </Text>
                    <View style={styles.verifyActions}>
                      <Button title="Check status" compact onPress={handleCheckEmailStatus} />
                      <Button
                        title="Resend email"
                        variant="secondary"
                        compact
                        onPress={handleResendEmail}
                      />
                    </View>
                  </View>
                </View>
              )}

              <View style={styles.field}>
                <Text style={styles.label}>{t('register.fullNameReq')}</Text>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g. K. Narayana"
                  placeholderTextColor={Colors.muted}
                  editable={!hasAccountSession}
                  style={[styles.input, hasAccountSession && styles.inputReadonly]}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t('register.emailReq')}</Text>
                <TextInput
                  value={businessEmail}
                  onChangeText={setBusinessEmail}
                  placeholder="owner@company.in"
                  placeholderTextColor={Colors.muted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  editable={!hasAccountSession}
                  style={[styles.input, hasAccountSession && styles.inputReadonly]}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t('register.mobileReq')}</Text>
                <TextInput
                  value={mobileNumber}
                  onChangeText={setMobileNumber}
                  placeholder="+91 98765 44321"
                  placeholderTextColor={Colors.muted}
                  keyboardType="phone-pad"
                  editable={!hasAccountSession}
                  style={[styles.input, hasAccountSession && styles.inputReadonly]}
                />
              </View>

              {!hasAccountSession && (
                <>
                  <View style={styles.field}>
                    <Text style={styles.label}>{t('auth.password')} *</Text>
                    <View style={styles.passwordBox}>
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        placeholder={t('auth.passwordPlaceholder')}
                        placeholderTextColor={Colors.muted}
                        secureTextEntry={!showPassword}
                        style={styles.passwordInput}
                      />
                      <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
                        <Text style={styles.showBtn}>{showPassword ? t('auth.hide') : t('auth.show')}</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.field}>
                    <Text style={styles.label}>{t('auth.confirmPassword')} *</Text>
                    <View style={styles.passwordBox}>
                      <TextInput
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder={t('auth.confirmPassword')}
                        placeholderTextColor={Colors.muted}
                        secureTextEntry={!showConfirmPassword}
                        style={styles.passwordInput}
                      />
                      <Pressable
                        onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                        hitSlop={8}
                      >
                        <Text style={styles.showBtn}>
                          {showConfirmPassword ? t('auth.hide') : t('auth.show')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setTermsAccepted(!termsAccepted)}
                    style={styles.checkboxRow}
                  >
                    <View style={[styles.checkbox, termsAccepted && styles.checkboxOn]}>
                      {termsAccepted && <Ionicons name="checkmark" size={14} color={Burgundy.cream} />}
                    </View>
                    <Text style={styles.checkboxLabel}>
                      I accept the PicklePro Manufacturer Onboarding Terms & Conditions and certify that all business & FSSAI records submitted are authentic.
                    </Text>
                  </Pressable>
                </>
              )}
            </>
          )}

          {/* STEP 2: BUSINESS INFO */}
          {step === 2 && (
            <>
              <Text style={styles.title}>{t('manufacturer.onboardingWizard.step2Heading')}</Text>
              <Text style={styles.subtitle}>
                {t('onboardingStatus.summaryTitle')}
              </Text>

              <View style={styles.field}>
                <Text style={styles.label}>{t('onboardingStatus.companyPlant')} *</Text>
                <TextInput
                  value={companyName}
                  onChangeText={setCompanyName}
                  placeholder="e.g. Sri Lakshmi Foods"
                  placeholderTextColor={Colors.muted}
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t('manufacturer.profile.businessType')} *</Text>
                <View style={styles.pillRow}>
                  {BUSINESS_TYPE_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => setBusinessType(opt)}
                      style={[styles.typeChip, businessType === opt && styles.typeChipOn]}
                    >
                      <Text
                        style={[styles.typeText, businessType === opt && styles.typeTextOn]}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('Business reg. no. (optional)')}
                  <TextInput
                    value={businessRegNumber}
                    onChangeText={setBusinessRegNumber}
                    placeholder="UDYAM-TS-02-..."
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('Year of establishment', true)}
                  <TextInput
                    value={yearOfEstablishment}
                    onChangeText={(v) => setYearOfEstablishment(v.replace(/[^0-9]/g, '').slice(0, 4))}
                    placeholder="2018"
                    placeholderTextColor={Colors.muted}
                    keyboardType="number-pad"
                    maxLength={4}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('PAN number', true)}
                  <TextInput
                    value={panNumber}
                    onChangeText={(v) => setPanNumber(v.toUpperCase().slice(0, 10))}
                    placeholder="AABCS1429B"
                    placeholderTextColor={Colors.muted}
                    autoCapitalize="characters"
                    maxLength={10}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('GSTIN (if registered)')}
                  <TextInput
                    value={gstin}
                    onChangeText={(v) => setGstin(v.toUpperCase().slice(0, 15))}
                    placeholder="36AABCS1429B1Z5"
                    placeholderTextColor={Colors.muted}
                    autoCapitalize="characters"
                    maxLength={15}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.field}>
                {renderLabel('Registered business address', true)}
                <TextInput
                  value={businessAddress}
                  onChangeText={setBusinessAddress}
                  placeholder="Building, street, industrial estate"
                  placeholderTextColor={Colors.muted}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('State', true)}
                  <TextInput
                    value={stateName}
                    onChangeText={setStateName}
                    placeholder="Telangana"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('District', true)}
                  <TextInput
                    value={district}
                    onChangeText={setDistrict}
                    placeholder="Medchal-Malkajgiri"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('City', true)}
                  <TextInput
                    value={city}
                    onChangeText={setCity}
                    placeholder="Hyderabad"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('PIN code', true)}
                  <TextInput
                    value={pinCode}
                    onChangeText={(v) => setPinCode(v.replace(/[^0-9]/g, '').slice(0, 6))}
                    placeholder="500055"
                    placeholderTextColor={Colors.muted}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.field}>
                <View style={styles.labelRow}>
                  {renderLabel('Manufacturing unit address', true)}
                  <Pressable
                    onPress={() => setManufacturingUnitAddress(businessAddress)}
                    hitSlop={8}
                  >
                    <Text style={styles.copyLink}>Same as business address</Text>
                  </Pressable>
                </View>
                <TextInput
                  value={manufacturingUnitAddress}
                  onChangeText={setManufacturingUnitAddress}
                  placeholder="Plot / shed address where pickles are cured & packed"
                  placeholderTextColor={Colors.muted}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('Contact person name', true)}
                  <TextInput
                    value={contactPersonName}
                    onChangeText={setContactPersonName}
                    placeholder="K. Narayana"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('Designation', true)}
                  <TextInput
                    value={designation}
                    onChangeText={setDesignation}
                    placeholder="Managing Partner"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.field}>
                {renderLabel('Alternate mobile number (optional)')}
                <TextInput
                  value={alternateMobile}
                  onChangeText={setAlternateMobile}
                  placeholder="+91 98480 12345"
                  placeholderTextColor={Colors.muted}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
              </View>

              {/* Optional Bank & Payout Section */}
              <Pressable
                onPress={() => setShowBankSection(!showBankSection)}
                style={styles.accordionHeader}
              >
                <FrostedBackdrop />
                <View style={{ flex: 1 }}>
                  <Text style={styles.accordionTitle}>Bank & payout details (Optional)</Text>
                  <Text style={styles.accordionSub}>
                    For verified wholesale & platform settlements
                  </Text>
                </View>
                <Ionicons
                  name={showBankSection ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={Burgundy.goldLight}
                />
              </Pressable>

              {showBankSection && (
                <View style={styles.bankBox}>
                  <Text style={styles.securityHint}>
                    Only payout routing fields are collected. Never enter ATM PINs, UPI PINs, or net-banking passwords.
                  </Text>
                  <View style={styles.field}>
                    {renderLabel('Account holder name')}
                    <TextInput
                      value={accountHolderName}
                      onChangeText={setAccountHolderName}
                      placeholder="Sri Lakshmi Foods"
                      placeholderTextColor={Colors.muted}
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.twoCol}>
                    <View style={[styles.field, styles.col]}>
                      {renderLabel('Bank name')}
                      <TextInput
                        value={bankName}
                        onChangeText={setBankName}
                        placeholder="State Bank of India"
                        placeholderTextColor={Colors.muted}
                        style={styles.input}
                      />
                    </View>
                    <View style={[styles.field, styles.col]}>
                      {renderLabel('Branch name')}
                      <TextInput
                        value={branchName}
                        onChangeText={setBranchName}
                        placeholder="Jeedimetla"
                        placeholderTextColor={Colors.muted}
                        style={styles.input}
                      />
                    </View>
                  </View>
                  <View style={styles.twoCol}>
                    <View style={[styles.field, styles.col]}>
                      {renderLabel('Account number')}
                      <TextInput
                        value={accountNumber}
                        onChangeText={(v) => setAccountNumber(v.replace(/[^0-9]/g, ''))}
                        placeholder="9 to 18 digits"
                        placeholderTextColor={Colors.muted}
                        keyboardType="number-pad"
                        style={styles.input}
                      />
                    </View>
                    <View style={[styles.field, styles.col]}>
                      {renderLabel('Confirm account number')}
                      <TextInput
                        value={confirmAccountNumber}
                        onChangeText={(v) => setConfirmAccountNumber(v.replace(/[^0-9]/g, ''))}
                        placeholder="Re-enter account no."
                        placeholderTextColor={Colors.muted}
                        keyboardType="number-pad"
                        style={styles.input}
                      />
                    </View>
                  </View>
                  <View style={styles.field}>
                    {renderLabel('IFSC code')}
                    <TextInput
                      value={ifscCode}
                      onChangeText={(v) => setIfscCode(v.toUpperCase().slice(0, 11))}
                      placeholder="SBIN0004123"
                      placeholderTextColor={Colors.muted}
                      autoCapitalize="characters"
                      maxLength={11}
                      style={styles.input}
                    />
                  </View>
                </View>
              )}
            </>
          )}

          {/* STEP 3: MANUFACTURING INFO */}
          {step === 3 && (
            <>
              <Text style={styles.title}>{t('manufacturer.onboardingWizard.step3Heading')}</Text>
              <Text style={styles.subtitle}>
                {t('manufacturer.profile.credentials')}
              </Text>

              <View style={styles.field}>
                <Text style={styles.label}>{t('manufacturer.profile.pickleSpecialties')} *</Text>
                <View style={styles.pillRow}>
                  {PICKLE_TYPE_OPTIONS.map((opt) => {
                    const active = pickleTypes.includes(opt);
                    return (
                      <Pressable
                        key={opt}
                        onPress={() => toggleMulti(pickleTypes, opt, setPickleTypes)}
                        style={[styles.typeChip, active && styles.typeChipOn]}
                      >
                        <Text style={[styles.typeText, active && styles.typeTextOn]}>{translateCategory(opt)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>{t('manufacturer.profile.productionCapacity')} *</Text>
                <View style={styles.pillRow}>
                  {PRODUCTION_CAPACITY_OPTIONS.map((opt) => (
                    <Pressable
                      key={opt}
                      onPress={() => setProductionCapacity(opt)}
                      style={[
                        styles.typeChip,
                        productionCapacity === opt && styles.typeChipOn,
                      ]}
                    >
                      <Text
                        style={[
                          styles.typeText,
                          productionCapacity === opt && styles.typeTextOn,
                        ]}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={productionCapacity}
                  onChangeText={setProductionCapacity}
                  placeholder="Or specify exact daily/monthly capacity (e.g. 850 kg/shift)"
                  placeholderTextColor={Colors.muted}
                  style={[styles.input, { marginTop: 8 }]}
                />
              </View>

              <View style={styles.twoCol}>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('14-digit FSSAI license no.', true)}
                  <TextInput
                    value={fssaiNumber}
                    onChangeText={(v) => setFssaiNumber(v.replace(/[^0-9]/g, '').slice(0, 14))}
                    placeholder="13624012000481"
                    placeholderTextColor={Colors.muted}
                    keyboardType="number-pad"
                    maxLength={14}
                    style={styles.input}
                  />
                </View>
                <View style={[styles.field, styles.col]}>
                  {renderLabel('FSSAI expiry (YYYY-MM-DD)', true)}
                  <TextInput
                    value={fssaiExpiryDate}
                    onChangeText={setFssaiExpiryDate}
                    placeholder="2028-03-31"
                    placeholderTextColor={Colors.muted}
                    style={styles.input}
                  />
                </View>
              </View>

              <View style={styles.field}>
                {renderLabel('Packaging types', true)}
                <View style={styles.pillRow}>
                  {PACKAGING_TYPE_OPTIONS.map((opt) => {
                    const active = packagingTypes.includes(opt);
                    return (
                      <Pressable
                        key={opt}
                        onPress={() => toggleMulti(packagingTypes, opt, setPackagingTypes)}
                        style={[styles.typeChip, active && styles.typeChipOn]}
                      >
                        <Text style={[styles.typeText, active && styles.typeTextOn]}>{opt}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.field}>
                {renderLabel('Shelf-life standards (optional)')}
                <TextInput
                  value={shelfLifeStandards}
                  onChangeText={setShelfLifeStandards}
                  placeholder="e.g. 12 months sealed ambient, 6 months refrigerated once opened"
                  placeholderTextColor={Colors.muted}
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                {renderLabel('Raw material sources (optional)')}
                <TextInput
                  value={rawMaterialSources}
                  onChangeText={setRawMaterialSources}
                  placeholder="e.g. FPO raw mangoes (Chittoor), cold-pressed groundnut oil (Anantapur)"
                  placeholderTextColor={Colors.muted}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              </View>

              <View style={styles.field}>
                {renderLabel('Food hygiene certifications (if any)')}
                <TextInput
                  value={hygieneCertifications}
                  onChangeText={setHygieneCertifications}
                  placeholder="e.g. ISO 22000:2018, HACCP, GMP"
                  placeholderTextColor={Colors.muted}
                  style={styles.input}
                />
              </View>
            </>
          )}

          {/* STEP 4: DOCUMENTS & SUBMISSION */}
          {step === 4 && (
            <>
              <Text style={styles.title}>{t('manufacturer.onboardingWizard.step4Heading')}</Text>
              <Text style={styles.subtitle}>
                {t('onboardingStatus.statuses.Draft.description')}
              </Text>

              {DOC_SLOTS.map((slot) => {
                const uploadedForType = localDocs.filter((d) => d.docType === slot.docType);
                const latestDoc = uploadedForType[0];
                const isUploading = uploadingDocType === slot.docType;

                return (
                  <View key={slot.docType} style={styles.docCard}>
                    <FrostedBackdrop />
                    <View style={styles.docTop}>
                      <View style={styles.docIcon}>
                        <Ionicons
                          name={
                            slot.docType === 'factory_photo' || slot.docType === 'product_image'
                              ? 'images-outline'
                              : 'document-text-outline'
                          }
                          size={20}
                          color={Burgundy.goldLight}
                        />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.docTitle}>
                          {slot.title}
                          {slot.required ? ' *' : ''}
                        </Text>
                        <Text style={styles.docSub}>{slot.subtitle}</Text>
                      </View>
                      <StatusBadge
                        label={
                          latestDoc
                            ? translateStatus(latestDoc.verificationStatus)
                            : slot.required
                            ? 'REQUIRED'
                            : 'OPTIONAL'
                        }
                        tone={
                          latestDoc
                            ? latestDoc.verificationStatus === 'Verified'
                              ? 'green'
                              : latestDoc.verificationStatus === 'Needs Resubmission'
                              ? 'red'
                              : 'blue'
                            : slot.required
                            ? 'amber'
                            : 'grey'
                        }
                      />
                    </View>

                    {isUploading && (
                      <View style={styles.progressUploadWrap}>
                        <View style={styles.progressUploadRow}>
                          <ActivityIndicator size="small" color={Burgundy.gold} />
                          <Text style={styles.progressUploadText}>
                            {t('manufacturer.onboardingWizard.uploadingPct', { pct: uploadProgressPct })}
                          </Text>
                        </View>
                        <View style={styles.uploadTrack}>
                          <View
                            style={[styles.uploadFill, { width: `${uploadProgressPct}%` }]}
                          />
                        </View>
                      </View>
                    )}

                    {uploadedForType.map((doc) => (
                      <View key={doc.id} style={styles.uploadedFileRow}>
                        <Ionicons name="checkmark-circle" size={16} color={Burgundy.mintText} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.uploadedFileName} numberOfLines={1}>
                            {doc.fileName}
                          </Text>
                          <Text style={styles.uploadedFileMeta}>
                            {formatBytes(doc.fileSizeBytes)}
                            {doc.adminNote ? ` · ${doc.adminNote}` : ''}
                          </Text>
                        </View>
                      </View>
                    ))}

                    <View style={styles.docBtnRow}>
                      <Button
                        title={
                          latestDoc && !slot.multiple
                            ? t('manufacturer.onboardingWizard.replaceFile')
                            : slot.multiple && latestDoc
                            ? t('manufacturer.onboardingWizard.addAnotherPhoto')
                            : t('manufacturer.onboardingWizard.uploadFile')
                        }
                        variant={latestDoc ? 'secondary' : 'primary'}
                        compact
                        loading={isUploading}
                        onPress={() => handlePickAndUploadDoc(slot.docType, slot.accept)}
                      />
                    </View>
                  </View>
                );
              })}

              <View style={styles.pendingBanner}>
                <Ionicons name="shield-checkmark-outline" size={20} color={Colors.turmericText} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.bannerTitle}>{t('onboardingStatus.title')}</Text>
                  <Text style={styles.bannerBody}>
                    {t('onboardingStatus.statuses.Pending.description')}
                  </Text>
                </View>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Footer */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <FrostedBackdrop variant="capsule" intensity={34} />
        <View style={styles.footerInner}>
          {step > 1 && !(step === 2 && hasAccountSession && !manufacturerProfile?.companyName) ? (
            <Button
              title={t('manufacturer.onboardingWizard.backBtn')}
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setFormError(null);
                setStep(step - 1);
              }}
            />
          ) : null}

          {hasAccountSession && step >= 2 && (
            <Button
              title={t('manufacturer.onboardingWizard.saveDraftBtn')}
              variant="secondary"
              disabled={busy}
              onPress={handleSaveDraft}
            />
          )}

          <View style={{ flex: 1 }}>
            <Button
              title={
                step === 1
                  ? hasAccountSession
                    ? t('manufacturer.onboardingWizard.continueToBusiness')
                    : t('manufacturer.onboardingWizard.createAndContinue')
                  : step === 4
                  ? t('manufacturer.onboardingWizard.submitApplication')
                  : t('manufacturer.onboardingWizard.saveAndContinue')
              }
              fullWidth
              loading={busy}
              onPress={async () => {
                if (step === 1) {
                  await handleStep1CreateAccount();
                } else if (step === 2) {
                  const ok = await persistBusinessAndOptionalBank(3, true);
                  if (ok) setStep(3);
                } else if (step === 3) {
                  const ok = await persistManufacturing(4, true);
                  if (ok) setStep(4);
                } else {
                  await handleSubmitFinal();
                }
              }}
            />
          </View>
        </View>
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 18 },
  innerColumn: { width: '100%', maxWidth: 460, alignSelf: 'center' },
  progressWrap: { paddingTop: 14, paddingBottom: 8 },
  progressLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: Burgundy.goldLight,
    marginBottom: 8,
  },
  progressTrack: { flexDirection: 'row', gap: 6 },
  progressSeg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: Burgundy.creamSubtle,
  },
  progressOn: { backgroundColor: Burgundy.gold },
  stepPillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 4,
  },
  stepMini: {
    fontFamily: Fonts.sans,
    fontSize: 9,
    color: Burgundy.creamMuted,
  },
  stepMiniActive: { fontFamily: Fonts.sansBold, color: Burgundy.goldLight },
  stepMiniDone: { fontFamily: Fonts.sansSemiBold, color: Burgundy.mintText },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 32,
    color: Burgundy.cream,
    marginTop: 12,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: Burgundy.creamSoft,
    marginBottom: 16,
  },
  field: { marginBottom: 13 },
  twoCol: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  col: { flex: 1, minWidth: 150 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
    marginBottom: 6,
  },
  copyLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.goldLight,
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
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
  inputReadonly: { backgroundColor: Burgundy.glassDark, color: Burgundy.creamMuted },
  textArea: {
    minHeight: 74,
    paddingTop: 10,
    paddingBottom: 10,
    textAlignVertical: 'top',
  },
  passwordBox: {
    height: 46,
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
  showBtn: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.goldLight,
    paddingLeft: 10,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginTop: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Burgundy.goldLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.goldLight },
  checkboxLabel: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: Burgundy.creamSoft,
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
  },
  typeChipOn: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.glassBorderStrong },
  typeText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamSoft },
  typeTextOn: { color: Burgundy.cream, fontFamily: Fonts.sansBold },
  accordionHeader: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginTop: 4,
    marginBottom: 10,
    ...WebGlassStyle.card(18),
  },
  accordionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  accordionSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 1 },
  bankBox: {
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginBottom: 14,
  },
  securityHint: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 16,
    color: Burgundy.goldLight,
    marginBottom: 12,
  },
  verifyCard: {
    position: 'relative',
    overflow: 'hidden',
    padding: 14,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginBottom: 16,
    ...WebGlassStyle.card(18),
  },
  verifyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  verifyTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  verifySub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  verifyActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  docCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 10,
    ...WebGlassStyle.card(20),
  },
  docTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  docIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  docSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  progressUploadWrap: { gap: 4 },
  progressUploadRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  progressUploadText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight },
  uploadTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Burgundy.creamSubtle,
    overflow: 'hidden',
  },
  uploadFill: { height: '100%', backgroundColor: Burgundy.gold },
  uploadedFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  uploadedFileName: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  uploadedFileMeta: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  docBtnRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  pendingBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.amberBg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginVertical: 10,
  },
  bannerTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  bannerBody: { fontFamily: Fonts.sans, fontSize: 11, lineHeight: 16, color: Burgundy.creamSoft },
  rejectionBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 13,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.40)',
    marginVertical: 8,
  },
  rejectionTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.redText },
  rejectionBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Burgundy.cream },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.40)',
    marginBottom: 12,
  },
  errorBannerText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  footer: {
    position: 'absolute',
    overflow: 'hidden',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: Burgundy.glassCapsule,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorderBright,
    paddingHorizontal: 18,
    paddingTop: 12,
    ...WebGlassStyle.capsule(28),
  },
  footerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
});
