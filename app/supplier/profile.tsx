import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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

export default function SupplierProfileScreen() {
  const router = useRouter();
  const signOut = useAppStore((s) => s.signOut);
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
        <View style={styles.header}>
          <NewUserProfileAvatar
            avatarUrl={customerUser?.avatarUrl}
            gender={customerUser?.gender}
            size={76}
            showGlow
            borderWidth={3}
            style={{ marginBottom: 10 }}
            testID="supplier-profile-avatar"
          />
          <Text style={styles.name}>{orgName}</Text>
          <Text style={styles.sub}>{contact}</Text>
          <View style={{ marginTop: 8 }}>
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
                color={isVerified ? Burgundy.mintText : Burgundy.goldLight}
              />
              <Text style={styles.docText}>{doc}</Text>
              <StatusBadge
                label={isVerified ? 'VERIFIED' : verificationStatus.toUpperCase()}
                tone={isVerified ? 'green' : 'amber'}
              />
            </View>
          ))}
        </View>

        <Button
          title="Sign out"
          variant="secondary"
          fullWidth
          onPress={() => {
            signOut();
            router.replace('/auth/login');
          }}
          style={{ marginTop: 14 }}
        />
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
  header: { alignItems: 'center', paddingVertical: 18 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 2,
    borderColor: Burgundy.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 3 },
  card: {
    marginTop: 12,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    ...WebGlassStyle.card(20),
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  editLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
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
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  docText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft, flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.56)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderColor: '#2563EB',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
});
