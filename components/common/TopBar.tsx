import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { BrandMark } from './BrandMark';
import { FrostedBackdrop } from './FrostedBackdrop';

interface TopBarProps {
  title?: string;
  showBack?: boolean;
  onBack?: () => void;
  showCart?: boolean;
  avatarText?: string;
  onAvatarPress?: () => void;
  onSignOutPress?: () => void;
}

export function TopBar({
  title,
  showBack = false,
  onBack,
  showCart = false,
  avatarText,
  onAvatarPress,
  onSignOutPress,
}: TopBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const role = useAppStore((s) => s.role);
  const cart = useAppStore((s) => s.cart);
  const notifications = useAppStore((s) => s.notifications);
  const customerUser = useAppStore((s) => s.customerUser);
  const signOut = useAppStore((s) => s.signOut);

  const [menuOpen, setMenuOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.role === role && n.unread).length;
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
    if (role === 'supplier') router.push('/supplier/profile');
    else if (role === 'manufacturer') router.push('/manufacturer/profile');
    else router.push('/customer/(tabs)/profile');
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
          WebGlassStyle.capsule(22),
        ]}
      >
        <FrostedBackdrop intensity={32} variant="capsule" highlightOpacity={0.14} />

        <View style={styles.left}>
          {showBack && (
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
              accessibilityLabel="Go back"
            >
              <Ionicons name="chevron-back" size={23} color={Burgundy.cream} />
            </Pressable>
          )}
        </View>

        <View style={styles.center}>
          {title ? (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          ) : (
            <BrandMark centered size="sm" />
          )}
        </View>

        <View style={styles.right}>
          <Pressable
            onPress={() => router.push('/shared/notifications')}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={21} color={Burgundy.cream} />
            {unreadCount > 0 && <View style={styles.bellDot} />}
          </Pressable>

          {onSignOutPress ? (
            <Pressable
              onPress={onSignOutPress}
              style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}
              accessibilityLabel="Sign out"
            >
              <Ionicons name="log-out-outline" size={18} color={Burgundy.cream} />
              <Text style={styles.signOutText}>Exit</Text>
            </Pressable>
          ) : showCart || role === 'customer' ? (
            <Pressable
              onPress={() => router.push('/customer/cart')}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
              accessibilityLabel="Cart"
            >
              <Ionicons name="cart-outline" size={22} color={Burgundy.cream} />
              {cartCount > 0 && (
                <View style={styles.cartBadge}>
                  <Text style={styles.cartBadgeText}>{cartCount}</Text>
                </View>
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={handleAvatar}
              style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
              accessibilityLabel="Account profile"
            >
              <Text style={styles.avatarText}>{defaultAvatar}</Text>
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
              style={[
                styles.drawerCard,
                { paddingTop: Math.max(insets.top, 16) + 10 },
                WebGlassStyle.capsule(28),
              ]}
              onPress={(e) => e.stopPropagation()}
            >
              <FrostedBackdrop intensity={42} variant="dark" highlightOpacity={0.18} />

              <View style={styles.drawerHeader}>
                <BrandMark size="sm" />
                <Pressable
                  onPress={() => setMenuOpen(false)}
                  style={styles.closeBtn}
                  accessibilityLabel="Close menu"
                >
                  <Ionicons name="close" size={20} color={Burgundy.cream} />
                </Pressable>
              </View>

              {customerUser && (
                <View style={styles.drawerUserBox}>
                  <Text style={styles.drawerUserName} numberOfLines={1}>
                    {customerUser.fullName}
                  </Text>
                  <Text style={styles.drawerUserSub} numberOfLines={1}>
                    {customerUser.email} · {role.toUpperCase()}
                  </Text>
                </View>
              )}

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.drawerList}>
                {drawerItems.map((item) => (
                  <Pressable
                    key={item.route}
                    onPress={() => navigateFromDrawer(item.route)}
                    style={({ pressed }) => [styles.drawerRow, pressed && styles.drawerRowPressed]}
                  >
                    <View style={styles.drawerIconWrap}>
                      <Ionicons name={item.icon} size={18} color={Burgundy.goldLight} />
                    </View>
                    <Text style={styles.drawerLabel}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={15} color={Burgundy.creamMuted} />
                  </Pressable>
                ))}
              </ScrollView>

              <View style={[styles.drawerFooter, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                <Pressable
                  onPress={handleDrawerSignOut}
                  style={({ pressed }) => [styles.drawerSignOut, pressed && styles.pressed]}
                >
                  <Ionicons name="log-out-outline" size={18} color={Burgundy.cream} />
                  <Text style={styles.drawerSignOutText}>Sign Out</Text>
                </Pressable>
              </View>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(54, 11, 10, 0.42)',
    paddingHorizontal: 14,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 236, 214, 0.22)',
    zIndex: 40,
    overflow: 'hidden',
    position: 'relative',
  },
  left: {
    width: 68,
    alignItems: 'flex-start',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
  },
  right: {
    width: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pressed: {
    opacity: 0.72,
  },
  bellDot: {
    position: 'absolute',
    right: 7,
    top: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Burgundy.gold,
    borderWidth: 1.5,
    borderColor: Burgundy.wineDark,
  },
  cartBadge: {
    position: 'absolute',
    right: 1,
    top: 1,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1.5,
    borderColor: Burgundy.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontFamily: Fonts.sansBold,
    fontSize: 9,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: 'rgba(168, 22, 26, 0.78)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtn: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(168, 22, 26, 0.34)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  signOutText: {
    color: Burgundy.cream,
    fontSize: 11,
    fontFamily: Fonts.sansBold,
  },
  avatarText: {
    color: Burgundy.cream,
    fontFamily: Fonts.sansBold,
    fontSize: 11,
  },
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.64)',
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
    backgroundColor: 'rgba(62, 13, 11, 0.76)',
    borderRightWidth: 1,
    borderRightColor: Burgundy.glassBorderBright,
    paddingHorizontal: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 243, 223, 0.14)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerUserBox: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
  },
  drawerUserName: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: Burgundy.cream,
  },
  drawerUserSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.goldLight,
    marginTop: 2,
  },
  drawerList: {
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
    backgroundColor: 'rgba(255, 243, 223, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 236, 214, 0.12)',
  },
  drawerRowPressed: {
    backgroundColor: 'rgba(168, 22, 26, 0.35)',
  },
  drawerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(242, 181, 58, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerLabel: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
  },
  drawerFooter: {
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorder,
  },
  drawerSignOut: {
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  drawerSignOutText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
  },
});
