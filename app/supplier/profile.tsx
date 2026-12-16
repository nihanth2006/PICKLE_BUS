import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Burgundy,
  Fonts,
  Radii,
  WebGlassStyle,
} from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { NewSignOutConfirmation } from '@/components/common/newSignOutConfirmation';
import { performConfirmedSignOut } from '@/services/newAuthSessionHelper';
import { useAppStore } from '@/store/useAppStore';

export default function SupplierProfileScreen() {
  const router = useRouter();
  const clearLocalAuthSession = useAppStore((s) => s.clearLocalAuthSession);
  const showToast = useAppStore((s) => s.showToast);
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const customerUser = useAppStore((s) => s.customerUser);
  const setSupplierProfile = useAppStore((s) => s.setSupplierProfile);

  const initialOrgName =
    supplierProfile?.orgName || customerUser?.fullName || 'GreenHarvest FPO';
  const initialContact = [
    supplierProfile?.contactPerson || customerUser?.fullName || 'FPO Coordinator',
    supplierProfile?.mobile || '+91 98480 22190',
  ]
    .filter(Boolean)
    .join(' · ');

  const [orgName, setOrgName] = useState(initialOrgName);
  const [contact, setContact] = useState(initialContact);
  const [editModal, setEditModal] = useState(false);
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

  const avatarInitials =
    orgName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'FP';

  const verificationStatus = supplierProfile?.verificationStatus ?? 'Pending';
  const isVerified = verificationStatus === 'Verified';
  const locationText =
    [supplierProfile?.city || supplierProfile?.district, supplierProfile?.state]
      .filter(Boolean)
      .join(', ') || 'Chittoor, Andhra Pradesh';

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title="Supplier Profile" showBack avatarText={avatarInitials} />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.header, WebGlassStyle.elevated(24)]}>
          <NewUserProfileAvatar
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            size={84}
            showGlow
            borderWidth={3}
            style={{ marginBottom: 10 }}
            testID="supplier-profile-avatar"
          />
          <Text style={styles.name}>{orgName}</Text>
          <Text style={styles.sub}>{contact}</Text>
          <View style={{ marginTop: 10 }}>
            <StatusBadge
              label={
                isVerified
                  ? 'VERIFIED FPO SUPPLIER'
                  : `VERIFICATION: ${verificationStatus.toUpperCase()}`
              }
              tone={
                isVerified
                  ? 'green'
                  : verificationStatus === 'Rejected'
                  ? 'red'
                  : 'amber'
              }
            />
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Business credentials</Text>
            <Pressable onPress={() => setEditModal(true)}>
              <Text style={styles.editLink}>Edit</Text>
            </Pressable>
          </View>
          {[
            ['Organization Type', supplierProfile?.supplierType || 'Farmer Producer Organization'],
            ['Registration / FSSAI', supplierProfile?.fssaiOrRegNo || 'Pending'],
            ['Cluster location', locationText],
            ['Serviceable hubs', supplierProfile?.serviceableLocations?.join(', ') || locationText],
            ['Lead time', `${supplierProfile?.estimatedLeadDays ?? 3} working days`],
          ].map(([k, v], idx, arr) => (
            <View key={k} style={[styles.row, idx === arr.length - 1 && styles.rowLast]}>
              <Text style={styles.lbl}>{k}</Text>
              <Text style={styles.val}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.cardTitle}>Compliance documents</Text>
          {[
            'FPO Incorporation Certificate',
            'APMC / Mandi Trade License',
            'Bank Settlement & Cancelled Cheque',
          ].map((doc) => (
            <View key={doc} style={styles.docRow}>
              <Ionicons
                name={isVerified ? 'checkmark-circle' : 'time-outline'}
                size={18}
                color={isVerified ? BrandPalette.emerald : '#D97706'}
              />
              <Text style={styles.docText}>{doc}</Text>
              <StatusBadge
                label={isVerified ? 'VERIFIED' : verificationStatus.toUpperCase()}
                tone={isVerified ? 'green' : 'amber'}
              />
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => setSignOutConfirmOpen(true)}
          style={({ pressed }) => [styles.signOutBtn, pressed && styles.signOutPressed]}
          accessibilityRole="button"
          accessibilityLabel="Sign Out"
          testID="supplier-profile-sign-out-btn"
        >
          <Ionicons name="log-out-outline" size={17} color="#DC2626" />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
        </ScrollView>

        <Modal visible={editModal} transparent animationType="slide" onRequestClose={() => setEditModal(false)}>
          <Pressable style={styles.backdrop} onPress={() => setEditModal(false)}>
            <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
              <FrostedBackdrop variant="elevated" intensity={38} />
              <Text style={styles.modalTitle}>Edit FPO profile</Text>
              <TextInput
                value={orgName}
                onChangeText={setOrgName}
                placeholder="Organization name"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <TextInput
                value={contact}
                onChangeText={setContact}
                placeholder="Contact details"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
              <Button
                title="Save changes"
                fullWidth
                onPress={() => {
                  if (supplierProfile) {
                    setSupplierProfile({
                      ...supplierProfile,
                      orgName: orgName.trim() || supplierProfile.orgName,
                    });
                  }
                  setEditModal(false);
                  showToast('FPO profile details updated');
                }}
              />
            </Pressable>
          </Pressable>
        </Modal>

        <NewSignOutConfirmation
          visible={signOutConfirmOpen}
          signingOut={signingOut}
          onCancel={() => setSignOutConfirmOpen(false)}
          onConfirm={handleConfirmSignOut}
        />
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
    borderWidth: 2,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 24, color: '#FFFFFF' },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: BrandPalette.darkText, textAlign: 'center' },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, marginTop: 3, textAlign: 'center' },
  card: {
    marginTop: 12,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 22,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.elevated(22),
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.darkText },
  editLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blue,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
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
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  docText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.darkText, flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(17, 24, 39, 0.56)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E5E7EB',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    ...WebGlassStyle.elevated(24),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: BrandPalette.darkText },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: BrandPalette.borderMedium,
    borderRadius: Radii.md,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.darkText,
    ...WebGlassStyle.input(14),
  },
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
