import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';
import { NewPhotoAdjusterModal } from '@/components/common/newPhotoAdjusterModal';
import {
  formatProfileRoleLabel,
  resolveUserAvatar,
} from '@/services/newProfileAvatarRules';
import { pickLocalFile, uploadCustomerAvatarPhoto } from '@/lib/supabaseStorage';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const role = useAppStore((s) => s.role);
  const wishlistCount = useAppStore((s) => s.wishlistIds.length);
  const stockAlertCount = useAppStore((s) => s.stockAlertProductIds.length);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const customerUser = useAppStore((s) => s.customerUser);
  const updateCustomerAvatarUrl = useAppStore((s) => s.updateCustomerAvatarUrl);
  const signOut = useAppStore((s) => s.signOut);
  const showToast = useAppStore((s) => s.showToast);
  const { t } = useTranslation();

  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [adjusterUri, setAdjusterUri] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const displayName = customerUser?.fullName.trim() || 'Customer';
  const accountRoleLabel = formatProfileRoleLabel(customerUser?.role ?? role);
  const resolvedAvatar = resolveUserAvatar({
    avatarUrl: customerUser?.avatarUrl,
    gender: customerUser?.gender,
  });

  const handlePickPhoto = async () => {
    const picked = await pickLocalFile('image/*');
    if (!picked) return;
    setAdjusterUri(picked.previewUri);
  };

  const handleSaveAdjustedPhoto = async (croppedDataUrl: string) => {
    setUploadingPhoto(true);
    try {
      await updateCustomerAvatarUrl(croppedDataUrl);
      setAdjusterUri(null);
      setPhotoModalOpen(false);
      showToast('Personal profile photo updated & adjusted');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePersonalPhoto = async () => {
    setUploadingPhoto(true);
    try {
      await updateCustomerAvatarUrl(null);
      setPhotoModalOpen(false);
      showToast('Restored default profile avatar');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    signOut();
    showToast('Signed out of your customer account');
    router.replace('/auth/login');
  };

  const menuItems: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    sub: string;
    route: string;
  }[] = [
    {
      icon: 'receipt-outline',
      title: t('customer.profile.menu.ordersTitle', 'My orders'),
      sub: t('customer.profile.menu.ordersSub', 'Track, return or review'),
      route: '/customer/orders',
    },
    {
      icon: 'location-outline',
      title: t('customer.profile.menu.addressesTitle', 'Addresses'),
      sub: selectedAddress,
      route: '/customer/addresses',
    },
    {
      icon: 'heart-outline',
      title: t('customer.profile.menu.wishlistTitle', 'Wishlist'),
      sub: t('customer.profile.menu.wishlistSub', '{{count}} saved products', { count: wishlistCount }),
      route: '/customer/wishlist',
    },
    {
      icon: 'notifications-outline',
      title: 'Restock Alerts (Notify Me)',
      sub:
        stockAlertCount > 0
          ? `${stockAlertCount} active stock alert${stockAlertCount === 1 ? '' : 's'}`
          : 'View & manage Out of Stock product alerts',
      route: '/customer/newStockNotifications',
    },
    {
      icon: 'return-up-back-outline',
      title: t('customer.profile.menu.returnsTitle', 'Returns & refunds'),
      sub: t('customer.profile.menu.returnsSub', 'Eligibility & request status'),
      route: '/customer/returns',
    },
    {
      icon: 'restaurant-outline',
      title: t('customer.profile.menu.tasteDetectiveTitle', 'Taste Complaint Detective'),
      sub: t('customer.profile.menu.tasteDetectiveSub', 'Calibrated sensory feedback & reports'),
      route: '/customer/taste-feedback',
    },
    {
      icon: 'warning-outline',
      title: t('customer.profile.menu.complaintsTitle', 'Complaints'),
      sub: t('customer.profile.menu.complaintsSub', 'Report quality or packaging issue'),
      route: '/customer/complaints',
    },
    {
      icon: 'help-buoy-outline',
      title: t('customer.profile.menu.supportTitle', 'Customer support'),
      sub: t('customer.profile.menu.supportSub', 'FAQs & active tickets'),
      route: '/customer/support',
    },
    {
      icon: 'settings-outline',
      title: t('customer.profile.menu.settingsTitle', 'Settings'),
      sub: t('customer.profile.menu.settingsSub', 'Language, privacy and demo controls'),
      route: '/customer/settings',
    },
  ];

  return (
    <NewCustomerThemeCanvas variant="profile">
      <TopBar title={t('customer.profile.title', 'Profile')} showCart />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header} testID="customer-profile-card">
          <Pressable
            onPress={() => setPhotoModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Change profile photo"
            testID="customer-profile-avatar-trigger"
            style={({ pressed }) => [styles.avatarWrap, pressed && styles.avatarPressed]}
          >
            <NewUserProfileAvatar
              avatarUrl={customerUser?.avatarUrl}
              gender={customerUser?.gender}
              size={94}
              showGlow
              borderWidth={3.5}
              testID="customer-profile-main-avatar"
            />
            <View style={styles.cameraBadge}>
              <Ionicons name="camera-outline" size={14} color="#047857" />
            </View>
          </Pressable>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.sub}>
            {customerUser?.email
              ? `${customerUser.email} • ${accountRoleLabel}`
              : `${accountRoleLabel} • Banjara Hills, Hyderabad`}
          </Text>
        </View>

        <View style={[styles.menu, WebGlassStyle.card(24)]}>
          <FrostedBackdrop intensity={26} variant="default" highlightOpacity={0.22} />
          {menuItems.map((item, idx) => (
            <Pressable
              key={item.title}
              onPress={() => router.push(item.route as any)}
              style={({ pressed }) => [
                styles.menuRow,
                idx === menuItems.length - 1 && styles.menuRowLast,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.menuIcon}>
                <Ionicons name={item.icon} size={18} color={CustomerThemePalette.leafGreen} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuSub} numberOfLines={1}>
                  {item.sub}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Burgundy.creamMuted} />
            </Pressable>
          ))}
        </View>

        {/* Attached Sign Out Card / Action */}
        <Pressable
          onPress={handleSignOut}
          style={({ pressed }) => [styles.signOutBtn, pressed && styles.btnPressed]}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          testID="customer-profile-sign-out-btn"
        >
          <Text style={styles.signOutText}>{t('customer.settings.signOut', 'Sign out')}</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={photoModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!uploadingPhoto) setPhotoModalOpen(false);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!uploadingPhoto) setPhotoModalOpen(false);
          }}
        >
          <Pressable
            style={[styles.modalCard, WebGlassStyle.elevated(24)]}
            onPress={(e) => e.stopPropagation()}
          >
            <NewUserProfileAvatar
              avatarUrl={customerUser?.avatarUrl}
              gender={customerUser?.gender}
              size={84}
              showGlow
              borderWidth={3}
              testID="customer-profile-modal-avatar"
            />
            <Text style={styles.modalTitle}>Profile photo</Text>
            <Text style={styles.modalSub}>
              {resolvedAvatar.isCustomPhoto
                ? 'Your personal photo is active. Removing it restores your default avatar without changing your profile gender.'
                : 'Upload a personal photo to display instead of your default 3D avatar. Your registered gender remains unchanged.'}
            </Text>

            <Pressable
              disabled={uploadingPhoto}
              onPress={() => {
                setPhotoModalOpen(false);
                handlePickPhoto();
              }}
              accessibilityRole="button"
              accessibilityLabel="Upload personal photo"
              testID="upload-profile-photo-btn"
              style={({ pressed }) => [
                styles.primaryModalBtn,
                pressed && styles.btnPressed,
                uploadingPhoto && styles.btnDisabled,
              ]}
            >
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="cloud-upload-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryModalBtnText}>
                    {resolvedAvatar.isCustomPhoto ? 'Change personal photo' : 'Upload personal photo'}
                  </Text>
                </>
              )}
            </Pressable>

            {resolvedAvatar.isCustomPhoto && (
              <Pressable
                disabled={uploadingPhoto}
                onPress={handleRemovePersonalPhoto}
                accessibilityRole="button"
                accessibilityLabel="Remove personal photo"
                testID="remove-profile-photo-btn"
                style={({ pressed }) => [
                  styles.secondaryModalBtn,
                  pressed && styles.btnPressed,
                  uploadingPhoto && styles.btnDisabled,
                ]}
              >
                <Ionicons name="refresh-outline" size={16} color="#047857" />
                <Text style={styles.secondaryModalBtnText}>Use default 3D avatar</Text>
              </Pressable>
            )}

            <Pressable
              disabled={uploadingPhoto}
              onPress={() => setPhotoModalOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel photo change"
              style={styles.cancelModalBtn}
            >
              <Text style={styles.cancelModalBtnText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <NewPhotoAdjusterModal
        visible={Boolean(adjusterUri)}
        imageUri={adjusterUri}
        onCancel={() => setAdjusterUri(null)}
        onSave={handleSaveAdjustedPhoto}
      />
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 118 },
  header: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    marginBottom: 14,
    borderRadius: 24,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarPressed: {
    opacity: 0.9,
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -1,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  name: { fontFamily: Fonts.serif, fontSize: 25, color: CustomerThemePalette.ink, textAlign: 'center' },
  sub: { fontFamily: Fonts.sans, fontSize: 12.5, color: CustomerThemePalette.inkMuted, marginTop: 4, textAlign: 'center' },
  menu: {
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(214, 184, 146, 0.35)',
  },
  menuRowLast: { borderBottomWidth: 0 },
  pressed: { backgroundColor: '#FDF7EC' },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCopy: { flex: 1, gap: 2 },
  menuTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: CustomerThemePalette.ink },
  menuSub: { fontFamily: Fonts.sans, fontSize: 11, color: CustomerThemePalette.inkMuted },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: CustomerThemePalette.ink,
    marginTop: 4,
  },
  modalSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: CustomerThemePalette.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  primaryModalBtn: {
    width: '100%',
    minHeight: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryModalBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  secondaryModalBtn: {
    width: '100%',
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 16,
  },
  secondaryModalBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: '#047857',
  },
  cancelModalBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  cancelModalBtnText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12.5,
    color: CustomerThemePalette.inkMuted,
  },
  btnPressed: { opacity: 0.85 },
  btnDisabled: { opacity: 0.6 },
  signOutBtn: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.35)',
    backgroundColor: 'rgba(254, 242, 242, 0.94)',
    ...WebGlassStyle.capsule(Radii.pill),
  },
  signOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.redText,
  },
});

