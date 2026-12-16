import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  BrandPalette,
  Fonts,
  Radii,
  WebGlassStyle,
} from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { NewSignOutConfirmation } from '@/components/common/newSignOutConfirmation';
import { performConfirmedSignOut } from '@/services/newAuthSessionHelper';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';

export default function ManufacturerProfileScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const clearLocalAuthSession = useAppStore((s) => s.clearLocalAuthSession);
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);

  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleConfirmSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await performConfirmedSignOut({
        router,
        clearLocalSession: clearLocalAuthSession,
        showToast,
        toastMessage: 'Signed out of your PicklePro account',
      });
    } finally {
      setSigningOut(false);
      setSignOutConfirmOpen(false);
    }
  };

  const companyName = manufacturerProfile?.companyName || 'Sri Lakshmi Foods';
  const contactOwner =
    manufacturerProfile?.contactPersonName ||
    manufacturerProfile?.fullName ||
    customerUser?.fullName ||
    'K. Narayana';
  const designation = manufacturerProfile?.designation || 'Managing Owner';
  const cityState =
    [manufacturerProfile?.city, manufacturerProfile?.state].filter(Boolean).join(', ') ||
    'Hyderabad';
  const avatarText =
    companyName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';
  const statusLabel = manufacturerProfile?.status?.toUpperCase() || 'FSSAI LICENSED PLANT';
  const statusTone =
    manufacturerProfile?.status === 'Rejected' || manufacturerProfile?.status === 'Suspended'
      ? 'red'
      : manufacturerProfile?.status === 'Pending' ||
        manufacturerProfile?.status === 'Under Review'
      ? 'amber'
      : 'green';

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.profile.title')} showBack avatarText={avatarText} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.header, WebGlassStyle.elevated(24)]}>
          <NewUserProfileAvatar
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            size={84}
            showGlow
            borderWidth={3}
            style={{ marginBottom: 10 }}
            testID="manufacturer-profile-avatar"
          />
          <Text style={styles.name}>{companyName}</Text>
          <Text style={styles.sub}>
            {contactOwner} ({designation}) · {cityState}
          </Text>
          <View style={{ marginTop: 10 }}>
            <StatusBadge label={statusLabel} tone={statusTone} />
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>{t('manufacturer.profile.credentials')}</Text>
          {[
            [t('manufacturer.profile.businessType'), manufacturerProfile?.businessType || 'Sole Proprietorship'],
            [t('manufacturer.profile.panNumber'), manufacturerProfile?.panNumber || 'AABCS1429B'],
            [t('manufacturer.profile.gstin'), manufacturerProfile?.gstin || '36AABCS1429B1Z5'],
            [t('manufacturer.profile.fssaiLicense'), manufacturerProfile?.fssaiNumber || '13624012000481'],
            [
              t('manufacturer.profile.facilityAddress'),
              manufacturerProfile?.manufacturingUnitAddress ||
                'Plot 42, Jeedimetla Industrial Area, Hyderabad 500055',
            ],
            [
              t('manufacturer.profile.productionCapacity'),
              manufacturerProfile?.productionCapacity || '850 kg / shift',
            ],
            [
              t('manufacturer.profile.pickleSpecialties'),
              manufacturerProfile?.pickleTypes?.length
                ? manufacturerProfile.pickleTypes.join(', ')
                : 'Mango, Lemon, Gongura, Chilli Pickles',
            ],
            [
              t('manufacturer.profile.activeSkus'),
              manufacturerProducts.length > 0
                ? `${manufacturerProducts.length} registered pickle SKU(s)`
                : '12 traditional regional pickles',
            ],
          ].map(([k, v], idx, arr) => (
            <View key={k} style={[styles.row, idx === arr.length - 1 && styles.rowLast]}>
              <Text style={styles.lbl}>{k}</Text>
              <Text style={styles.val}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>{t('manufacturer.profile.qualityStandards')}</Text>
          {(manufacturerProfile?.hygieneCertifications
            ? manufacturerProfile.hygieneCertifications.split(',').map((s) => s.trim()).filter(Boolean)
            : [
                'FSSAI Hygiene & GMP Audit (2026)',
                'ISO 22000:2018 Food Safety Management',
                'Batch Lot Traceability Protocol',
              ]
          ).map((cert) => (
            <View key={cert} style={styles.certRow}>
              <Ionicons name="checkmark-circle" size={18} color={BrandPalette.emerald} />
              <Text style={styles.certText}>{cert}</Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => setSignOutConfirmOpen(true)}
          style={({ pressed }) => [styles.signOutBtn, pressed && styles.signOutPressed]}
          accessibilityRole="button"
          accessibilityLabel="Sign Out"
          testID="manufacturer-profile-sign-out-btn"
        >
          <Ionicons name="log-out-outline" size={17} color="#DC2626" />
          <Text style={styles.signOutText}>
            {t('manufacturer.profile.signOut', 'Sign Out')}
          </Text>
        </Pressable>
      </ScrollView>

      <NewSignOutConfirmation
        visible={signOutConfirmOpen}
        signingOut={signingOut}
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={handleConfirmSignOut}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  header: {
    alignItems: 'center',
    paddingVertical: 22,
    paddingHorizontal: 16,
    marginTop: 14,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    overflow: 'hidden',
    position: 'relative',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: BrandPalette.emerald,
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 24, color: '#FFFFFF' },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: BrandPalette.darkText, textAlign: 'center' },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, marginTop: 3, textAlign: 'center' },
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 12,
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 22,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.elevated(22),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.darkText, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: BrandPalette.darkText, textAlign: 'right', flex: 1, marginLeft: 12 },
  certRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  certText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.darkText },
  signOutBtn: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.35)',
    backgroundColor: '#FEF2F2',
    ...WebGlassStyle.capsule(Radii.pill),
  },
  signOutPressed: {
    opacity: 0.85,
  },
  signOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#DC2626',
  },
});
