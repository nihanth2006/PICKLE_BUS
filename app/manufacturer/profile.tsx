import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';

export default function ManufacturerProfileScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const signOut = useAppStore((s) => s.signOut);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);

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
        <View style={styles.header}>
          <NewUserProfileAvatar
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            size={76}
            showGlow
            borderWidth={3}
            style={{ marginBottom: 10 }}
            testID="manufacturer-profile-avatar"
          />
          <Text style={styles.name}>{companyName}</Text>
          <Text style={styles.sub}>
            {contactOwner} ({designation}) · {cityState}
          </Text>
          <View style={{ marginTop: 8 }}>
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
              <Ionicons name="checkmark-circle" size={18} color={Burgundy.mintText} />
              <Text style={styles.certText}>{cert}</Text>
            </View>
          ))}
        </View>

        <Button
          title={t('manufacturer.profile.signOut')}
          variant="secondary"
          fullWidth
          onPress={() => {
            signOut();
            router.replace('/auth/login');
          }}
          style={{ marginTop: 14 }}
        />
      </ScrollView>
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
  header: { alignItems: 'center', paddingVertical: 18 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1.5,
    borderColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, marginTop: 3 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 12,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream, textAlign: 'right', flex: 1, marginLeft: 12 },
  certRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  certText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
});
