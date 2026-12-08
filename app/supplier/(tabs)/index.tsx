import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { isListingActiveAndUnexpired } from '@/services/fpoRankingEngine';

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);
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
  const lowStockItems = ingredients.filter((i) => i.status !== 'Available');
  const totalAvailableKg = ingredients.reduce((sum, i) => sum + i.availableKg, 0);
  const pendingInvoicesTotal = invoices
    .filter((i) => i.status !== 'Paid')
    .reduce((sum, i) => sum + i.amount, 0);

  return (
    <BurgundyCanvas>
      <TopBar avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Org Header */}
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
            style={({ pressed }) => [styles.verifyNotice, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="shield-half-outline" size={18} color={Burgundy.goldLight} />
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

        {/* Revenue Hero */}
        <Pressable
          onPress={() => router.push('/supplier/analytics')}
          style={({ pressed }) => [styles.heroCard, WebGlassStyle.elevated(24), pressed && styles.pressed]}
        >
          <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.26} />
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

        {/* Dedicated Marketplace Cards (Direction 2 + Direction 1) */}
        <SectionTitle title="Two-way marketplace" />
        <View style={[styles.mktCard, WebGlassStyle.card(22)]}>
          <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />
          <View style={styles.mktCardTop}>
            <View style={styles.mktIconWrap}>
              <Ionicons name="megaphone-outline" size={20} color={Burgundy.goldLight} />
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
                leftIcon={<Ionicons name="add-circle-outline" size={16} color={Burgundy.creamBtnText} />}
                onPress={() => router.push('/supplier/publish-raw-material')}
              />
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/supplier/incoming-requests')}
          style={({ pressed }) => [styles.mktCard, WebGlassStyle.card(22), pressed && styles.pressed]}
        >
          <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />
          <View style={styles.mktCardTop}>
            <View style={styles.mktIconWrap}>
              <Ionicons name="git-compare-outline" size={20} color={Burgundy.goldLight} />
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
            <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
          </View>
        </Pressable>

        {/* Needs Your Attention */}
        <View style={[styles.attentionCard, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          <View style={styles.attentionHead}>
            <Ionicons name="alert-circle" size={18} color={Burgundy.goldLight} />
            <Text style={styles.attentionTitle}>Needs your attention</Text>
          </View>
          <Pressable
            onPress={() => router.push('/supplier/incoming-requests')}
            style={styles.attentionRow}
          >
            <Text style={styles.attentionText}>
              {newIncomingCount + openSupplyInquiries} incoming procurement request{newIncomingCount + openSupplyInquiries === 1 ? '' : 's'} awaiting quote/response
            </Text>
            <Ionicons name="chevron-forward" size={15} color={Burgundy.goldLight} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/(tabs)/orders')}
            style={styles.attentionRow}
          >
            <Text style={styles.attentionText}>
              {newOrders} new purchase order awaiting confirmation
            </Text>
            <Ionicons name="chevron-forward" size={15} color={Burgundy.goldLight} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/(tabs)/inventory')}
            style={[styles.attentionRow, styles.attentionRowLast]}
          >
            <Text style={styles.attentionText}>
              {lowStockItems.length} ingredient lot{lowStockItems.length === 1 ? '' : 's'} low or out of stock
            </Text>
            <Ionicons name="chevron-forward" size={15} color={Burgundy.goldLight} />
          </Pressable>
        </View>

        {/* 4 Quick Actions */}
        <SectionTitle title="Quick actions" />
        <View style={styles.quickGrid}>
          {[
            {
              icon: 'megaphone-outline' as const,
              label: 'Publish materials',
              sub: `${activeListings.length} active offers`,
              route: '/supplier/publish-raw-material',
            },
            {
              icon: 'git-compare-outline' as const,
              label: 'Incoming requests',
              sub: `${newIncomingCount + openSupplyInquiries} open matches`,
              route: '/supplier/incoming-requests',
            },
            {
              icon: 'cube-outline' as const,
              label: 'Update stock',
              sub: 'Log harvest / dispatch',
              route: '/supplier/(tabs)/inventory',
            },
            {
              icon: 'receipt-outline' as const,
              label: 'Invoices',
              sub: `${formatINR(pendingInvoicesTotal)} due`,
              route: '/supplier/invoices',
            },
          ].map((act) => (
            <Pressable
              key={act.label}
              onPress={() => router.push(act.route as any)}
              style={({ pressed }) => [styles.quickCard, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <View style={styles.quickIcon}>
                <Ionicons name={act.icon} size={20} color={Burgundy.goldLight} />
              </View>
              <Text style={styles.quickLabel}>{act.label}</Text>
              <Text style={styles.quickSub}>{act.sub}</Text>
            </Pressable>
          ))}
        </View>

        {/* 4 KPI Cards */}
        <SectionTitle title="Business overview" actionLabel="Analytics" onActionPress={() => router.push('/supplier/analytics')} />
        <View style={styles.kpiGrid}>
          <Pressable
            onPress={() => router.push('/supplier/(tabs)/inventory')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>ACTIVE STOCK</Text>
            <Text style={styles.kpiValue}>{formatWeight(totalAvailableKg)}</Text>
            <Text style={styles.kpiSub}>{ingredients.length} active lots</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/(tabs)/orders')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>ACTIVE ORDERS</Text>
            <Text style={styles.kpiValue}>{activeOrders}</Text>
            <Text style={styles.kpiSub}>{newOrders} awaiting confirm</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/quotations')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>OPEN QUOTES</Text>
            <Text style={styles.kpiValue}>{pendingQuotes}</Text>
            <Text style={styles.kpiSub}>RFQs & inquiries</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/quality')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>QA PASS RATE</Text>
            <Text style={styles.kpiValue}>98.2%</Text>
            <Text style={styles.kpiSub}>{locationText}</Text>
          </Pressable>
        </View>

        {/* Upcoming Deliveries */}
        <SectionTitle
          title="Upcoming deliveries"
          actionLabel="Track all"
          onActionPress={() => router.push('/supplier/(tabs)/deliveries')}
        />
        {shipments.slice(0, 2).map((shp) => (
          <Pressable
            key={shp.id}
            onPress={() => router.push('/supplier/(tabs)/deliveries')}
            style={({ pressed }) => [styles.listCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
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

        {/* Stock Watch */}
        <SectionTitle
          title="Stock watch"
          actionLabel="Inventory"
          onActionPress={() => router.push('/supplier/(tabs)/inventory')}
        />
        {lowStockItems.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => router.push(`/supplier/stock-update/${item.id}` as any)}
            style={({ pressed }) => [styles.listCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <View style={styles.listTop}>
              <Text style={styles.listTitle}>{item.name}</Text>
              <StatusBadge
                label={item.status}
                tone={item.status === 'Unavailable' ? 'red' : 'amber'}
              />
            </View>
            <Text style={styles.listMeta}>
              {item.lotId} · {formatWeight(item.availableKg, item.unit)} remaining · Tap to adjust stock
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 116,
  },
  orgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 14,
    gap: 8,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  orgSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    overflow: 'hidden',
    position: 'relative',
  },
  pressed: { opacity: 0.88 },
  heroLeft: { flex: 1, gap: 4 },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1,
    color: Burgundy.goldLight,
  },
  heroValue: { fontFamily: Fonts.serif, fontSize: 32, color: Burgundy.cream },
  heroTrend: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamSoft },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3.5,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glassDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPct: { fontFamily: Fonts.sansBold, fontSize: 16, color: Burgundy.cream },
  ringLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Burgundy.creamSoft },
  attentionCard: {
    marginTop: 14,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  attentionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  attentionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  attentionRowLast: { borderBottomWidth: 0, paddingBottom: 2 },
  attentionText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.cream, flex: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48.4%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  quickSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.goldLight, letterSpacing: 0.7 },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  listCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  listTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  listTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  listMeta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  verifyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 12,
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  verifyTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  verifyBody: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16, marginTop: 2 },
  mktCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  mktCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mktIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mktTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  mktSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, lineHeight: 16, marginTop: 2 },
  mktBtnsRow: { flexDirection: 'row', gap: 8 },
  latestReqPreview: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 3,
  },
  latestReqTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  latestReqTitle: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  latestReqScore: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  latestReqMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  mktLinkFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  mktLinkText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
});
