import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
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
    <BurgundyCanvas style={styles.root}>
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
            style={({ pressed }) => [styles.adminBanner, WebGlassStyle.elevated(24), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
            <Ionicons name="shield-checkmark" size={20} color={Burgundy.goldLight} />
            <View style={{ flex: 1 }}>
              <Text style={styles.adminBannerTitle}>Admin Manufacturer Approvals</Text>
              <Text style={styles.adminBannerSub}>
                Review pending applications, FSSAI certificates & KYC documents
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Burgundy.goldLight} />
          </Pressable>
        )}

        {/* Production Hero */}
        <Pressable
          onPress={() => router.push('/manufacturer/(tabs)/production')}
          style={({ pressed }) => [styles.heroCard, WebGlassStyle.elevated(24), pressed && styles.pressed]}
        >
          <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.26} />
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
            style={({ pressed }) => [styles.alertCard, WebGlassStyle.card(22), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
            <View style={styles.alertHead}>
              <Ionicons name="warning" size={18} color={Burgundy.redText} />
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
          style={({ pressed }) => [styles.mktCard, WebGlassStyle.elevated(24), pressed && styles.pressed]}
        >
          <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.mktTop}>
            <View style={styles.mktIconBox}>
              <Ionicons name="storefront-outline" size={20} color={Burgundy.goldLight} />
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
          <Pressable
            onPress={() => router.push('/manufacturer/(tabs)/production')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>ACTIVE BATCHES</Text>
            <Text style={styles.kpiVal}>{activeBatches.length}</Text>
            <Text style={styles.kpiSub}>1 awaiting QA release</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/manufacturer/(tabs)/inventory')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>RAW STOCK ALERTS</Text>
            <Text style={[styles.kpiVal, { color: Burgundy.redText }]}>{lowRawCount}</Text>
            <Text style={styles.kpiSub}>Chilli & Gongura low</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/manufacturer/complaints')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiKicker}>CUSTOMER ISSUES</Text>
            <Text style={styles.kpiVal}>{openComplaints}</Text>
            <Text style={styles.kpiSub}>Linked to batch IDs</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/manufacturer/quotation-comparison')}
            style={({ pressed }) => [styles.kpiCard, WebGlassStyle.card(20), pressed && styles.pressed]}
          >
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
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
              style={({ pressed }) => [styles.actionCard, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <View style={styles.actionIcon}>
                <Ionicons name={act.icon} size={20} color={Burgundy.goldLight} />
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
              style={({ pressed }) => [styles.batchCard, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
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
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 116 },
  orgHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 14,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  orgSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  adminBannerTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  adminBannerSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: 22,
    padding: 20,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pressed: { opacity: 0.9 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.2, color: Burgundy.goldLight },
  livePill: {
    backgroundColor: Burgundy.goldSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  liveText: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.goldLight },
  heroValue: { fontFamily: Fonts.serif, fontSize: 32, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.mintText },
  alertCard: {
    marginTop: 14,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: Burgundy.redBorder,
    borderRadius: 18,
    padding: 15,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  alertHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alertTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.redText },
  alertBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 17, color: Burgundy.cream },
  alertLink: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: 18,
    padding: 14,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.6 },
  kpiVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  actionCard: {
    width: '48.4%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: 18,
    padding: 14,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  actionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  actionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  actionSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  batchCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: 18,
    padding: 15,
    marginBottom: 10,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  batchTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  batchName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  batchMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  track: { height: 6, borderRadius: 3, backgroundColor: Burgundy.creamSubtle, marginTop: 4, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Burgundy.gold, borderRadius: 3 },
  mktCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: 20,
    padding: 16,
    gap: 12,
    marginBottom: 4,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  mktTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  mktIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mktTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  mktSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16, marginTop: 2 },
  latestOfferBox: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
    gap: 3,
  },
  latestOfferName: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  latestOfferMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  mktBtns: { flexDirection: 'row', gap: 8 },
});
