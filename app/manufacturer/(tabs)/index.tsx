import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { isListingActiveAndUnexpired } from '@/services/fpoRankingEngine';

export default function ManufacturerDashboardScreen() {
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const complaints = useAppStore((s) => s.manufacturerComplaints);
  const ingredients = useAppStore((s) => s.supplierIngredients);
  const registeredFpos = useAppStore((s) => s.registeredFpos);
  const procurementRequests = useAppStore((s) => s.procurementRequests);
  const marketplaceListings = useAppStore((s) => s.marketplaceListings);
  const listingMatches = useAppStore((s) => s.listingMatches);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);

  useEffect(() => {
    loadMarketplaceData();
  }, [loadMarketplaceData, customerUser?.id, manufacturerProfile?.status]);

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgTitle = manufacturerProfile?.companyName || 'Sri Lakshmi Foods';
  const orgCity = manufacturerProfile?.city || 'Jeedimetla Plant';
  const orgFssai = manufacturerProfile?.fssaiNumber || '13624012000481';
  const avatarInitials = orgTitle
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'SL';

  const activeBatches = batches.filter(
    (b) => b.status === 'IN PROGRESS' || b.status === 'QUALITY REVIEW' || b.status === 'AWAITING APPROVAL'
  );
  const todayKg = batches.reduce((s, b) => s + b.actualKg, 0);
  const flaggedBatch = batches.find((b) => b.status === 'QUALITY REVIEW') ?? batches[0];
  const openComplaints = complaints.filter((c) => c.severity !== 'RESOLVED').length;
  const lowRawCount = ingredients.filter((i) => i.status !== 'Available').length;
  const activeMarketplaceOffers = marketplaceListings.filter(isListingActiveAndUnexpired);
  const latestOffer = activeMarketplaceOffers[0];

  return (
    <View style={styles.root}>
      <TopBar avatarText={avatarInitials} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.orgHeader}>
          <View style={styles.orgCopy}>
            <Text style={styles.orgTitle}>{orgTitle}</Text>
            <Text style={styles.orgSub}>
              {orgCity} · FSSAI {orgFssai}
            </Text>
          </View>
          <StatusBadge
            label={isAdmin ? 'ADMIN' : manufacturerProfile?.status?.toUpperCase() || 'OWNER'}
            tone="green"
          />
        </View>

        {isAdmin && (
          <Pressable
            onPress={() => router.push('/manufacturer/admin-approvals')}
            style={({ pressed }) => [styles.adminBanner, pressed && styles.pressed]}
          >
            <Ionicons name="shield-checkmark" size={20} color={Colors.primaryGreen} />
            <View style={{ flex: 1 }}>
              <Text style={styles.adminBannerTitle}>Admin Manufacturer Approvals</Text>
              <Text style={styles.adminBannerSub}>
                Review pending applications, FSSAI certificates & KYC documents
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.primaryGreen} />
          </Pressable>
        )}

        {/* Production Hero */}
        <Pressable
          onPress={() => router.push('/manufacturer/(tabs)/production')}
          style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
        >
          <View style={styles.heroTop}>
            <Text style={styles.heroKicker}>TODAY’S PRODUCTION FLOOR</Text>
            <View style={styles.livePill}>
              <Text style={styles.liveText}>{activeBatches.length} ACTIVE BATCHES</Text>
            </View>
          </View>
          <Text style={styles.heroValue}>{todayKg} kg produced</Text>
          <Text style={styles.heroSub}>
            Avakaya Mango, Classic Lemon & Spicy Tomato runs underway
          </Text>
        </Pressable>

        {/* Critical Quality Alert */}
        {flaggedBatch && (
          <Pressable
            onPress={() => router.push(`/manufacturer/batch/${flaggedBatch.id}` as any)}
            style={({ pressed }) => [styles.alertCard, pressed && styles.pressed]}
          >
            <View style={styles.alertHead}>
              <Ionicons name="warning" size={18} color={Colors.chiliRed} />
              <Text style={styles.alertTitle}>Quality review required · {flaggedBatch.id}</Text>
            </View>
            <Text style={styles.alertBody}>
              {flaggedBatch.productName}: Salt tolerance variance detected (4.8 kg vs 3.8–4.4 kg). Authorized sign-off required before jar filling.
            </Text>
            <Text style={styles.alertLink}>Open Batch Validation →</Text>
          </Pressable>
        )}

        {/* Supplier Marketplace Dedicated Card (Two-Way Marketplace) */}
        <SectionTitle
          title="Supplier Marketplace"
          actionLabel="Explore all"
          onActionPress={() => router.push('/manufacturer/supplier-marketplace')}
        />
        <Pressable
          onPress={() => router.push('/manufacturer/supplier-marketplace')}
          style={({ pressed }) => [styles.mktCard, pressed && styles.pressed]}
        >
          <View style={styles.mktTop}>
            <View style={styles.mktIconBox}>
              <Ionicons name="storefront-outline" size={20} color={Colors.primaryGreen} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mktTitle}>Available Raw Materials</Text>
              <Text style={styles.mktSub}>
                {activeMarketplaceOffers.length > 0
                  ? `${activeMarketplaceOffers.length} active FPO offer${activeMarketplaceOffers.length === 1 ? '' : 's'} live${listingMatches.length > 0 ? ` · ${listingMatches.length} matched to your requests` : ''}`
                  : 'Browse live raw materials published by Farmer Producer Organizations'}
              </Text>
            </View>
            <StatusBadge
              label={`${activeMarketplaceOffers.length} LIVE`}
              tone={activeMarketplaceOffers.length > 0 ? 'green' : 'grey'}
            />
          </View>

          {latestOffer && (
            <View style={styles.latestOfferBox}>
              <Text style={styles.latestOfferName} numberOfLines={1}>
                {latestOffer.rawMaterial} ({latestOffer.qualityGrade}) · {latestOffer.fpoName}
              </Text>
              <Text style={styles.latestOfferMeta} numberOfLines={1}>
                {formatWeight(latestOffer.availableQuantity, latestOffer.unit)} @{' '}
                {formatINR(latestOffer.pricePerUnit)}/{latestOffer.unit} · Expires {latestOffer.expiresAt}
              </Text>
            </View>
          )}

          <View style={styles.mktBtns}>
            <View style={{ flex: 1 }}>
              <Button
                title="Browse Supplier Marketplace"
                compact
                onPress={() => router.push('/manufacturer/supplier-marketplace')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Rank FPOs"
                compact
                variant="secondary"
                onPress={() => router.push('/manufacturer/quotation-comparison')}
              />
            </View>
          </View>
        </Pressable>

        {/* 4 Ops Tiles */}
        <SectionTitle title="Operations snapshot" />
        <View style={styles.grid}>
          <Pressable onPress={() => router.push('/manufacturer/(tabs)/production')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>ACTIVE BATCHES</Text>
            <Text style={styles.kpiVal}>{activeBatches.length}</Text>
            <Text style={styles.kpiSub}>1 awaiting QA release</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/manufacturer/(tabs)/inventory')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>RAW STOCK ALERTS</Text>
            <Text style={[styles.kpiVal, { color: Colors.chiliRed }]}>{lowRawCount}</Text>
            <Text style={styles.kpiSub}>Chilli & Gongura low</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/manufacturer/complaints')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>CUSTOMER ISSUES</Text>
            <Text style={styles.kpiVal}>{openComplaints}</Text>
            <Text style={styles.kpiSub}>Linked to batch IDs</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/manufacturer/quotation-comparison')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>FPO SOURCING</Text>
            <Text style={styles.kpiVal}>
              {registeredFpos.length > 0 ? `${registeredFpos.length} FPOs` : `${procurementRequests.length} Reqs`}
            </Text>
            <Text style={styles.kpiSub}>Rank & match suppliers</Text>
          </Pressable>
        </View>

        {/* 4 Quick Actions */}
        <SectionTitle title="Quick actions" />
        <View style={styles.grid}>
          {[
            {
              icon: 'storefront-outline' as const,
              title: 'Marketplace',
              sub: `${activeMarketplaceOffers.length} FPO offers live`,
              route: '/manufacturer/supplier-marketplace',
            },
            {
              icon: 'git-compare-outline' as const,
              title: 'FPO Ranking',
              sub: 'Weighted FPO matrix',
              route: '/manufacturer/quotation-comparison',
            },
            {
              icon: 'add-circle-outline' as const,
              title: 'Create batch',
              sub: 'Start production run',
              route: '/manufacturer/create-batch',
            },
            {
              icon: 'sparkles-outline' as const,
              title: 'Taste Complaints',
              sub: 'Sensory classification',
              route: '/manufacturer/taste-complaint-classification',
            },
            {
              icon: 'calculator-outline' as const,
              title: 'Cost simulator',
              sub: 'Jar unit & margin',
              route: '/manufacturer/tools/cost-simulator',
            },
          ].map((act) => (
            <Pressable
              key={act.title}
              onPress={() => router.push(act.route as any)}
              style={({ pressed }) => [styles.actionCard, pressed && styles.pressed]}
            >
              <View style={styles.actionIcon}>
                <Ionicons name={act.icon} size={20} color={Colors.primaryGreen} />
              </View>
              <Text style={styles.actionTitle}>{act.title}</Text>
              <Text style={styles.actionSub}>{act.sub}</Text>
            </Pressable>
          ))}
        </View>

        {/* Production Plan */}
        <SectionTitle
          title="Today’s production plan"
          actionLabel="All batches"
          onActionPress={() => router.push('/manufacturer/(tabs)/production')}
        />
        {batches.slice(0, 3).map((b) => {
          const pct = Math.min(100, Math.round((b.actualKg / Math.max(b.targetKg, 1)) * 100));
          const tone =
            b.status === 'COMPLETED'
              ? 'green'
              : b.status === 'QUALITY REVIEW' || b.status === 'BLOCKED'
              ? 'red'
              : b.status === 'AWAITING APPROVAL'
              ? 'amber'
              : 'blue';
          return (
            <Pressable
              key={b.id}
              onPress={() => router.push(`/manufacturer/batch/${b.id}` as any)}
              style={({ pressed }) => [styles.batchCard, pressed && styles.pressed]}
            >
              <View style={styles.batchTop}>
                <Text style={styles.batchId}>{b.id}</Text>
                <StatusBadge label={b.status} tone={tone} />
              </View>
              <Text style={styles.batchName}>{b.productName}</Text>
              <Text style={styles.batchMeta}>
                {b.recipeVersion} · Lead: {b.operator} · {b.actualKg}/{b.targetKg} kg
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%` }]} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 30 },
  orgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 14,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  orgSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.paleGreen,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.lg,
    padding: 13,
    marginBottom: 14,
  },
  adminBannerTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.darkGreen },
  adminBannerSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.primaryGreen },
  heroCard: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 6,
  },
  pressed: { opacity: 0.9 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  livePill: {
    backgroundColor: 'rgba(230, 173, 53, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  liveText: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.goldLight },
  heroValue: { fontFamily: Fonts.serif, fontSize: 32, color: Colors.white },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  alertCard: {
    marginTop: 14,
    backgroundColor: Colors.chiliRedSoft,
    borderWidth: 1,
    borderColor: '#F2C1BA',
    borderRadius: Radii.lg,
    padding: 14,
    gap: 5,
  },
  alertHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alertTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.chiliRedDark },
  alertBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Colors.ink },
  alertLink: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.chiliRedDark, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 3,
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted, letterSpacing: 0.6 },
  kpiVal: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  actionCard: {
    width: '48.4%',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 4,
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  actionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  actionSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  batchCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 5,
  },
  batchTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  batchName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  batchMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  track: { height: 6, borderRadius: 3, backgroundColor: Colors.creamDark, marginTop: 4, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryGreen, borderRadius: 3 },
  mktCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 10,
    marginBottom: 4,
  },
  mktTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mktIconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mktTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  mktSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, lineHeight: 16, marginTop: 2 },
  latestOfferBox: {
    backgroundColor: Colors.creamWarm,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    padding: 10,
    gap: 2,
  },
  latestOfferName: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.darkGreen },
  latestOfferMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  mktBtns: { flexDirection: 'row', gap: 8 },
});
