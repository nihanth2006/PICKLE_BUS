import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Burgundy, BurgundyCanvas, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { SectionTitle } from '@/components/common/SectionTitle';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerPickleOutletSalesHubScreen() {
  const router = useRouter();
  const outletOffers = useAppStore((s) => s.outletOffers || []);
  const outletShops = useAppStore((s) => s.outletShops || []);
  const outletRequests = useAppStore((s) => s.outletRequests || []);
  const outletOrders = useAppStore((s) => s.outletOrders || []);

  const pendingRequests = outletRequests.filter((r) => r.status === 'NEW').length;

  const sections = [
    {
      title: '1. Leftover Pickle Stock',
      sub: 'Enter finished stock, batch & reporting period',
      icon: 'cube-outline' as const,
      route: '/manufacturer/newLeftoverStock',
    },
    {
      title: '2. Create Outlet Offers',
      sub: 'Configure packet sizes (20g–1kg) & pricing',
      icon: 'pricetag-outline' as const,
      route: '/manufacturer/newOutletOffers',
    },
    {
      title: '3. Registered Shops',
      sub: `${outletShops.length} retail stores linked for outlet sales`,
      icon: 'storefront-outline' as const,
      route: '/manufacturer/newRegisteredShops',
    },
    {
      title: '4. Incoming Shop Requests',
      sub: `${pendingRequests} new pickle requests from retail shops`,
      icon: 'mail-unread-outline' as const,
      route: '/manufacturer/newIncomingShopRequests',
    },
    {
      title: '5. Quotations & Offer Responses',
      sub: 'Manage revised packet counts, prices & terms',
      icon: 'git-compare-outline' as const,
      route: '/manufacturer/newIncomingShopRequests',
    },
    {
      title: '6. Confirmed Outlet Orders',
      sub: `${outletOrders.length} confirmed retail store orders`,
      icon: 'clipboard-outline' as const,
      route: '/manufacturer/newOutletOrders',
    },
    {
      title: '7. Packing & Dispatch',
      sub: 'Record packed packets, partner & tracking details',
      icon: 'car-outline' as const,
      route: '/manufacturer/newOutletDispatch',
    },
    {
      title: '8. Delivery Tracking',
      sub: 'Monitor delivery progress & receipt confirmations',
      icon: 'location-outline' as const,
      route: '/manufacturer/newOutletOrders',
    },
    {
      title: '9. Invoices & Payments',
      sub: 'Verified purchase bills and payment status tracking',
      icon: 'receipt-outline' as const,
      route: '/manufacturer/newOutletInvoices',
    },
    {
      title: '10. Outlet Sales Analytics',
      sub: 'Revenue trends, packet-wise & shop-wise sales',
      icon: 'bar-chart-outline' as const,
      route: '/manufacturer/newOutletAnalytics',
    },
  ];

  return (
    <BurgundyCanvas>
      <TopBar title="Pickle Outlet Sales" showBack avatarText="POS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={['rgba(217, 119, 6, 0.90)', 'rgba(180, 83, 9, 0.88)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroZone}
        >
          <Text style={styles.heroKicker}>MANUFACTURER RETAIL OUTLET HUB</Text>
          <Text style={styles.heroTitle}>Pickle Outlet Sales & Distribution</Text>
          <Text style={styles.heroSub}>
            Manage leftover finished inventory, create packet offers, process retailer requests, and track outlet orders.
          </Text>
        </LinearGradient>

        <SectionTitle title="Outlet Sales Workflows" />
        <View style={styles.grid}>
          {sections.map((sec) => (
            <Pressable
              key={sec.title}
              onPress={() => router.push(sec.route as any)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.iconWrap}>
                <Ionicons name={sec.icon} size={20} color={Burgundy.goldLight} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cardTitle}>{sec.title}</Text>
                <Text style={styles.cardSub}>{sec.sub}</Text>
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
  scroll: { paddingHorizontal: 16, paddingBottom: 100, gap: 12 },
  heroZone: {
    marginTop: 12,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9.5, letterSpacing: 1, color: Burgundy.creamSoft },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255,255,255,0.9)', lineHeight: 17 },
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
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: Burgundy.cream },
  cardSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
