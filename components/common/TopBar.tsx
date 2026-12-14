import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandPalette, Fonts, Radii, ZoneGradients } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { BrandMark } from './BrandMark';
import { NewUserProfileAvatar } from './newUserProfileAvatar';
import { countUnreadNotificationsForRole } from '@/services/procurementWorkflow';

interface TopBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  showCart?: boolean;
  avatarText?: string;
  onAvatarPress?: () => void;
  onSignOutPress?: () => void;
  rightAction?: React.ReactNode;
}

export function TopBar({
  title,
  showBack = false,
  onBack,
  showCart = false,
  avatarText,
  onAvatarPress,
  onSignOutPress,
  rightAction,
}: TopBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = useAppStore((s) => s.role);
  const cart = useAppStore((s) => s.cart);
  const notifications = useAppStore((s) => s.notifications);
  const procurementNotifications = useAppStore((s) => s.procurementNotifications);
  const customerUser = useAppStore((s) => s.customerUser);
  const signOut = useAppStore((s) => s.signOut);

  const [menuOpen, setMenuOpen] = useState(false);
  const [customerAccountModalOpen, setCustomerAccountModalOpen] = useState(false);

  const unreadCount = countUnreadNotificationsForRole(
    notifications,
    procurementNotifications,
    role
  );
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (router.canGoBack()) {
      router.back();
    }
  };

  const defaultAvatar =
    avatarText ?? (role === 'supplier' ? 'FP' : role === 'manufacturer' ? 'MF' : 'AR');

  const handleAvatar = () => {
    if (onAvatarPress) {
      onAvatarPress();
      return;
    }
    if (role === 'supplier') {
      router.push('/supplier/profile');
    } else if (role === 'manufacturer') {
      router.push('/manufacturer/profile');
    } else {
      setCustomerAccountModalOpen(true);
    }
  };

  const navigateFromDrawer = (path: string) => {
    setMenuOpen(false);
    router.push(path as any);
  };

  const handleDrawerSignOut = async () => {
    setMenuOpen(false);
    if (onSignOutPress) {
      onSignOutPress();
      return;
    }
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    signOut();
    router.replace('/auth/login');
  };

  const drawerItems =
    role === 'manufacturer'
      ? [
          { icon: 'home-outline' as const, label: 'Production Floor', route: '/manufacturer/(tabs)' },
          { icon: 'receipt-outline' as const, label: 'Customer Orders', route: '/manufacturer/newCustomerOrders' },
          { icon: 'storefront-outline' as const, label: 'Supplier Marketplace', route: '/manufacturer/supplier-marketplace' },
          { icon: 'git-compare-outline' as const, label: 'FPO Ranking & Quotes', route: '/manufacturer/quotation-comparison' },
          { icon: 'cart-outline' as const, label: 'Purchase Orders', route: '/manufacturer/purchase-orders' },
          { icon: 'journal-outline' as const, label: 'Notebook OCR', route: '/manufacturer/(tabs)/notebook-digitization' },
          { icon: 'person-outline' as const, label: 'Facility Profile', route: '/manufacturer/profile' },
          { icon: 'settings-outline' as const, label: 'Settings', route: '/manufacturer/settings' },
        ]
      : role === 'supplier'
      ? [
          { icon: 'home-outline' as const, label: 'FPO Dashboard', route: '/supplier/(tabs)' },
          { icon: 'megaphone-outline' as const, label: 'Publish Raw Materials', route: '/supplier/publish-raw-material' },
          { icon: 'git-compare-outline' as const, label: 'Incoming Requests', route: '/supplier/incoming-requests' },
          { icon: 'document-text-outline' as const, label: 'Quotations', route: '/supplier/quotations' },
          { icon: 'receipt-outline' as const, label: 'Invoices & Settlements', route: '/supplier/invoices' },
          { icon: 'analytics-outline' as const, label: 'Analytics', route: '/supplier/analytics' },
          { icon: 'person-outline' as const, label: 'Organization Profile', route: '/supplier/profile' },
        ]
      : [
          { icon: 'home-outline' as const, label: 'Home Pantry', route: '/customer/(tabs)' },
          { icon: 'compass-outline' as const, label: 'Explore Pickles', route: '/customer/(tabs)/explore' },
          { icon: 'sparkles-outline' as const, label: 'Taste Matcher', route: '/customer/(tabs)/taste' },
          { icon: 'cube-outline' as const, label: 'My Orders', route: '/customer/orders' },
          { icon: 'heart-outline' as const, label: 'Wishlist', route: '/customer/wishlist' },
          { icon: 'location-outline' as const, label: 'Saved Addresses', route: '/customer/addresses' },
          { icon: 'chatbubble-ellipses-outline' as const, label: 'Support & Returns', route: '/customer/support' },
          { icon: 'settings-outline' as const, label: 'Settings', route: '/customer/settings' },
        ];

  return (
    <>
      <View
        style={[
          styles.container,
          { paddingTop: Math.max(insets.top, 8) + 4 },
        ]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={ZoneGradients.emeraldTop}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        <View
          style={[
            styles.left,
            Boolean(title) && (showCart || role === 'customer') && Boolean(customerUser)
              ? styles.leftBalanced
              : null,
          ]}
        >
          {showBack && (
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={23} color={BrandPalette.white} />
            </Pressable>
          )}
        </View>

        <View style={styles.center}>
          {title ? (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          ) : (
            <BrandMark centered light size="sm" />
          )}
        </View>

        <View style={styles.right}>
          {rightAction}
          <Pressable
            onPress={() => router.push('/shared/notifications')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            accessibilityLabel={
              unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
            }
          >
            <Ionicons name="notifications-outline" size={21} color={BrandPalette.white} />
            {unreadCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            )}
          </Pressable>

          {onSignOutPress ? (
            <Pressable
              onPress={onSignOutPress}
              style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
              accessibilityLabel="Sign out"
            >
              <Ionicons name="log-out-outline" size={17} color={BrandPalette.white} />
              <Text style={styles.signOutText}>Exit</Text>
            </Pressable>
          ) : showCart || role === 'customer' ? (
            <>
              <Pressable
                onPress={() => router.push('/customer/cart')}
                style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                accessibilityLabel="Cart"
              >
                <Ionicons name="cart-outline" size={22} color={BrandPalette.white} />
                {cartCount > 0 && (
                  <View style={styles.cartBadge}>
                    <Text style={styles.cartBadgeText}>{cartCount}</Text>
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={handleAvatar}
                style={({ pressed }) => [styles.headerAvatarBtn, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Account profile"
                testID="topbar-profile-avatar-btn"
              >
                <NewUserProfileAvatar
                  avatarUrl={customerUser?.avatarUrl}
                  gender={customerUser?.gender}
                  size={32}
                  showGlow={false}
                  borderWidth={2}
                  testID="topbar-user-avatar"
                />
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={handleAvatar}
              style={({ pressed }) => [styles.headerAvatarBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Account profile"
              testID="topbar-profile-avatar-btn"
            >
              <NewUserProfileAvatar
                avatarUrl={customerUser?.avatarUrl}
                gender={customerUser?.gender}
                size={34}
                showGlow={false}
                borderWidth={2}
                testID="topbar-user-avatar"
              />
            </Pressable>
          )}
        </View>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.drawerOverlay} onPress={() => setMenuOpen(false)}>
          <View style={styles.drawerFrame} pointerEvents="box-none">
            <Pressable
              style={styles.drawerCard}
              onPress={(e) => e.stopPropagation()}
            >
              {/* Top Zone: Emerald Green Drawer Header */}
              <View style={[styles.drawerTopZone, { paddingTop: Math.max(insets.top, 16) + 10 }]}>
                <LinearGradient
                  pointerEvents="none"
                  colors={ZoneGradients.emeraldTop}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.drawerHeader}>
                  <BrandMark light size="sm" />
                  <Pressable
                    onPress={() => setMenuOpen(false)}
                    style={styles.closeBtn}
                    accessibilityLabel="Close menu"
                  >
                    <Ionicons name="close" size={20} color={BrandPalette.white} />
                  </Pressable>
                </View>

                {customerUser && (
                  <View style={styles.drawerUserBox}>
                    <NewUserProfileAvatar
                      avatarUrl={customerUser.avatarUrl}
                      gender={customerUser.gender}
                      size={44}
                      showGlow={false}
                      borderWidth={2}
                      testID="drawer-user-avatar"
                    />
                    <View style={styles.drawerUserCopy}>
                      <Text style={styles.drawerUserName} numberOfLines={1}>
                        {customerUser.fullName}
                      </Text>
                      <Text style={styles.drawerUserSub} numberOfLines={1}>
                        {customerUser.email} · {role.toUpperCase()}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Middle Zone: Clean White & Blue Menu Items */}
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.drawerList}>
                {drawerItems.map((item) => (
                  <Pressable
                    key={item.route}
                    onPress={() => navigateFromDrawer(item.route)}
                    style={({ pressed }) => [styles.drawerRow, pressed && styles.drawerRowPressed]}
                  >
                    <View style={styles.drawerIconWrap}>
                      <Ionicons name={item.icon} size={18} color={BrandPalette.blue} />
                    </View>
                    <Text style={styles.drawerLabel}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={15} color={BrandPalette.textMuted} />
                  </Pressable>
                ))}
              </ScrollView>

              {/* Bottom Zone: Purple Sign Out Footer */}
              <View style={[styles.drawerFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <Pressable
                  onPress={handleDrawerSignOut}
                  style={({ pressed }) => [styles.drawerSignOut, pressed && styles.pressed]}
                >
                  <Ionicons name="log-out-outline" size={18} color={BrandPalette.white} />
                  <Text style={styles.drawerSignOutText}>Sign Out</Text>
                </Pressable>
              </View>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      {/* Customer Quick Profile & Sign Out Modal */}
      <Modal
        visible={customerAccountModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCustomerAccountModalOpen(false)}
      >
        <Pressable
          style={styles.accountModalBackdrop}
          onPress={() => setCustomerAccountModalOpen(false)}
        >
          <Pressable
            style={styles.accountModalCard}
            onPress={(e) => e.stopPropagation()}
            testID="customer-account-modal"
          >
            <View style={styles.accountModalHeader}>
              <NewUserProfileAvatar
                avatarUrl={customerUser?.avatarUrl}
                gender={customerUser?.gender}
                size={68}
                showGlow
                borderWidth={3}
                testID="topbar-modal-avatar"
              />
              <Text style={styles.accountModalName}>
                {customerUser?.fullName?.trim() || 'PRASOONA'}
              </Text>
              <Text style={styles.accountModalSub}>
                {customerUser?.email
                  ? `${customerUser.email} • Customer Account`
                  : 'prasoona1006@gmail.com • Customer Account'}
              </Text>
            </View>

            <View style={styles.accountModalDivider} />

            <Pressable
              onPress={() => {
                setCustomerAccountModalOpen(false);
                router.push('/customer/(tabs)/profile');
              }}
              style={({ pressed }) => [
                styles.accountModalViewProfileBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="View full profile"
            >
              <Ionicons name="person-outline" size={17} color={BrandPalette.emerald} />
              <Text style={styles.accountModalViewProfileText}>View full profile & orders</Text>
              <Ionicons name="chevron-forward" size={16} color={BrandPalette.textMuted} />
            </Pressable>

            {/* Attached Sign Out Card */}
            <Pressable
              onPress={async () => {
                setCustomerAccountModalOpen(false);
                if (supabase) {
                  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
                }
                signOut();
                router.replace('/auth/login');
              }}
              style={({ pressed }) => [
                styles.accountModalSignOutBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              testID="customer-modal-sign-out-btn"
            >
              <Text style={styles.accountModalSignOutText}>Sign out</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: BrandPalette.emerald,
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.22)',
    zIndex: 40,
    overflow: 'hidden',
    position: 'relative',
  },
  left: {
    minWidth: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  leftBalanced: {
    minWidth: 96,
  },
  center: {
    flex: 1,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: BrandPalette.white,
  },
  right: {
    minWidth: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    flexShrink: 0,
  },
  iconBtn: {
    width: 34,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pressed: {
    opacity: 0.78,
  },
  bellBadge: {
    position: 'absolute',
    right: 1,
    top: 1,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: BrandPalette.purple,
    borderWidth: 1.5,
    borderColor: BrandPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: BrandPalette.white,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  cartBadge: {
    position: 'absolute',
    right: 1,
    top: 1,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: BrandPalette.blue,
    borderWidth: 1.5,
    borderColor: BrandPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: BrandPalette.white,
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  headerAvatarBtn: {
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtn: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
  },
  signOutText: {
    color: BrandPalette.white,
    fontSize: 11,
    fontFamily: Fonts.sansBold,
  },
  avatarText: {
    color: BrandPalette.white,
    fontFamily: Fonts.sansBold,
    fontSize: 11,
  },
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
  },
  drawerFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
  },
  drawerCard: {
    width: '82%',
    maxWidth: 330,
    height: '100%',
    backgroundColor: BrandPalette.white,
    borderRightWidth: 1,
    borderRightColor: BrandPalette.borderLight,
    overflow: 'hidden',
    position: 'relative',
  },
  drawerTopZone: {
    backgroundColor: BrandPalette.emerald,
    paddingHorizontal: 18,
    paddingBottom: 16,
    position: 'relative',
    overflow: 'hidden',
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerUserBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 14,
    padding: 12,
  },
  drawerUserCopy: {
    flex: 1,
  },
  drawerUserName: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: BrandPalette.white,
  },
  drawerUserSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.warmCream,
    marginTop: 2,
  },
  drawerList: {
    padding: 14,
    gap: 6,
    paddingBottom: 20,
  },
  drawerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: BrandPalette.canvasBg,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  drawerRowPressed: {
    backgroundColor: BrandPalette.blueSoft,
    borderColor: BrandPalette.blueBorder,
  },
  drawerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BrandPalette.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerLabel: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: BrandPalette.darkText,
  },
  drawerFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BrandPalette.purpleBorder,
    backgroundColor: BrandPalette.purpleSoft,
  },
  drawerSignOut: {
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.purple,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  drawerSignOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.white,
  },
  accountModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  accountModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  accountModalHeader: {
    alignItems: 'center',
    gap: 8,
    paddingBottom: 4,
  },
  accountModalName: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: '#1F2937',
    textAlign: 'center',
    marginTop: 4,
  },
  accountModalSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: '#4B5563',
    textAlign: 'center',
  },
  accountModalDivider: {
    height: 1,
    backgroundColor: 'rgba(214, 184, 146, 0.35)',
    marginVertical: 14,
  },
  accountModalViewProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    gap: 10,
    marginBottom: 10,
  },
  accountModalViewProfileText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: '#047857',
  },
  accountModalSignOutBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.35)',
    backgroundColor: 'rgba(254, 242, 242, 0.94)',
  },
  accountModalSignOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#DC2626',
  },
});
