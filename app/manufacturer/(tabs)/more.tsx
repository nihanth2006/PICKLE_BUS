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
  const conversations = useAppStore((s) => s.conversations);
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

  const unreadChats = conversations
    .filter((c) => c.roleContext === 'manufacturer')
    .reduce((sum, c) => sum + c.unreadCount, 0);
  const openComplaints = complaints.filter((c) => c.severity !== 'RESOLVED').length;

  const opsItems: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    sub: string;
    route: string;
  }[] = [
    {
      icon: 'trending-up-outline',
      title: 'Demand forecasting & batch plan',
      sub: '2-month statistical forecast from approved ledgers & shop orders',
      route: '/manufacturer/demand-forecasting',
    },
    {
      icon: 'cube-outline',
      title: 'Slow-moving stock & redistribution',
      sub: 'Surplus inventory ageing, packet calculator & small shop offers',
      route: '/manufacturer/slow-moving-stock',
    },
    {
      icon: 'pricetags-outline',
      title: 'Manufacturer product catalog',
      sub: 'Manage approved pickle SKUs, jar sizes & pricing',
      route: '/manufacturer/products',
    },
    {
      icon: 'chatbubble-ellipses-outline',
      title: 'Supplier messages',
      sub: `${unreadChats} unread FPO messages`,
      route: '/shared/conversations',
    },
    {
      icon: 'cart-outline',
      title: 'Procurement hub',
      sub: 'Raw ingredient RFQs & reorder triggers',
      route: '/manufacturer/procurement',
    },
    {
      icon: 'storefront-outline',
      title: 'Supplier Marketplace',
      sub: 'Browse live FPO raw materials, compare & order',
      route: '/manufacturer/supplier-marketplace',
    },
    {
      icon: 'git-compare-outline',
      title: 'Quotation comparison',
      sub: 'Weighted FPO scoring & ranking',
      route: '/manufacturer/quotation-comparison',
    },
    {
      icon: 'clipboard-outline',
      title: 'Purchase orders',
      sub: 'Track active & received raw deliveries',
      route: '/manufacturer/purchase-orders',
    },
    {
      icon: 'sparkles-outline',
      title: 'Taste Complaint Classification',
      sub: 'Sensory feedback intelligence & batch investigations',
      route: '/manufacturer/taste-complaint-classification',
    },
    {
      icon: 'warning-outline',
      title: 'Complaints & batch links',
      sub: `${openComplaints} open customer reports`,
      route: '/manufacturer/complaints',
    },
  ];

  const toolItems: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    sub: string;
    route: string;
  }[] = [
    {
      icon: 'camera-outline',
      title: 'Packaging seal inspection',
      sub: 'Simulated visual check + QA disposition',
      route: '/manufacturer/tools/packaging-inspection',
    },
    {
      icon: 'scan-outline',
      title: 'Supplier invoice OCR',
      sub: 'Extract line items & duplicate check',
      route: '/manufacturer/tools/invoice-ocr',
    },
    {
      icon: 'calculator-outline',
      title: 'Recipe cost simulator',
      sub: 'Batch cost, per-jar & gross margin',
      route: '/manufacturer/tools/cost-simulator',
    },
    {
      icon: 'journal-outline',
      title: 'Notebook digitization',
      sub: 'Gemini Vision OCR & Excel ledger export',
      route: '/manufacturer/notebook-digitization',
    },
  ];

  const accountItems: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    sub: string;
    route: string;
  }[] = [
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
      icon: 'business-outline',
      title: 'Manufacturer profile',
      sub: `${orgName} · FSSAI & GSTIN`,
      route: '/manufacturer/profile',
    },
    {
      icon: 'settings-outline',
      title: 'Plant settings & audit logs',
      sub: 'Team permissions, tolerances & audit trail',
      route: '/manufacturer/settings',
    },
    {
      icon: 'notifications-outline',
      title: 'Notifications',
      sub: 'Batch QA, stock & supplier updates',
      route: '/shared/notifications',
    },
  ];

  const renderGroup = (
    items: {
      icon: keyof typeof Ionicons.glyphMap;
      title: string;
      sub: string;
      route: string;
    }[]
  ) => (
    <View style={styles.menu}>
      <FrostedBackdrop />
      {items.map((item, idx) => (
        <Pressable
          key={item.title}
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
      <TopBar title="Operations & Tools" avatarText={avatarInitials} />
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
            label={isAdmin ? 'ADMIN' : manufacturerProfile?.status?.toUpperCase() || 'OWNER'}
            tone="green"
          />
        </Pressable>

        <SectionTitle title="Supply & quality" />
        {renderGroup(opsItems)}

        <SectionTitle title="Smart plant tools (Demo)" />
        {renderGroup(toolItems)}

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
