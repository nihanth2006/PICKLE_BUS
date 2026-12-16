import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';
import { useAppStore } from '@/store/useAppStore';

interface MoreMenuItem {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub: string;
  route: string;
  testID?: string;
}

export default function ManufacturerMoreScreen() {
  const router = useRouter();
  const complaints = useAppStore((s) => s.manufacturerComplaints);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgName = manufacturerProfile?.companyName || 'Sri Lakshmi Foods';
  const orgOwner =
    manufacturerProfile?.contactPersonName ||
    manufacturerProfile?.fullName ||
    'K. Narayana';
  const orgCity = manufacturerProfile?.city || 'Jeedimetla, Hyderabad';
  const avatarInitials =
    orgName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const openComplaints = complaints.filter((c) => c.severity !== 'RESOLVED').length;

  const recipeAndToolsItems: MoreMenuItem[] = [
    {
      icon: 'journal-outline',
      title: 'Notebook Digitization (OCR)',
      sub: 'Scan handwritten production & sales registers to Excel/Supabase',
      route: '/manufacturer/tools/notebook-digitization',
      testID: 'more-notebook-digitization-btn',
    },
    {
      icon: 'analytics-outline',
      title: 'Demand Forecasting',
      sub: 'AI-backed pickle production projections with safety-stock buffers',
      route: '/manufacturer/demand-forecasting',
      testID: 'more-demand-forecasting-btn',
    },
    {
      icon: 'warning-outline',
      title: 'Taste Complaints Intelligence',
      sub: `${openComplaints} open customer sensory reports & batch investigations`,
      route: '/manufacturer/complaints',
      testID: 'more-taste-complaints-btn',
    },
    {
      icon: 'pricetag-outline',
      title: 'Taste Complaint Classification',
      sub: 'Categorize batch sensory feedback & spice/oil variance',
      route: '/manufacturer/taste-complaint-classification',
    },
    {
      icon: 'calculator-outline',
      title: 'Batch Cost Simulator',
      sub: 'Raw ingredient, labour, packaging overheads & margin calculator',
      route: '/manufacturer/tools/cost-simulator',
      testID: 'more-cost-simulator-btn',
    },
    {
      icon: 'book-outline',
      title: 'Recipe Management (56 Pickles)',
      sub: 'Browse approved master pickle recipes & ingredient specifications',
      route: '/manufacturer/newRecipeManagement',
      testID: 'more-recipe-management-btn',
    },
    {
      icon: 'git-branch-outline',
      title: 'Recipe Version History',
      sub: 'Audit historical recipe revisions & create new QA versions',
      route: '/manufacturer/newRecipeVersion',
      testID: 'more-recipe-version-btn',
    },
    {
      icon: 'shield-checkmark-outline',
      title: 'Batch Recipe Verification',
      sub: 'Complete mandatory pre-production recipe gate & verify batch',
      route: '/manufacturer/newBatchRecipeVerification',
      testID: 'more-batch-verification-btn',
    },
    {
      icon: 'checkmark-done-circle-outline',
      title: 'Verified Production Batches',
      sub: 'Inspect saved recipe-verified batch snapshots & cost logs',
      route: '/manufacturer/newVerifiedBatches',
    },
  ];

  const operationsItems: MoreMenuItem[] = [
    {
      icon: 'storefront-outline',
      title: 'Pickle Outlet Sales & Retail Hub',
      sub: 'Manage leftover stock, packet pricing, retail shops & shop orders',
      route: '/manufacturer/newPickleOutletSales',
    },
    {
      icon: 'document-text-outline',
      title: 'Purchase Orders & Supplier POs',
      sub: 'Review supplier fulfilled requests & track procurement lifecycle',
      route: '/manufacturer/newPurchaseOrders',
      testID: 'mfg-purchase-orders-btn',
    },
    {
      icon: 'car-outline',
      title: 'Live Delivery Tracking',
      sub: 'Watch real-time 5-step supplier dispatch & delivery progress',
      route: '/manufacturer/newDeliveries',
      testID: 'mfg-live-deliveries-btn',
    },
    {
      icon: 'receipt-outline',
      title: 'Customer Orders & Dispatch',
      sub: 'Confirm orders, sort by pickle or customer, dispatch & invoices',
      route: '/manufacturer/newCustomerOrders',
      testID: 'mfg-customer-orders-btn',
    },
    {
      icon: 'cart-outline',
      title: 'Open Requests & Supplier Responses',
      sub: 'Publish raw material requirements & review supplier quotes',
      route: '/manufacturer/newOpenRequests',
    },
    {
      icon: 'clipboard-outline',
      title: 'My Ingredient Requests',
      sub: 'Track submitted Supplier Hub enquiries & reservations',
      route: '/manufacturer/newMyIngredientRequests',
    },
    {
      icon: 'trending-up-outline',
      title: 'Monthly Sales & Production Planner',
      sub: 'Discover best-selling pickles & plan monthly production',
      route: '/manufacturer/newMonthlySalesPlanner',
    },
    {
      icon: 'swap-horizontal-outline',
      title: 'Out of Stock Management',
      sub: 'Control shop visibility & out-of-stock notifications',
      route: '/manufacturer/newOutStockManagement',
    },
  ];

  const reportsAndAccountItems: MoreMenuItem[] = [
    {
      icon: 'bar-chart-outline',
      title: 'Outlet Sales & Performance Reports',
      sub: 'View retail packet revenue, settlement history & stock reports',
      route: '/manufacturer/newOutletAnalytics',
    },
    ...(isAdmin
      ? [
          {
            icon: 'shield-checkmark-outline' as const,
            title: 'Admin Manufacturer Approvals',
            sub: 'Review pending registrations, FSSAI & KYC documents',
            route: '/manufacturer/admin-approvals',
          },
          {
            icon: 'restaurant-outline' as const,
            title: 'Taste Attribute Approvals',
            sub: 'Review manufacturer-submitted product characteristics',
            route: '/manufacturer/taste-approvals',
          },
        ]
      : []),
    {
      icon: 'checkmark-circle-outline',
      title: 'Onboarding & Verification Status',
      sub: `Status: ${manufacturerProfile?.status ?? 'Approved'} · Documents & audit timeline`,
      route: '/manufacturer/onboarding-status',
    },
    {
      icon: 'business-outline',
      title: 'Manufacturer Profile',
      sub: `${orgName} · FSSAI & GSTIN`,
      route: '/manufacturer/profile',
    },
    {
      icon: 'settings-outline',
      title: 'Plant Settings & Audit Logs',
      sub: 'Team permissions, tolerances & audit trail',
      route: '/manufacturer/settings',
    },
  ];

  const renderGroup = (items: MoreMenuItem[]) => (
    <View style={styles.menu}>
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
            <Ionicons
              name={item.icon}
              size={18}
              color={ManufacturerDesignTokens.forestGreen}
            />
          </View>
          <View style={styles.copy}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.rowSub}>{item.sub}</Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={16}
            color={ManufacturerDesignTokens.forestGreen}
          />
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={styles.root} testID="manufacturer-more-screen">
      <TopBar title="Recipes, Tools & Account" avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={() => router.push('/manufacturer/profile')}
          style={({ pressed }) => [styles.orgCard, pressed && styles.pressed]}
        >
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

        <Text style={styles.sectionTitle}>Recipes, Forecasting & Quality Tools</Text>
        {renderGroup(recipeAndToolsItems)}

        <Text style={styles.sectionTitle}>Procurement, Orders & Outlets</Text>
        {renderGroup(operationsItems)}

        <Text style={styles.sectionTitle}>Reports, Governance & Profile</Text>
        {renderGroup(reportsAndAccountItems)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 118,
    gap: 10,
  },
  orgCard: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(6, 77, 32, 0.16)' } as any,
      default: { elevation: 3 },
    }),
  },
  pressed: { opacity: 0.92 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: ManufacturerDesignTokens.forestDarkAccent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
  },
  avatarText: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.goldBright,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgName: { fontFamily: Fonts.serif, fontSize: 18.5, color: '#FFFFFF' },
  orgMeta: { fontFamily: Fonts.sans, fontSize: 11.5, color: 'rgba(255,255,255,0.88)' },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: ManufacturerDesignTokens.deepGreen,
    marginTop: 8,
    marginBottom: 2,
    paddingHorizontal: 2,
  },
  menu: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.4,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: Radii.lg,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(6, 77, 32, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12.5,
    borderBottomWidth: 1,
    borderBottomColor: '#EFE6CF',
  },
  rowLast: { borderBottomWidth: 0 },
  pressedRow: { backgroundColor: ManufacturerDesignTokens.warmCreamBg },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  rowTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: ManufacturerDesignTokens.deepGreen,
  },
  rowSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: ManufacturerDesignTokens.mutedText,
    lineHeight: 15,
  },
});
