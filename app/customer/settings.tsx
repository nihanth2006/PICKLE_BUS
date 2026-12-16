import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
import { NewPhotoAdjusterModal } from '@/components/common/newPhotoAdjusterModal';
import {
  formatProfileRoleLabel,
  resolveUserAvatar,
} from '@/services/newProfileAvatarRules';
import { pickLocalFile } from '@/lib/supabaseStorage';
import { useAppStore } from '@/store/useAppStore';
import { LANGUAGES } from '@/constants/i18n';
import { useTranslation } from '@/lib/i18n';
import { NewSignOutConfirmation } from '@/components/common/newSignOutConfirmation';
import { performConfirmedSignOut } from '@/services/newAuthSessionHelper';

export default function CustomerSettingsScreen() {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);
  const updateCustomerAvatarUrl = useAppStore((s) => s.updateCustomerAvatarUrl);
  const showToast = useAppStore((s) => s.showToast);
  const resetDemoData = useAppStore((s) => s.resetDemoData);
  const clearLocalAuthSession = useAppStore((s) => s.clearLocalAuthSession);
  const { t } = useTranslation();

  const [orderAlerts, setOrderAlerts] = useState(true);
  const [promoAlerts, setPromoAlerts] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [adjusterUri, setAdjusterUri] = useState<string | null>(null);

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

  const currentLang = LANGUAGES.find((l) => l.code === language)?.name ?? 'English';
  const resolvedAvatar = resolveUserAvatar({
    avatarUrl: customerUser?.avatarUrl,
    gender: customerUser?.gender,
  });

  const handleChangePhoto = async () => {
    const picked = await pickLocalFile('image/*');
    if (!picked) return;
    setAdjusterUri(picked.previewUri);
  };

  const handleSaveAdjustedPhoto = async (croppedDataUrl: string) => {
    setUploadingPhoto(true);
    try {
      await updateCustomerAvatarUrl(croppedDataUrl);
      setAdjusterUri(null);
      showToast('Personal profile photo updated & adjusted');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true);
    try {
      await updateCustomerAvatarUrl(null);
      showToast('Restored default profile avatar');
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <TopBar title={t('customer.settings.title', 'Settings')} showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card} testID="settings-profile-avatar-card">
          <FrostedBackdrop />
          <View style={styles.profileRow}>
            <NewUserProfileAvatar
              avatarUrl={customerUser?.avatarUrl}
              gender={customerUser?.gender}
              size={60}
              showGlow
              borderWidth={2.5}
              testID="settings-user-avatar"
            />
            <View style={styles.profileCopy}>
              <Text style={styles.profileName} numberOfLines={1}>
                {customerUser?.fullName?.trim() || 'Customer'}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {customerUser?.email
                  ? `${customerUser.email} • ${formatProfileRoleLabel(customerUser.role ?? role)}`
                  : formatProfileRoleLabel(role)}
              </Text>
              <View style={styles.avatarActions}>
                <Pressable
                  disabled={uploadingPhoto}
                  onPress={handleChangePhoto}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                  testID="settings-change-photo-btn"
                  style={({ pressed }) => [
                    styles.photoBtn,
                    pressed && styles.btnPressed,
                  ]}
                >
                  {uploadingPhoto ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.photoBtnText}>
                      {resolvedAvatar.isCustomPhoto ? 'Change photo' : 'Upload photo'}
                    </Text>
                  )}
                </Pressable>
                {resolvedAvatar.isCustomPhoto && (
                  <Pressable
                    disabled={uploadingPhoto}
                    onPress={handleRemovePhoto}
                    accessibilityRole="button"
                    accessibilityLabel="Use default 3D avatar"
                    testID="settings-remove-photo-btn"
                    style={({ pressed }) => [
                      styles.photoSecondaryBtn,
                      pressed && styles.btnPressed,
                    ]}
                  >
                    <Text style={styles.photoSecondaryBtnText}>Use 3D avatar</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Pressable
            onPress={() => router.push({ pathname: '/onboarding/language', params: { returnTo: 'settings' } })}
            style={styles.row}
          >
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.appLanguage', 'App language')}</Text>
              <Text style={styles.rowSub}>{currentLang}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
          </Pressable>

          <View style={styles.row}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.orderAlerts', 'Order & dispatch updates')}</Text>
              <Text style={styles.rowSub}>{t('customer.settings.orderAlertsSub', 'Recorded fulfilment milestones')}</Text>
            </View>
            <Switch
              value={orderAlerts}
              onValueChange={setOrderAlerts}
              trackColor={{ true: Burgundy.chilliRed, false: 'rgba(255, 224, 190, 0.22)' }}
              thumbColor={Burgundy.cream}
            />
          </View>

          <View style={[styles.row, styles.lastRow]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.promoAlerts', 'Seasonal harvest announcements')}</Text>
              <Text style={styles.rowSub}>{t('customer.settings.promoAlertsSub', 'New Avakaya & Gongura batches')}</Text>
            </View>
            <Switch
              value={promoAlerts}
              onValueChange={setPromoAlerts}
              trackColor={{ true: Burgundy.chilliRed, false: 'rgba(255, 224, 190, 0.22)' }}
              thumbColor={Burgundy.cream}
            />
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Pressable onPress={() => setConfirmReset(true)} style={[styles.row, styles.lastRow]}>
            <View style={styles.rowCopy}>
              <Text style={styles.rowTitle}>{t('customer.settings.resetDemo', 'Reset prototype demo data')}</Text>
              <Text style={styles.rowSub}>{t('customer.settings.resetDemoSub', 'Restore initial orders, cart & listings')}</Text>
            </View>
            <Ionicons name="refresh-outline" size={18} color={Burgundy.goldLight} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => setSignOutConfirmOpen(true)}
          style={styles.signOutBtn}
        >
          <Text style={styles.signOutText}>{t('customer.settings.signOut', 'Sign Out')}</Text>
        </Pressable>
      </ScrollView>

      <ConfirmDialog
        visible={confirmReset}
        title={t('customer.settings.resetConfirmTitle', 'Reset demo data?')}
        message={t('customer.settings.resetConfirmMessage', 'This restores all orders, cart items, inventory lots, and batches to the initial demo state.')}
        confirmLabel="Reset"
        onConfirm={() => {
          resetDemoData();
          setConfirmReset(false);
        }}
        onCancel={() => setConfirmReset(false)}
      />

      <NewSignOutConfirmation
        visible={signOutConfirmOpen}
        signingOut={signingOut}
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={handleConfirmSignOut}
      />
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 14 },
  card: {
    position: 'relative',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    ...WebGlassStyle.card(Radii.xl),
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
  },
  profileCopy: {
    flex: 1,
    gap: 3,
  },
  profileName: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
  },
  avatarActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  photoBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#FFFFFF',
  },
  photoSecondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoSecondaryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#065F46',
  },
  btnPressed: { opacity: 0.85 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
  },
  lastRow: { borderBottomWidth: 0 },
  rowCopy: { flex: 1, gap: 2, paddingRight: 10 },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  rowSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  signOutBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.35)',
    backgroundColor: 'rgba(254, 242, 242, 0.94)',
    ...WebGlassStyle.capsule(Radii.pill),
  },
  signOutText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.redText },
});

