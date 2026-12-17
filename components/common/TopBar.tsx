import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BrandPalette,
  Fonts,
  Radii,
} from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import { BrandMark } from './BrandMark';
import { NewUserProfileAvatar } from './newUserProfileAvatar';
import { NewSignOutConfirmation } from './newSignOutConfirmation';
import { performConfirmedSignOut } from '@/services/newAuthSessionHelper';
import { countUnreadNotificationsForRole } from '@/services/procurementWorkflow';
import { fetchNotificationInbox } from '@/services/newCustomerOrderService';

interface TopBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  showCart?: boolean;
  avatarText?: string;
  onAvatarPress?: () => void;
  onSignOutPress?: () => void;
  rightAction?: React.ReactNode;
  preserveExploreTheme?: boolean;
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
  const clearLocalAuthSession = useAppStore((s) => s.clearLocalAuthSession);
  const showToast = useAppStore((s) => s.showToast);

  const [menuOpen, setMenuOpen] = useState(false);
  const [customerAccountModalOpen, setCustomerAccountModalOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [persistedUnreadIds, setPersistedUnreadIds] = useState<string[]>([]);

  const loadPersistedUnreadCount = useCallback(async () => {
    if (!customerUser?.id) {
      setPersistedUnreadIds([]);
      return;
    }
    const inboxRole =
      role === 'customer' || role === 'manufacturer' || role === 'supplier' ? role : undefined;
    try {
      const inbox = await fetchNotificationInbox(inboxRole);
      setPersistedUnreadIds(inbox.filter((n) => n.unread).map((n) => n.id));
    } catch {
      // non-fatal
    }
  }, [customerUser?.id, role]);

  useFocusEffect(
    useCallback(() => {
      loadPersistedUnreadCount();
    }, [loadPersistedUnreadCount])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadPersistedUnreadCount();
      }
    });
    return () => {
      sub.remove();
    };
  }, [loadPersistedUnreadCount]);

  useEffect(() => {
    if (!supabase || !customerUser?.id) return;
    const channel = supabase
      .channel(createUniqueRealtimeTopic(`topbar-notifs-${customerUser.id}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${customerUser.id}` },
        () => {
          loadPersistedUnreadCount();
        }
      )
      .subscribe();

    return () => {
      try {
        supabase?.removeChannel(channel)?.catch?.(() => {});
      } catch {
        // Ignore teardown race during unmount
      }
    };
  }, [customerUser?.id, loadPersistedUnreadCount]);

  const localUnreadCount = countUnreadNotificationsForRole(
    notifications,
    procurementNotifications,
    role
  );
  const unreadCount = Math.max(localUnreadCount, persistedUnreadIds.length);
  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (router.canGoBack()) {
      router.back();
    }
  };

  const _defaultAvatar =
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

  const handleDrawerSignOut = () => {
    setMenuOpen(false);
    if (onSignOutPress) {
      onSignOutPress();
      return;
    }
    setSignOutConfirmOpen(true);
  };

  const handleConfirmTopBarSignOut = async () => {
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

  const drawerItems =
    role === 'manufacturer'
      ? [
          { icon: 'home-outline' as const, label: 'Manufacturer Home', route: '/manufacturer/(tabs)' },
          { icon: 'git-network-outline' as const, label: '8-Step Workflow', route: '/manufacturer/(tabs)/newWorkflow' },
          { icon: 'cube-outline' as const, label: 'Inventory & Ledger', route: '/manufacturer/(tabs)/newInventory' },
          { icon: 'storefront-outline' as const, label: 'Supplier Hub', route: '/manufacturer/newSupplierHub' },
          { icon: 'cart-outline' as const, label: 'Purchase Orders', route: '/manufacturer/newPurchaseOrders' },
          { icon: 'receipt-outline' as const, label: 'Customer Orders', route: '/manufacturer/newCustomerOrders' },
          { icon: 'journal-outline' as const, label: 'Notebook OCR', route: '/manufacturer/tools/notebook-digitization' },
          { icon: 'analytics-outline' as const, label: 'Demand Forecasting', route: '/manufacturer/demand-forecasting' },
          { icon: 'person-outline' as const, label: 'Facility Profile', route: '/manufacturer/profile' },
          { icon: 'settings-outline' as const, label: 'Settings', route: '/manufacturer/settings' },
        ]
      : role === 'supplier'
      ? [
          { icon: 'home-outline' as const, label: 'FPO Dashboard', route: '/supplier/(tabs)' },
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
      <View style={[styles.outerWrap, { paddingTop: Math.max(insets.top, 6) }]}>
        <View style={styles.container}>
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
                <Ionicons name="chevron-back" size={23} color="#FFFFFF" />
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
              <Ionicons name="notifications-outline" size={21} color="#FFFFFF" />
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
                <Ionicons name="log-out-outline" size={17} color="#FFFFFF" />
                <Text style={styles.signOutText}>Exit</Text>
              </Pressable>
            ) : showCart || role === 'customer' ? (
              <>
                <Pressable
                  onPress={() => router.push('/customer/cart')}
                  style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                  accessibilityLabel="Cart"
                >
                  <Ionicons name="cart-outline" size={22} color="#FFFFFF" />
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
                    size={34}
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
              <View style={[styles.drawerTopZone, { paddingTop: Math.max(insets.top, 16) + 10 }]}>
                <View style={styles.drawerHeader}>
                  <BrandMark light size="sm" />
                  <Pressable
                    onPress={() => setMenuOpen(false)}
                    style={styles.closeBtn}
                    accessibilityLabel="Close menu"
                  >
                    <Ionicons name="close" size={20} color="#FFFFFF" />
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

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.drawerList}>
                {drawerItems.map((item) => (
                  <Pressable
                    key={item.route}
                    onPress={() => navigateFromDrawer(item.route)}
                    style={({ pressed }) => [styles.drawerRow, pressed && styles.drawerRowPressed]}
                  >
                    <View style={styles.drawerIconWrap}>
                      <Ionicons name={item.icon} size={18} color={BrandPalette.emerald} />
                    </View>
                    <Text style={styles.drawerLabel}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={15} color={BrandPalette.textMuted} />
                  </Pressable>
                ))}
              </ScrollView>

              <View style={[styles.drawerFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <Pressable
                  onPress={handleDrawerSignOut}
                  style={({ pressed }) => [styles.drawerSignOut, pressed && styles.pressed]}
                >
                  <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.drawerSignOutText}>Sign Out</Text>
                </Pressable>
              </View>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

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

            <Pressable
              onPress={() => {
                setCustomerAccountModalOpen(false);
                setSignOutConfirmOpen(true);
              }}
              style={({ pressed }) => [
                styles.accountModalSignOutBtn,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Sign Out"
              testID="customer-modal-sign-out-btn"
            >
              <Text style={styles.accountModalSignOutText}>Sign Out</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <NewSignOutConfirmation
        visible={signOutConfirmOpen}
        signingOut={signingOut}
        onCancel={() => setSignOutConfirmOpen(false)}
        onConfirm={handleConfirmTopBarSignOut}
      />
    </>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    backgroundColor: '#0E6626',
    borderBottomWidth: 1,
    borderBottomColor: '#D4AF37',
    paddingHorizontal: 0,
    paddingBottom: 0,
    zIndex: 40,
  },
  container: {
    backgroundColor: '#0E6626',
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    color: '#FFFFFF',
  },
  right: {
    minWidth: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 3,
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
    backgroundColor: '#0A4B1C',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: '#D4AF37',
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
    backgroundColor: '#0A4B1C',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#D4AF37',
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  headerAvatarBtn: {
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtn: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    borderRadius: Radii.pill,
    backgroundColor: '#0A4B1C',
    borderWidth: 1,
    borderColor: '#D4AF37',
  },
  signOutText: {
    color: '#FFFDF7',
    fontSize: 11,
    fontFamily: Fonts.sansBold,
  },
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.48)',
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
    backgroundColor: BrandPalette.warmCream,
    borderRightWidth: 1,
    borderRightColor: '#E5E7EB',
    overflow: 'hidden',
    position: 'relative',
  },
  drawerTopZone: {
    backgroundColor: '#0E6626',
    borderBottomWidth: 1,
    borderBottomColor: '#D4AF37',
    paddingHorizontal: 18,
    paddingBottom: 16,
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
    backgroundColor: 'rgba(212, 175, 55, 0.16)',
    borderWidth: 1,
    borderColor: '#D4AF37',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerUserBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#0A4B1C',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 14,
    padding: 12,
  },
  drawerUserCopy: {
    flex: 1,
  },
  drawerUserName: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: '#FFFFFF',
  },
  drawerUserSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.85)',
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  drawerRowPressed: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: BrandPalette.emeraldBorder,
  },
  drawerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: BrandPalette.emeraldSoft,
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
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  drawerSignOut: {
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#0E6626',
    borderWidth: 1,
    borderColor: '#D4AF37',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  drawerSignOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  accountModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    ...(Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
        } as any)
      : {}),
  },
  accountModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...(Platform.OS === 'web'
      ? ({
          boxShadow: '0 20px 44px rgba(17, 24, 39, 0.22)',
        } as any)
      : {}),
  },
  accountModalHeader: {
    alignItems: 'center',
    gap: 8,
    paddingBottom: 4,
  },
  accountModalName: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: BrandPalette.darkText,
    textAlign: 'center',
    marginTop: 4,
  },
  accountModalSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textMuted,
    textAlign: 'center',
  },
  accountModalDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 14,
  },
  accountModalViewProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 10,
    marginBottom: 10,
  },
  accountModalViewProfileText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.darkText,
  },
  accountModalSignOutBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.30)',
    backgroundColor: '#FEF2F2',
  },
  accountModalSignOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#DC2626',
  },
});
