import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle, ZoneGradients } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { SectionTitle } from '@/components/common/SectionTitle';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

export default function ShopOwnerDashboardScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const shopProfile = useAppStore((s) => s.shopProfile);
  const outletRequests = useAppStore((s) => s.outletRequests || []);
  const outletOrders = useAppStore((s) => s.outletOrders || []);

  useRootBackProtection('Shop Owner');

  const shopName = shopProfile?.shopName || customerUser?.fullName || 'My Retail Pickle Shop';
  const ownerName = shopProfile?.ownerName || customerUser?.email || 'Shop Owner';
  const pendingCount = outletRequests.filter((r) => r.status === 'NEW' || r.status === 'REVISED_OFFER_SENT').length;
  const activeOrdersCount = outletOrders.filter((o) => o.status !== 'Delivered' && o.status !== 'Cancelled').length;

  return (
    <BurgundyCanvas>
      <TopBar title="Retail Shop Portal" avatarText="SO" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header Hero */}
        <LinearGradient
          colors={ZoneGradients.emeraldTop}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroZone}
        >
          <View style={styles.heroTop}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.heroKicker}>RETAIL STORE PARTNER</Text>
              <Text style={styles.heroTitle} numberOfLines={1}>{shopName}</Text>
              <Text style={styles.heroSub}>{ownerName} · {shopProfile?.city || 'Hyderabad'}, {shopProfile?.state || 'Telangana'}</Text>
            </View>
            <StatusBadge label="VERIFIED SHOP" tone="green" />
          </View>

          <View style={styles.metricsRow}>
            <Pressable
              onPress={() => router.push('/shop-owner/(tabs)/newIncomingRequests')}
              style={styles.metricCard}
            >
              <Text style={styles.metricVal}>{pendingCount}</Text>
              <Text style={styles.metricLbl}>Incoming Offers</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/shop-owner/(tabs)/newMyOrders')}
              style={styles.metricCard}
            >
              <Text style={styles.metricVal}>{activeOrdersCount}</Text>
              <Text style={styles.metricLbl}>Active Orders</Text>
            </Pressable>
          </View>
        </LinearGradient>

        {/* Quick Sections */}
        <SectionTitle title="Shop Owner Actions" />
        <View style={styles.grid}>
          {[
            {
              title: 'My Shop Profile',
              sub: 'Manage store address, contact & details',
              icon: 'storefront-outline' as const,
              route: '/shop-owner/(tabs)/newMyShop',
            },
            {
              title: 'Incoming Requests & Offers',
              sub: `${pendingCount} manufacturer offers awaiting response`,
              icon: 'notifications-outline' as const,
              route: '/shop-owner/(tabs)/newIncomingRequests',
            },
            {
              title: 'Request Pickles',
              sub: 'Place new stock orders with manufacturers',
              icon: 'add-circle-outline' as const,
              route: '/shop-owner/(tabs)/newRequestPickles',
            },
            {
              title: 'Purchase Bills & Invoices',
              sub: 'Download and view verified purchase tax bills',
              icon: 'receipt-outline' as const,
              route: '/shop-owner/(tabs)/newPurchaseBills',
            },
            {
              title: 'My Orders & Deliveries',
              sub: 'Track fulfillment and confirm packet delivery',
              icon: 'cart-outline' as const,
              route: '/shop-owner/(tabs)/newMyOrders',
            },
          ].map((act) => (
            <Pressable
              key={act.title}
              onPress={() => router.push(act.route as any)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.iconWrap}>
                <Ionicons name={act.icon} size={22} color={Burgundy.goldLight} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle}>{act.title}</Text>
                <Text style={styles.cardSub}>{act.sub}</Text>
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
  scroll: { paddingHorizontal: 16, paddingBottom: 100, gap: 14 },
  heroZone: {
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    marginTop: 12,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 14,
    ...Shadows.card,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9.5, letterSpacing: 1, color: '#D4AF37' },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: '#FFFFFF' },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255,255,255,0.9)' },
  metricsRow: { flexDirection: 'row', gap: 10 },
  metricCard: {
    flex: 1,
    backgroundColor: '#0A4B1C',
    borderRadius: Radii.lg,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D4AF37',
  },
  metricVal: { fontFamily: Fonts.serif, fontSize: 20, color: '#FFFFFF' },
  metricLbl: { fontFamily: Fonts.sans, fontSize: 11, color: 'rgba(255,255,255,0.9)' },
  grid: { gap: 10 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...WebGlassStyle.card(18),
  },
  pressed: { opacity: 0.9 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 11,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  cardSub: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamMuted },
});
