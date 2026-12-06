import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { useAppStore } from '@/store/useAppStore';

export default function CustomerProfileScreen() {
  const router = useRouter();
  const wishlistCount = useAppStore((s) => s.wishlistIds.length);
  const selectedAddress = useAppStore((s) => s.selectedAddress);
  const customerUser = useAppStore((s) => s.customerUser);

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
    { icon: 'receipt-outline', title: 'My orders', sub: 'Track, return or review', route: '/customer/orders' },
    { icon: 'location-outline', title: 'Addresses', sub: selectedAddress, route: '/customer/addresses' },
    { icon: 'heart-outline', title: 'Wishlist', sub: `${wishlistCount} saved products`, route: '/customer/wishlist' },
    { icon: 'return-up-back-outline', title: 'Returns & refunds', sub: 'Eligibility & request status', route: '/customer/returns' },
    { icon: 'restaurant-outline', title: 'Taste Complaint Detective', sub: 'Calibrated sensory feedback & reports', route: '/customer/taste-feedback' },
    { icon: 'warning-outline', title: 'Complaints', sub: 'Report quality or packaging issue', route: '/customer/complaints' },
    { icon: 'help-buoy-outline', title: 'Customer support', sub: 'FAQs & active tickets', route: '/customer/support' },
    { icon: 'settings-outline', title: 'Settings', sub: 'Language, privacy and demo controls', route: '/customer/settings' },
  ];

  return (
    <View style={styles.root}>
      <TopBar title="Profile" showCart />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.sub}>
            {customerUser?.email
              ? `${customerUser.email} · Customer account`
              : 'Customer account · Banjara Hills, Hyderabad'}
          </Text>
        </View>

        <View style={styles.menu}>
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
                <Ionicons name={item.icon} size={18} color={Colors.primaryGreen} />
              </View>
              <View style={styles.menuCopy}>
                <Text style={styles.menuTitle}>{item.title}</Text>
                <Text style={styles.menuSub} numberOfLines={1}>
                  {item.sub}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.muted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 30 },
  header: { alignItems: 'center', paddingVertical: 20 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.turmericYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  name: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 3 },
  menu: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 13,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  menuRowLast: { borderBottomWidth: 0 },
  pressed: { backgroundColor: Colors.creamWarm },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F0EEE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuCopy: { flex: 1, gap: 2 },
  menuTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  menuSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
});
