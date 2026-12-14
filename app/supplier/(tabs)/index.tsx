import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BrandPalette, Fonts, Radii, Shadows } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { isListingActiveAndUnexpired } from '@/services/fpoRankingEngine';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const quotations = useAppStore((s) => s.quotations);
  const orders = useAppStore((s) => s.supplierOrders);
  const shipments = useAppStore((s) => s.shipments);
  const invoices = useAppStore((s) => s.invoices);
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const customerUser = useAppStore((s) => s.customerUser);
  const myFpoListings = useAppStore((s) => s.myFpoListings);
  const incomingRequests = useAppStore((s) => s.incomingRequests);
  const fpoQuotes = useAppStore((s) => s.fpoQuotes);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);

  useRootBackProtection('Supplier');

  useEffect(() => {
    loadMarketplaceData();
  }, [loadMarketplaceData, customerUser?.id]);

  const orgName = supplierProfile?.orgName || customerUser?.fullName || 'Registered FPO';
  const locationParts = [
    supplierProfile?.city || supplierProfile?.district,
    supplierProfile?.state,
  ].filter(Boolean);
  const locationText =
    locationParts.length > 0 ? locationParts.join(', ') : 'Chittoor, Andhra Pradesh';
  const regNo = supplierProfile?.fssaiOrRegNo || supplierProfile?.id?.slice(0, 10)?.toUpperCase() || 'FPO-REG';
  const verificationStatus = supplierProfile?.verificationStatus ?? 'Pending';
  const isVerified = verificationStatus === 'Verified';
  const avatarInitials =
    orgName
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'FP';

  const activeListings = myFpoListings.filter(isListingActiveAndUnexpired);
  const soonExpiringCount = activeListings.filter((l) => {
    const msLeft = new Date(l.expiresAt).getTime() - Date.now();
    return msLeft >= 0 && msLeft <= 5 * 24 * 60 * 60 * 1000;
  }).length;

  const newIncomingCount = incomingRequests.filter(
    (r) => r.status === 'NEW' || r.status === 'VIEWED'
  ).length;
  const openSupplyInquiries = fpoQuotes.filter(
    (q) => q.status === 'REQUESTED' || q.status === 'NEGOTIATING'
  ).length;
  const latestIncoming = incomingRequests[0];

  const pendingQuotes = quotations.filter((q) => q.status === 'NEW').length + openSupplyInquiries;
  const newOrders = orders.filter((o) => o.status === 'NEW').length;
  const activeOrders = orders.filter((o) => o.status !== 'COMPLETED').length;
  const pendingInvoicesTotal = invoices
    .filter((i) => i.status !== 'Paid')
    .reduce((sum, i) => sum + i.amount, 0);

  return (
    <BurgundyCanvas>
      <TopBar avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* TOP SECTION — EMERALD GREEN (#10B981): Organization & Revenue Overview */}
        <LinearGradient
          colors={['rgba(16, 185, 129, 0.90)', 'rgba(5, 150, 105, 0.88)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.emeraldZone}
          testID="supplier-home-emerald-zone"
        >
          <View style={styles.orgHeader}>
            <View style={styles.orgCopy}>
              <Text style={styles.orgTitle} numberOfLines={1}>
                {orgName}
              </Text>
              <Text style={styles.orgSub} numberOfLines={1}>
                {locationText} · {regNo}
              </Text>
            </View>
            <StatusBadge
              label={verificationStatus.toUpperCase()}
              tone={
                isVerified
                  ? 'green'
                  : verificationStatus === 'Rejected'
                  ? 'red'
                  : 'amber'
              }
            />
          </View>

          {!isVerified && (
            <Pressable
              onPress={() => router.push('/supplier/profile')}
              style={({ pressed }) => [styles.verifyNotice, pressed && styles.pressed]}
            >
              <Ionicons name="shield-half-outline" size={18} color={BrandPalette.emeraldDeep} />
              <View style={{ flex: 1 }}>
                <Text style={styles.verifyTitle}>
                  FPO Verification: {verificationStatus}
                </Text>
                <Text style={styles.verifyBody}>
                  You can publish raw material listings and negotiate quotes now. Direct Purchase Orders unlock once KYC verification is approved.
                </Text>
              </View>
            </Pressable>
          )}

          {/* Revenue Hero Card */}
          <Pressable
            onPress={() => router.push('/supplier/analytics')}
            style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
          >
            <View style={styles.heroLeft}>
              <Text style={styles.heroKicker}>SUPPLIER MARKETPLACE OVERVIEW</Text>
              <Text style={styles.heroValue}>₹4.82L</Text>
              <Text style={styles.heroTrend}>
                {activeListings.length} live listing{activeListings.length === 1 ? '' : 's'} ·{' '}
                {incomingRequests.length} matched request{incomingRequests.length === 1 ? '' : 's'}
              </Text>
            </View>
            <View style={styles.ringWrap}>
              <View style={styles.ringCircle}>
                <Text style={styles.ringPct}>94%</Text>
                <Text style={styles.ringLbl}>On-time</Text>
              </View>
            </View>
          </Pressable>
        </LinearGradient>

        {/* MIDDLE SECTION — BLUE (#2563EB): Supplier Hub, Marketplace & Alerts */}
        <LinearGradient
          colors={['rgba(239, 246, 255, 0.72)', 'rgba(219, 234, 254, 0.64)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.blueZone}
          testID="supplier-home-blue-zone"
        >
          <SectionTitle title="Supplier Hub & Marketplace" />

          <View style={[styles.mktCard, { borderColor: BrandPalette.emerald }]}>
            <View style={styles.mktCardTop}>
              <View style={[styles.mktIconWrap, { backgroundColor: BrandPalette.emeraldSoft }]}>
                <Ionicons name="storefront-outline" size={20} color={BrandPalette.emeraldDeep} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mktTitle}>Supplier Hub & Multi-Godown Stock</Text>
                <Text style={styles.mktSub}>
                  Manage raw ingredients, physical godowns (City & State), stock reservations & enquiries
                </Text>
              </View>
              <StatusBadge label="HUB LIVE" tone="green" />
            </View>
            <View style={styles.mktBtnsRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Open Supplier Hub"
                  compact
                  leftIcon={<Ionicons name="grid-outline" size={16} color={BrandPalette.white} />}
                  onPress={() => router.push('/supplier/newSupplierHubDashboard')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="+ Add Ingredient"
                  variant="secondary"
                  compact
                  leftIcon={<Ionicons name="add-circle-outline" size={16} color={BrandPalette.blueDark} />}
                  onPress={() => router.push('/supplier/newAddIngredient')}
                />
              </View>
            </View>
            <View style={styles.mktBtnsRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title="My Godowns"
                  variant="ghost"
                  compact
                  leftIcon={<Ionicons name="business-outline" size={15} color={BrandPalette.darkText} />}
                  onPress={() => router.push('/supplier/newGodowns')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Business Chat Inbox"
                  variant="chilli"
                  compact
                  leftIcon={<Ionicons name="chatbubbles-outline" size={15} color={BrandPalette.white} />}
                  onPress={() => router.push('/supplier/newSupplierChatInbox')}
                />
              </View>
            </View>
          </View>

          <View style={styles.mktCard}>
            <View style={styles.mktCardTop}>
              <View style={[styles.mktIconWrap, { backgroundColor: BrandPalette.blueSoft }]}>
                <Ionicons name="megaphone-outline" size={20} color={BrandPalette.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mktTitle}>Publish Raw Materials</Text>
                <Text style={styles.mktSub}>
                  {activeListings.length > 0
                    ? `${activeListings.length} active offer${activeListings.length === 1 ? '' : 's'} visible to buyers${soonExpiringCount > 0 ? ` · ${soonExpiringCount} expiring soon` : ''}`
                    : 'List harvest stock, price, photos & COA certificates to auto-notify matching buyers'}
                </Text>
              </View>
              <StatusBadge
                label={`${activeListings.length} LIVE`}
                tone={activeListings.length > 0 ? 'green' : 'grey'}
              />
            </View>
            <View style={styles.mktBtnsRow}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Publish New Raw Material"
                  compact
                  leftIcon={<Ionicons name="add-circle-outline" size={16} color={BrandPalette.white} />}
                  onPress={() => router.push('/supplier/publish-raw-material')}
                />
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => router.push('/supplier/incoming-requests')}
            style={({ pressed }) => [styles.mktCard, pressed && styles.pressed]}
          >
            <View style={styles.mktCardTop}>
              <View style={[styles.mktIconWrap, { backgroundColor: BrandPalette.purpleSoft }]}>
                <Ionicons name="git-compare-outline" size={20} color={BrandPalette.purple} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mktTitle}>Incoming Manufacturer Requests</Text>
                <Text style={styles.mktSub}>
                  {incomingRequests.length > 0 || openSupplyInquiries > 0
                    ? `${newIncomingCount} new matched request${newIncomingCount === 1 ? '' : 's'} · ${openSupplyInquiries} buyer supply inquir${openSupplyInquiries === 1 ? 'y' : 'ies'}`
                    : 'Matched buyer requirements & quote invitations will appear here automatically'}
                </Text>
              </View>
              <StatusBadge
                label={`${newIncomingCount + openSupplyInquiries} NEW`}
                tone={newIncomingCount + openSupplyInquiries > 0 ? 'amber' : 'grey'}
              />
            </View>

            {latestIncoming && (
              <View style={styles.latestReqPreview}>
                <View style={styles.latestReqTop}>
                  <Text style={styles.latestReqTitle} numberOfLines={1}>
                    {latestIncoming.manufacturerName} · {latestIncoming.rawMaterial}
                  </Text>
                  <Text style={styles.latestReqScore}>Score {latestIncoming.matchScore}/100</Text>
                </View>
                <Text style={styles.latestReqMeta} numberOfLines={1}>
                  {formatWeight(latestIncoming.requiredQuantity, latestIncoming.unit)} · Budget ≤{' '}
                  {formatINR(latestIncoming.maxPricePerUnit)}/{latestIncoming.unit} · By{' '}
                  {latestIncoming.requiredDeliveryDate}
                </Text>
              </View>
            )}

            <View style={styles.mktLinkFooter}>
              <Text style={styles.mktLinkText}>Open Incoming Requests & Submit Quotations</Text>
              <Ionicons name="chevron-forward" size={16} color={BrandPalette.blue} />
            </View>
          </Pressable>

          {/* Needs Your Attention */}
          <View style={styles.attentionCard}>
            <View style={styles.attentionHead}>
              <Ionicons name="alert-circle" size={18} color={BrandPalette.warning} />
              <Text style={styles.attentionTitle}>Needs your attention</Text>
            </View>
            <Pressable
              onPress={() => router.push('/supplier/incoming-requests')}
              style={styles.attentionRow}
            >
              <Text style={styles.attentionText}>
                {newIncomingCount + openSupplyInquiries} incoming procurement request{newIncomingCount + openSupplyInquiries === 1 ? '' : 's'} awaiting quote/response
              </Text>
              <Ionicons name="chevron-forward" size={15} color={BrandPalette.blue} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/(tabs)/orders')}
              style={[styles.attentionRow, styles.attentionRowLast]}
            >
              <Text style={styles.attentionText}>
                {newOrders} new purchase order awaiting confirmation
              </Text>
              <Ionicons name="chevron-forward" size={15} color={BrandPalette.blue} />
            </Pressable>
          </View>
        </LinearGradient>

        {/* BOTTOM SECTION — PURPLE (#7C3AED): Quick Actions, KPIs, Deliveries & Stock Watch */}
        <LinearGradient
          colors={['rgba(245, 243, 255, 0.72)', 'rgba(237, 233, 254, 0.64)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.purpleZone}
          testID="supplier-home-purple-zone"
        >
          <SectionTitle title="Quick actions" />
          <View style={styles.quickGrid}>
            {[
              {
                icon: 'storefront-outline' as const,
                label: 'Supplier Hub',
                sub: 'Stock, godowns & enquiries',
                route: '/supplier/newSupplierHubDashboard',
              },
              {
                icon: 'add-circle-outline' as const,
                label: 'Add Ingredient',
                sub: 'Publish with City & State',
                route: '/supplier/newAddIngredient',
              },
              {
                icon: 'business-outline' as const,
                label: 'My Godowns',
                sub: 'Physical warehouses',
                route: '/supplier/newGodowns',
              },
              {
                icon: 'chatbubbles-outline' as const,
                label: 'Business Chat',
                sub: 'Private buyer threads',
                route: '/supplier/newSupplierChatInbox',
              },
            ].map((act) => (
              <Pressable
                key={act.label}
                onPress={() => router.push(act.route as any)}
                style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
              >
                <View style={styles.quickIcon}>
                  <Ionicons name={act.icon} size={20} color={BrandPalette.purple} />
                </View>
                <Text style={styles.quickLabel}>{act.label}</Text>
                <Text style={styles.quickSub}>{act.sub}</Text>
              </Pressable>
            ))}
          </View>

          <SectionTitle
            title="Business overview"
            actionLabel="Analytics"
            onActionPress={() => router.push('/supplier/analytics')}
          />
          <View style={styles.kpiGrid}>
            <Pressable
              onPress={() => router.push('/supplier/publish-raw-material')}
              style={({ pressed }) => [styles.kpiCard, pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>LIVE OFFERS</Text>
              <Text style={styles.kpiValue}>{activeListings.length}</Text>
              <Text style={styles.kpiSub}>
                {soonExpiringCount > 0 ? `${soonExpiringCount} expiring soon` : 'Published offers'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/(tabs)/orders')}
              style={({ pressed }) => [styles.kpiCard, pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>ACTIVE ORDERS</Text>
              <Text style={styles.kpiValue}>{activeOrders}</Text>
              <Text style={styles.kpiSub}>{newOrders} awaiting confirm</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/quotations')}
              style={({ pressed }) => [styles.kpiCard, pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>OPEN QUOTES</Text>
              <Text style={styles.kpiValue}>{pendingQuotes}</Text>
              <Text style={styles.kpiSub}>RFQs & inquiries</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/quality')}
              style={({ pressed }) => [styles.kpiCard, pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>QA PASS RATE</Text>
              <Text style={styles.kpiValue}>98.2%</Text>
              <Text style={styles.kpiSub}>{locationText}</Text>
            </Pressable>
          </View>

          <SectionTitle
            title="Upcoming deliveries"
            actionLabel="Track all"
            onActionPress={() => router.push('/supplier/(tabs)/deliveries')}
          />
          {shipments.slice(0, 2).map((shp) => (
            <Pressable
              key={shp.id}
              onPress={() => router.push('/supplier/(tabs)/deliveries')}
              style={({ pressed }) => [styles.listCard, pressed && styles.pressed]}
            >
              <View style={styles.listTop}>
                <Text style={styles.listId}>{shp.id} · {shp.orderId}</Text>
                <StatusBadge
                  label={shp.status}
                  tone={shp.status === 'DELIVERED' ? 'green' : 'blue'}
                />
              </View>
              <Text style={styles.listTitle}>{shp.buyerName}</Text>
              <Text style={styles.listMeta}>
                {shp.ingredientSummary} · ETA {shp.expectedDate} · Vehicle {shp.vehicleRef}
              </Text>
            </Pressable>
          ))}
        </LinearGradient>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingBottom: 116,
  },
  emeraldZone: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 20,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    ...Shadows.card,
  },
  blueZone: {
    marginHorizontal: 12,
    marginTop: 14,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.28)',
    ...Shadows.card,
  },
  purpleZone: {
    marginHorizontal: 12,
    marginTop: 14,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(124, 58, 237, 0.28)',
    ...Shadows.card,
  },
  orgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 8,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: { fontFamily: Fonts.serif, fontSize: 23, color: BrandPalette.white },
  orgSub: { fontFamily: Fonts.sans, fontSize: 12, color: 'rgba(255, 255, 255, 0.9)' },
  heroCard: {
    backgroundColor: BrandPalette.white,
    borderRadius: Radii.xl,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    ...Shadows.card,
  },
  pressed: { opacity: 0.9 },
  heroLeft: { flex: 1, gap: 3 },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 1,
    color: BrandPalette.emeraldDeep,
  },
  heroValue: { fontFamily: Fonts.serif, fontSize: 30, color: BrandPalette.darkText },
  heroTrend: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: BrandPalette.textSecondary },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 3.5,
    borderColor: BrandPalette.emerald,
    backgroundColor: BrandPalette.emeraldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPct: { fontFamily: Fonts.sansBold, fontSize: 16, color: BrandPalette.emeraldDeep },
  ringLbl: { fontFamily: Fonts.sans, fontSize: 9.5, color: BrandPalette.textSecondary },
  attentionCard: {
    marginTop: 6,
    backgroundColor: BrandPalette.warmCream,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: Radii.lg,
    padding: 14,
    ...Shadows.card,
  },
  attentionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  attentionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.darkText },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(180, 140, 80, 0.25)',
  },
  attentionRowLast: { borderBottomWidth: 0, paddingBottom: 2 },
  attentionText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.darkText, flex: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48.2%',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: BrandPalette.borderPurple,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 4,
    ...Shadows.card,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: BrandPalette.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.darkText },
  quickSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.2%',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: BrandPalette.borderPurple,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 3,
    ...Shadows.card,
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: BrandPalette.purple, letterSpacing: 0.7 },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.darkText },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  listCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: BrandPalette.borderPurple,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 4,
    ...Shadows.card,
  },
  listTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listId: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.purple },
  listTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.darkText },
  listMeta: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  verifyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: BrandPalette.warmCream,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: Radii.lg,
    padding: 12,
    marginBottom: 12,
  },
  verifyTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.darkText },
  verifyBody: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary, lineHeight: 16, marginTop: 2 },
  mktCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 10,
    ...Shadows.card,
  },
  mktCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mktIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mktTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.darkText },
  mktSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary, lineHeight: 16, marginTop: 2 },
  mktBtnsRow: { flexDirection: 'row', gap: 8 },
  latestReqPreview: {
    backgroundColor: BrandPalette.surfaceMuted,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    padding: 10,
    gap: 3,
  },
  latestReqTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  latestReqTitle: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.darkText },
  latestReqScore: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.emeraldDeep },
  latestReqMeta: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  mktLinkFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: BrandPalette.border,
  },
  mktLinkText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue },
});
