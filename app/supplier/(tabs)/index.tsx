import React, { useEffect } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BrandPalette,
  Fonts,
  Radii,
  Shadows,
  WebGlassStyle,
  ZoneGradients,
} from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const quotations = useAppStore((s) => s.quotations);
  const orders = useAppStore((s) => s.supplierOrders);
  const shipments = useAppStore((s) => s.shipments);
  const invoices = useAppStore((s) => s.invoices);
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const customerUser = useAppStore((s) => s.customerUser);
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
        {/* TOP SECTION — FROSTED ORG HEADER & EMERALD HERO OVER MANGO ARTWORK */}
        <View style={styles.emeraldZone} testID="supplier-home-emerald-zone">
          <View style={[styles.orgHeader, WebGlassStyle.card(20)]}>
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
              style={({ pressed }) => [
                styles.verifyNotice,
                WebGlassStyle.card(20),
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.verifyShieldBox}>
                <Ionicons name="shield-checkmark" size={20} color="#D97706" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.verifyTitle}>
                  FPO Verification: {verificationStatus}
                </Text>
                <Text style={styles.verifyBody}>
                  You can respond to manufacturer requests and negotiate quotes now. Direct Purchase Orders unlock once KYC verification is approved.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#D4AF37" />
            </Pressable>
          )}

          {/* Revenue Hero Card */}
          <Pressable
            onPress={() => router.push('/supplier/analytics')}
            style={({ pressed }) => [
              styles.heroCard,
              Shadows.elevated,
              pressed && styles.pressed,
            ]}
          >
            <LinearGradient
              pointerEvents="none"
              colors={ZoneGradients.emeraldTop}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroLeft}>
              <Text style={styles.heroKicker}>SUPPLIER MARKETPLACE OVERVIEW</Text>
              <Text style={styles.heroValue}>₹4.82L</Text>
              <Text style={styles.heroTrend}>
                {incomingRequests.length} matched request{incomingRequests.length === 1 ? '' : 's'} ·{' '}
                {activeOrders} active order{activeOrders === 1 ? '' : 's'}
              </Text>
            </View>
            <View style={styles.ringWrap}>
              <View style={styles.ringCircle}>
                <Text style={styles.ringPct}>94%</Text>
                <Text style={styles.ringLbl}>On-time</Text>
              </View>
            </View>
          </Pressable>
        </View>

        {/* MIDDLE SECTION — FROSTED HUB & MARKETPLACE PANELS */}
        <View style={styles.blueZone} testID="supplier-home-blue-zone">
          <SectionTitle title="Supplier Hub & Marketplace" />

          <View style={[styles.mktCard, WebGlassStyle.elevated(22)]}>
            <View style={styles.mktCardTop}>
              <View style={styles.mktIconWrap}>
                <Ionicons name="storefront-outline" size={20} color={BrandPalette.emerald} />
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
                  leftIcon={<Ionicons name="grid-outline" size={15} color="#FFFFFF" />}
                  onPress={() => router.push('/supplier/newSupplierHubDashboard')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Add Ingredient"
                  variant="secondary"
                  compact
                  leftIcon={<Ionicons name="add-circle-outline" size={15} color={BrandPalette.darkText} />}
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
                  leftIcon={<Ionicons name="business-outline" size={15} color={BrandPalette.emerald} />}
                  onPress={() => router.push('/supplier/newGodowns')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Business Chat Inbox"
                  variant="chilli"
                  compact
                  leftIcon={<Ionicons name="chatbubbles-outline" size={15} color="#FFFFFF" />}
                  onPress={() => router.push('/supplier/newSupplierChatInbox')}
                />
              </View>
            </View>
          </View>


          <Pressable
            onPress={() => router.push('/supplier/incoming-requests')}
            style={({ pressed }) => [styles.mktCard, WebGlassStyle.card(22), pressed && styles.pressed]}
          >
            <View style={styles.mktCardTop}>
              <View style={[styles.mktIconWrap, { backgroundColor: '#F5F3FF', borderColor: '#DDD6FE' }]}>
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
          <View style={[styles.attentionCard, WebGlassStyle.card(20)]}>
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
        </View>

        {/* BOTTOM SECTION — QUICK ACTIONS, KPIS & DELIVERIES */}
        <View style={styles.purpleZone} testID="supplier-home-purple-zone">
          <SectionTitle title="Quick actions" />
          <View style={styles.quickGrid}>
            {[
              {
                icon: 'storefront-outline' as const,
                label: 'Supplier Hub',
                sub: 'Stock, godowns & enquiries',
                route: '/supplier/newSupplierHubDashboard',
                tintBg: '#ECFDF5',
                tintColor: '#059669',
              },
              {
                icon: 'add-circle-outline' as const,
                label: 'Add Ingredient',
                sub: 'Publish with City & State',
                route: '/supplier/newAddIngredient',
                tintBg: '#EFF6FF',
                tintColor: '#2563EB',
              },
              {
                icon: 'business-outline' as const,
                label: 'My Godowns',
                sub: 'Physical warehouses',
                route: '/supplier/newGodowns',
                tintBg: '#F5F3FF',
                tintColor: '#7C3AED',
              },
              {
                icon: 'chatbubbles-outline' as const,
                label: 'Business Chat',
                sub: 'Private buyer threads',
                route: '/supplier/newSupplierChatInbox',
                tintBg: '#FEF3C7',
                tintColor: '#D97706',
              },
            ].map((act) => (
              <Pressable
                key={act.label}
                onPress={() => router.push(act.route as any)}
                style={({ pressed }) => [styles.quickCard, WebGlassStyle.card(20), pressed && styles.pressed]}
              >
                <View style={[styles.quickIcon, { backgroundColor: act.tintBg }]}>
                  <Ionicons name={act.icon} size={20} color={act.tintColor} />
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
              onPress={() => router.push('/supplier/incoming-requests')}
              style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>MATCHED REQUESTS</Text>
              <Text style={styles.kpiValue}>{incomingRequests.length}</Text>
              <Text style={styles.kpiSub}>
                {newIncomingCount > 0 ? `${newIncomingCount} new requests` : 'Buyer requirements'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/(tabs)/orders')}
              style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>ACTIVE ORDERS</Text>
              <Text style={styles.kpiValue}>{activeOrders}</Text>
              <Text style={styles.kpiSub}>{newOrders} awaiting confirm</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/quotations')}
              style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <Text style={styles.kpiKicker}>OPEN QUOTES</Text>
              <Text style={styles.kpiValue}>{pendingQuotes}</Text>
              <Text style={styles.kpiSub}>RFQs & inquiries</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/supplier/quality')}
              style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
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
              style={({ pressed }) => [styles.listCard, WebGlassStyle.card(20), pressed && styles.pressed]}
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
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingBottom: 118,
  },
  emeraldZone: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 6,
    gap: 12,
  },
  blueZone: {
    paddingHorizontal: 14,
    marginTop: 4,
    gap: 12,
  },
  purpleZone: {
    paddingHorizontal: 14,
    marginTop: 4,
    gap: 10,
  },
  orgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 13,
    gap: 8,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  orgSub: { fontFamily: Fonts.sansMedium, fontSize: 12, color: 'rgba(255, 255, 255, 0.90)' },
  verifyNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#0A4B1C',
    borderWidth: 1,
    borderColor: '#D4AF37',
    borderRadius: 20,
    padding: 13,
    overflow: 'hidden',
    position: 'relative',
  },
  verifyShieldBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: '#FFFFFF' },
  verifyBody: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: 'rgba(255, 255, 255, 0.90)',
    lineHeight: 16,
    marginTop: 2,
  },
  heroCard: {
    backgroundColor: '#0E6626',
    borderWidth: 1.5,
    borderColor: '#D4AF37',
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  heroLeft: { flex: 1, gap: 3 },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: '#D4AF37',
  },
  heroValue: { fontFamily: Fonts.serif, fontSize: 33, color: '#FFFFFF' },
  heroTrend: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: 'rgba(255, 255, 255, 0.92)' },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    borderColor: '#D4AF37',
    backgroundColor: '#0A4B1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPct: { fontFamily: Fonts.sansBold, fontSize: 18, color: '#FFFFFF' },
  ringLbl: { fontFamily: Fonts.sansMedium, fontSize: 10, color: '#FFFDF7' },
  attentionCard: {
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 20,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  attentionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  attentionTitle: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.darkText },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  attentionRowLast: { borderBottomWidth: 0, paddingBottom: 2 },
  attentionText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.darkText, flex: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48.2%',
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 20,
    padding: 13,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickLabel: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.darkText },
  quickSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.2%',
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 20,
    padding: 14,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9.5, color: BrandPalette.emerald, letterSpacing: 0.7 },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 24, color: BrandPalette.darkText },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  listCard: {
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 20,
    padding: 14,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  listTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listId: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue },
  listTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.darkText },
  listMeta: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  mktCard: {
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(229, 231, 235, 0.92)',
    borderRadius: 22,
    padding: 15,
    gap: 11,
    overflow: 'hidden',
    position: 'relative',
  },
  mktCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mktIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mktTitle: { fontFamily: Fonts.sansBold, fontSize: 14.5, color: BrandPalette.darkText },
  mktSub: { fontFamily: Fonts.sans, fontSize: 11.5, color: BrandPalette.textSecondary, lineHeight: 16, marginTop: 2 },
  mktBtnsRow: { flexDirection: 'row', gap: 9 },
  latestReqPreview: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: Radii.md,
    padding: 10,
    gap: 3,
  },
  latestReqTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  latestReqTitle: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.darkText },
  latestReqScore: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue },
  latestReqMeta: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  mktLinkFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
  },
  mktLinkText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue },
});
