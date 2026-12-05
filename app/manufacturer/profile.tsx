import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerProfileScreen() {
  const router = useRouter();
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
    <View style={styles.root}>
      <TopBar title="Manufacturer Profile" showBack avatarText={avatarText} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarText}</Text>
          </View>
          <Text style={styles.name}>{companyName}</Text>
          <Text style={styles.sub}>
            {contactOwner} ({designation}) · {cityState}
          </Text>
          <View style={{ marginTop: 8 }}>
            <StatusBadge label={statusLabel} tone={statusTone} />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Plant & regulatory credentials</Text>
          {[
            ['Business Type', manufacturerProfile?.businessType || 'Sole Proprietorship'],
            ['PAN Number', manufacturerProfile?.panNumber || 'AABCS1429B'],
            ['GSTIN', manufacturerProfile?.gstin || '36AABCS1429B1Z5'],
            ['FSSAI License', manufacturerProfile?.fssaiNumber || '13624012000481'],
            [
              'Facility address',
              manufacturerProfile?.manufacturingUnitAddress ||
                'Plot 42, Jeedimetla Industrial Area, Hyderabad 500055',
            ],
            [
              'Production capacity',
              manufacturerProfile?.productionCapacity || '850 kg / shift',
            ],
            [
              'Pickle specialties',
              manufacturerProfile?.pickleTypes?.length
                ? manufacturerProfile.pickleTypes.join(', ')
                : 'Mango, Lemon, Gongura, Chilli Pickles',
            ],
            [
              'Active SKUs',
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
          <Text style={styles.cardTitle}>Quality & hygiene standards</Text>
          {(manufacturerProfile?.hygieneCertifications
            ? manufacturerProfile.hygieneCertifications.split(',').map((s) => s.trim()).filter(Boolean)
            : [
                'FSSAI Hygiene & GMP Audit (2026)',
                'ISO 22000:2018 Food Safety Management',
                'Batch Lot Traceability Protocol',
              ]
          ).map((cert) => (
            <View key={cert} style={styles.certRow}>
              <Ionicons name="checkmark-circle" size={18} color={Colors.primaryGreen} />
              <Text style={styles.certText}>{cert}</Text>
            </View>
          ))}
        </View>

        <Button
          title="Verification status & documents"
          variant="secondary"
          fullWidth
          onPress={() => router.push('/manufacturer/onboarding-status')}
          style={{ marginTop: 14 }}
        />

        {manufacturerProfile?.status === 'Approved' && (
          <Button
            title="Manage pickle products"
            variant="secondary"
            fullWidth
            onPress={() => router.push('/manufacturer/products')}
            style={{ marginTop: 10 }}
          />
        )}

        <Button
          title="Sign out"
          variant="secondary"
          fullWidth
          onPress={() => {
            signOut();
            router.replace('/onboarding/role-select');
          }}
          style={{ marginTop: 10 }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  header: { alignItems: 'center', paddingVertical: 18 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Colors.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.white },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 3 },
  card: {
    marginTop: 12,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink, marginBottom: 2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  rowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  lbl: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  val: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.ink, textAlign: 'right', flex: 1, marginLeft: 12 },
  certRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  certText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
});
