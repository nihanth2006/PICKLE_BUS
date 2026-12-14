import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerMoreScreen() {
  const router = useRouter();
  const complaints = useAppStore((s) => s.manufacturerComplaints);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgName = manufacturerProfile?.companyName || 'Sri Lakshmi Foods';
  const orgOwner = manufacturerProfile?.contactPersonName || manufacturerProfile?.fullName || 'K. Narayana';
  const orgCity = manufacturerProfile?.city || 'Jeedimetla, Hyderabad';
  const avatarInitials =
    orgName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const openComplaints = complaints.filter((c) => c.severity !== 'RESOLVED').length;

  const modules = [
    {
      icon: 'storefront-outline' as const,
      title: 'Pickle Outlet Sales & Retail Hub',
      sub: 'Manage leftover stock, packet pricing, retail shops, incoming shop requests & orders',
      route: '/manufacturer/newPickleOutletSales',
    },
    {
      icon: 'document-text-outline' as const,
      title: 'Manage Purchase Orders & Supplier POs',
      sub: 'Review supplier fulfilled requests & track 8-stage lifecycle',
      route: '/manufacturer/newPurchaseOrders',
      testID: 'mfg-purchase-orders-btn',
    },
    {
      icon: 'receipt-outline' as const,
      title: 'Customer Orders & Dispatch',
      sub: 'Confirm orders, sort by pickle or customer, dispatch & download invoices',
      route: '/manufacturer/newCustomerOrders',
      testID: 'mfg-customer-orders-btn',
    },
    {
      icon: 'storefront-outline' as const,
      title: 'Supplier Hub Marketplace',
      sub: 'Browse supplier raw ingredients across godowns, filter by City & State, and request stock',
      route: '/manufacturer/newSupplierHub',
    },
    {
      icon: 'clipboard-outline' as const,
      title: 'My Ingredient Requests',
      sub: 'Track submitted Supplier Hub enquiries, stock reservations & private vendor chats',
      route: '/manufacturer/newMyIngredientRequests',
    },
    {
      icon: 'cart-outline' as const,
      title: 'Open requests & supplier responses',
      sub: 'Publish raw material procurement requirements & review supplier responses',
      route: '/manufacturer/newOpenRequests',
    },
    {
      icon: 'trending-up-outline' as const,
      title: 'Monthly sales & production planner',
      sub: 'Discover best-selling pickles and month-wise manufacturing recommendations',
      route: '/manufacturer/newMonthlySalesPlanner',
    },
    {
      icon: 'warning-outline' as const,
      title: 'Taste complaints intelligence',
      sub: `${openComplaints} open customer sensory reports & investigations`,
      route: '/manufacturer/complaints',
    },
    {
      icon: 'calculator-outline' as const,
      title: 'Batch cost simulator',
      sub: 'Raw ingredient, labour, packaging overheads & margin calculator',
      route: '/manufacturer/tools/cost-simulator',
    },
  ];

  const accountItems = [
    ...(isAdmin
      ? [
          {
            icon: 'shield-checkmark-outline' as const,
            title: 'Admin manufacturer approvals',
            sub: 'Review pending registrations, FSSAI & KYC documents',
            route: '/manufacturer/admin-approvals',
          },
          {
            icon: 'restaurant-outline' as const,
            title: 'Taste attribute approvals',
            sub: 'Review manufacturer-submitted product characteristics',
            route: '/manufacturer/taste-approvals',
          },
        ]
      : []),
    {
      icon: 'checkmark-circle-outline' as const,
      title: 'Onboarding & verification status',
      sub: `Status: ${manufacturerProfile?.status ?? 'Approved'} · Documents & audit timeline`,
      route: '/manufacturer/onboarding-status',
    },
    {
      icon: 'business-outline' as const,
      title: 'Manufacturer profile',
      sub: `${orgName} · FSSAI & GSTIN`,
      route: '/manufacturer/profile',
    },
    {
      icon: 'settings-outline' as const,
      title: 'Plant settings & audit logs',
      sub: 'Team permissions, tolerances & audit trail',
      route: '/manufacturer/settings',
    },
  ];

  const renderGroup = (
    items: {
      icon: keyof typeof Ionicons.glyphMap;
      title: string;
      sub: string;
      route: string;
      testID?: string;
    }[]
  ) => (
    <View style={styles.menu}>
      <FrostedBackdrop />
      {items.map((item, idx) => (
        <Pressable
          key={item.title}
          testID={item.testID}
          onPress={() => router.push(item.route as any)}
          style={({ pressed }) => [
            styles.row,
            idx === items.length - 1 && styles.rowLast,
            pressed && styles.pressedRow,
          ]}
        >
          <View style={styles.iconBox}>
            <Ionicons name={item.icon} size={18} color={Burgundy.goldLight} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.rowSub}>{item.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={Burgundy.creamMuted} />
        </Pressable>
      ))}
    </View>
  );

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Manufacturer Modules & Account" avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={() => router.push('/manufacturer/profile')}
          style={({ pressed }) => [styles.orgCard, pressed && styles.pressed]}
        >
          <FrostedBackdrop variant="elevated" intensity={28} />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarInitials}</Text>
          </View>
          <View style={styles.orgCopy}>
            <Text style={styles.orgName}>{orgName}</Text>
            <Text style={styles.orgMeta}>
              {orgOwner} · {orgCity}
            </Text>
          </View>
          <StatusBadge
            label={isAdmin ? 'ADMIN' : manufacturerProfile?.status?.toUpperCase() || 'APPROVED'}
            tone="green"
          />
        </Pressable>

        <SectionTitle title="Manufacturer modules & recipes" />
        {renderGroup(modules)}

        <SectionTitle title="Governance & account" />
        {renderGroup(accountItems)}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 116 },
  orgCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...Shadows.card,
    ...WebGlassStyle.elevated(Radii.lg),
  },
  pressed: { opacity: 0.9 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Burgundy.chilliRed,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  avatarText: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  orgCopy: { flex: 1, gap: 2 },
  orgName: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  orgMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  menu: {
    position: 'relative',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    overflow: 'hidden',
    ...WebGlassStyle.card(Radii.lg),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0 },
  pressedRow: { backgroundColor: Burgundy.creamSubtle },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  rowSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
