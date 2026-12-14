import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette, Fonts, Radii, Shadows, ZoneGradients } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { NewManufacturerAnalyticsDashboard } from '@/components/manufacturer/newManufacturerAnalyticsDashboard';
import { useAppStore } from '@/store/useAppStore';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

export default function ManufacturerDashboardScreen() {
  const router = useRouter();
  const [focusTick, setFocusTick] = useState(0);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  useRootBackProtection('Manufacturer');

  useFocusEffect(
    useCallback(() => {
      setFocusTick((prev) => prev + 1);
    }, [])
  );

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgTitle = manufacturerProfile?.companyName || 'Sri Lakshmi Foods & Hemavathi Stores';
  const orgCity = manufacturerProfile?.city || 'Jeedimetla Plant';
  const orgFssai = manufacturerProfile?.fssaiNumber || '13624012000481';
  const avatarInitials = orgTitle
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'SL';

  const eightWorkflowFeatures = [
    {
      title: '1. Supplier Request',
      sub: 'Browse suppliers, compare raw material prices & grades, and submit procurement enquiries for materials like Guntur Mirchi.',
      icon: 'storefront-outline' as const,
      route: '/manufacturer/newSupplierHub',
      badge: 'Step 1',
    },
    {
      title: '2. Material Receiving',
      sub: 'Inspect physical deliveries against confirmed Purchase Orders. Record delivered, good, and damaged quantities.',
      icon: 'checkmark-circle-outline' as const,
      route: '/manufacturer/newMaterialReceiving',
      badge: 'Step 2',
    },
    {
      title: '3. Raw Material Stock',
      sub: 'Track available usable raw material stock in the dry store with permanent transaction ledger traceability.',
      icon: 'layers-outline' as const,
      route: '/manufacturer/newRawMaterialInventory',
      badge: 'Step 3',
    },
    {
      title: '4. Select Pickle Recipe',
      sub: 'Choose from the 56 approved master pickle recipes and verify ingredient availability instantly.',
      icon: 'book-outline' as const,
      route: '/manufacturer/newRecipeManagement',
      badge: 'Step 4',
    },
    {
      title: '5. Production & Verification',
      sub: 'Run pre-production verification, reserve stock transactionally, and record actual pickle output quantity.',
      icon: 'flask-outline' as const,
      route: '/manufacturer/newProductionManagement',
      badge: 'Step 5',
    },
    {
      title: '6. Preservation & Maturation',
      sub: 'Preserve prepared pickle batches in traditional oil seal maturation vats under product-specific rules.',
      icon: 'time-outline' as const,
      route: '/manufacturer/newPreservationManagement',
      badge: 'Step 6',
    },
    {
      title: '7. Quality Check & Finished Stock',
      sub: 'Perform quality inspection, record approved quantities, and release finished stock via FIFO.',
      icon: 'shield-checkmark-outline' as const,
      route: '/manufacturer/newQualityFinishedStock',
      badge: 'Step 7',
    },
    {
      title: '8. Customer Explore Stock Update',
      sub: 'Finished quality-approved stock automatically synchronizes with the existing customer explore catalog.',
      icon: 'basket-outline' as const,
      route: '/manufacturer/newCustomerExploreStock',
      badge: 'Step 8',
    },
  ];

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* TOP SECTION — EMERALD GREEN (#10B981): Plant Identity & Governance */}
        <LinearGradient
          colors={['rgba(16, 185, 129, 0.90)', 'rgba(5, 150, 105, 0.88)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.emeraldZone}
          testID="manufacturer-home-emerald-zone"
        >
          <View style={styles.orgHeader}>
            <View style={styles.orgCopy}>
              <Text style={styles.orgTitle}>{orgTitle}</Text>
              <Text style={styles.orgSub}>
                {orgCity} · FSSAI {orgFssai}
              </Text>
            </View>
            <StatusBadge
              label={isAdmin ? 'ADMIN' : manufacturerProfile?.status?.toUpperCase() || 'APPROVED'}
              tone="green"
            />
          </View>

          {isAdmin && (
            <Pressable
              onPress={() => router.push('/manufacturer/admin-approvals')}
              style={({ pressed }) => [styles.adminBanner, pressed && styles.pressed]}
            >
              <View style={styles.adminIconWrap}>
                <Ionicons name="shield-checkmark" size={19} color={BrandPalette.emeraldDeep} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.adminBannerTitle}>Admin Manufacturer Approvals</Text>
                <Text style={styles.adminBannerSub}>Review pending registrations & FSSAI documents</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={BrandPalette.emeraldDeep} />
            </Pressable>
          )}
        </LinearGradient>

        {/* MIDDLE SECTION — BLUE (#2563EB): Live Analytics, Stock Controls & Orders */}
        <LinearGradient
          colors={['rgba(239, 246, 255, 0.72)', 'rgba(219, 234, 254, 0.64)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.blueZone}
          testID="manufacturer-home-blue-zone"
        >
          <NewManufacturerAnalyticsDashboard refreshToken={focusTick} />

          <View style={styles.outStockBanner}>
            <View style={styles.outStockHeaderRow}>
              <View style={styles.outStockIconWrap}>
                <Ionicons name="alert-circle" size={22} color={BrandPalette.warning} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.outStockKicker}>SHOP AVAILABILITY CONTROL</Text>
                <Text style={styles.outStockTitle}>OUT OF STOCK MANAGEMENT</Text>
                <Text style={styles.outStockSub}>
                  Manage pickle availability in your customer shop. Mark products Out of Stock or Available.
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => router.push('/manufacturer/newOutStockManagement')}
              testID="mfg-manage-stock-status-btn"
              accessibilityRole="button"
              style={({ pressed }) => [styles.manageStockBtn, pressed && styles.pressed]}
            >
              <Ionicons name="swap-horizontal-outline" size={16} color={BrandPalette.white} />
              <Text style={styles.manageStockBtnText}>MANAGE STOCK STATUS</Text>
              <Ionicons name="arrow-forward" size={16} color={BrandPalette.white} />
            </Pressable>
          </View>
        </LinearGradient>

        {/* BOTTOM SECTION — PURPLE (#7C3AED): 8-Step Manufacturer Production Workflow */}
        <LinearGradient
          colors={['rgba(245, 243, 255, 0.72)', 'rgba(237, 233, 254, 0.64)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.purpleZone}
          testID="manufacturer-home-purple-zone"
        >
          <View style={styles.heroCard}>
            <Text style={styles.heroKicker}>MANUFACTURER BUSINESS WORKFLOW</Text>
            <Text style={styles.heroTitle}>End-to-End Pickle Production System</Text>
            <Text style={styles.heroSub}>
              Follow the 8 simple steps below from raw material procurement to finished customer stock release.
            </Text>
          </View>

          <SectionTitle title="8-Step Manufacturer Workflow" />
          <View style={styles.featureGrid}>
            {eightWorkflowFeatures.map((f) => (
              <Pressable
                key={f.title}
                onPress={() => router.push(f.route as any)}
                style={({ pressed }) => [styles.featureCard, pressed && styles.pressed]}
              >
                <View style={styles.featureTop}>
                  <View style={styles.iconBox}>
                    <Ionicons name={f.icon} size={20} color={BrandPalette.purple} />
                  </View>
                  <StatusBadge label={f.badge} tone="purple" />
                </View>
                <Text style={styles.featureTitle}>{f.title}</Text>
                <Text style={styles.featureSub}>{f.sub}</Text>
                <View style={styles.featureAction}>
                  <Text style={styles.actionText}>Open module →</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </LinearGradient>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingBottom: 116,
  },
  emeraldZone: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    ...Shadows.card,
  },
  blueZone: {
    marginHorizontal: 12,
    marginTop: 14,
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.28)',
    ...Shadows.card,
  },
  purpleZone: {
    marginHorizontal: 12,
    marginTop: 14,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(124, 58, 237, 0.28)',
    ...Shadows.card,
  },
  orgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.white },
  orgSub: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 255, 255, 0.9)' },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: BrandPalette.white,
    borderRadius: 16,
    padding: 13,
    marginTop: 12,
    ...Shadows.card,
  },
  adminIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: BrandPalette.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminBannerTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.darkText },
  adminBannerSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  outStockBanner: {
    gap: 12,
    backgroundColor: BrandPalette.warmCream,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 20,
    padding: 15,
    ...Shadows.card,
  },
  outStockHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  outStockIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outStockKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: BrandPalette.warning },
  outStockTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.darkText },
  outStockSub: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: BrandPalette.textSecondary },
  manageStockBtn: {
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    ...Shadows.card,
  },
  manageStockBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: 0.5,
    color: BrandPalette.white,
  },
  heroCard: {
    backgroundColor: 'rgba(109, 40, 217, 0.90)',
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(221, 214, 254, 0.45)',
    marginBottom: 6,
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: BrandPalette.warmCream },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 21, color: BrandPalette.white },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 255, 255, 0.92)', lineHeight: 18 },
  featureGrid: { gap: 10 },
  featureCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: BrandPalette.borderPurple,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 7,
    ...Shadows.card,
  },
  featureTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.purpleSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureTitle: { fontFamily: Fonts.serif, fontSize: 17, color: BrandPalette.darkText },
  featureSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 17 },
  featureAction: {
    borderTopWidth: 1,
    borderTopColor: BrandPalette.border,
    paddingTop: 8,
    marginTop: 4,
  },
  actionText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.purple },
  pressed: { opacity: 0.9 },
});
