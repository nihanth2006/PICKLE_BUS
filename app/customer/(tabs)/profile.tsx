import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const language = useAppStore((s) => s.language);
  const wishlistCount = useAppStore((s) => s.wishlistIds.length);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const customerUser = useAppStore((s) => s.customerUser);
  const { t } = useTranslation();

  const displayName = customerUser?.fullName.trim() || 'Customer';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'AR';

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
    <BurgundyCanvas themeKey="profile">
      <TopBar title={t('customer.profile.title', 'Profile')} showCart />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.sub}>
            {customerUser?.email
              ? `${customerUser.email} · ${t('customer.profile.customerAccount', 'Customer account')}`
              : t('customer.profile.defaultLocation', 'Customer account · Banjara Hills, Hyderabad')}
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
                <Ionicons name={item.icon} size={18} color={Burgundy.goldLight} />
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
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18, paddingBottom: 118 },
  header: { alignItems: 'center', paddingVertical: 20 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 2,
    borderColor: Burgundy.glassBorderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 3 },
  menu: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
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
    borderBottomColor: Burgundy.glassBorder,
  },
  menuRowLast: { borderBottomWidth: 0 },
  pressed: { backgroundColor: 'rgba(168, 22, 26, 0.32)' },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(242, 181, 58, 0.16)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCopy: { flex: 1, gap: 2 },
  menuTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  menuSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
