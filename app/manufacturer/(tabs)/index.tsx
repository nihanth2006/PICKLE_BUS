import React, { useCallback, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { NewManufacturerAnalyticsDashboard } from '@/components/manufacturer/newManufacturerAnalyticsDashboard';
import {
  ManufacturerDesignTokens,
  getWorkflowStatusStyle,
} from '@/components/manufacturer/newManufacturerThemeTokens';
import {
  ManufacturerWorkflowOverview,
  fetchManufacturerWorkflowOverview,
} from '@/services/newManufacturerWorkflowService';
import { useAppStore } from '@/store/useAppStore';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

export default function ManufacturerDashboardScreen() {
  const router = useRouter();
  const [focusTick, setFocusTick] = useState(0);
  const [workflowOverview, setWorkflowOverview] =
    useState<ManufacturerWorkflowOverview | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  useRootBackProtection('Manufacturer');

  const loadOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const overview = await fetchManufacturerWorkflowOverview();
      setWorkflowOverview(overview);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocusTick((prev) => prev + 1);
      void loadOverview(false);
    }, [loadOverview])
  );

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgTitle =
    manufacturerProfile?.companyName || 'Sri Lakshmi Foods & Hemavathi Stores';
  const contactName =
    manufacturerProfile?.contactPersonName ||
    manufacturerProfile?.fullName ||
    customerUser?.fullName ||
    'Production Manager';
  const orgCity = manufacturerProfile?.city || 'Jeedimetla Plant';
  const orgFssai = manufacturerProfile?.fssaiNumber || '13624012000481';
  const verificationStatus = isAdmin
    ? 'ADMIN'
    : manufacturerProfile?.status?.toUpperCase() || 'APPROVED';
  const verificationTone =
    verificationStatus === 'REJECTED' || verificationStatus === 'SUSPENDED'
      ? 'red'
      : verificationStatus === 'PENDING' || verificationStatus === 'UNDER REVIEW'
      ? 'amber'
      : 'green';

  const avatarInitials =
    orgTitle
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const currentStep = workflowOverview?.currentStep;
  const currentStatusMeta = currentStep
    ? getWorkflowStatusStyle(currentStep.status)
    : getWorkflowStatusStyle('In Progress');
  const m = workflowOverview?.metrics;

  return (
    <View style={styles.root} testID="manufacturer-home-screen">
      <TopBar avatarText={avatarInitials} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setFocusTick((p) => p + 1);
              void loadOverview(true);
            }}
            tintColor={ManufacturerDesignTokens.forestGreen}
            colors={[ManufacturerDesignTokens.forestGreen]}
          />
        }
      >
        {/* Welcome + Business Identity + Verification Status */}
        <View style={styles.welcomeHeaderCard} testID="manufacturer-home-emerald-zone">
          <View style={styles.welcomeTopRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.welcomeKicker}>WELCOME BACK, {contactName.toUpperCase()}</Text>
              <Text style={styles.orgTitle}>{orgTitle}</Text>
              <Text style={styles.orgSub}>
                {orgCity} · FSSAI {orgFssai}
              </Text>
            </View>
            <StatusBadge label={verificationStatus} tone={verificationTone} />
          </View>
        </View>

        {isAdmin && (
          <Pressable
            onPress={() => router.push('/manufacturer/admin-approvals')}
            style={({ pressed }) => [styles.adminBanner, pressed && styles.pressed]}
          >
            <View style={styles.adminIconWrap}>
              <Ionicons name="shield-checkmark" size={19} color="#D4AF37" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminBannerTitle}>Admin Manufacturer Approvals</Text>
              <Text style={styles.adminBannerSub}>
                Review pending registrations & FSSAI documents
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#D4AF37" />
          </Pressable>
        )}

        {/* Prominent Card: Continue Your Production Workflow */}
        <View
          style={styles.continueCard}
          testID="continue-production-workflow-card"
        >
          <View style={styles.continueHeadRow}>
            <View style={styles.continueIconCircle}>
              <Ionicons
                name="play"
                size={16}
                color={ManufacturerDesignTokens.goldBright}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.continueKicker}>ACTIVE WORKFLOW STAGE</Text>
              <Text style={styles.continueTitle}>
                Continue Your Production Workflow
              </Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>
                Step {workflowOverview?.currentStepNumber ?? 1} / 8
              </Text>
            </View>
          </View>

          <View style={styles.activeStepInner}>
            <View style={styles.activeStepTop}>
              <Text style={styles.activeStepName} numberOfLines={1}>
                {currentStep
                  ? `${currentStep.stepNumber}. ${currentStep.title}`
                  : '1. Supplier Request'}
              </Text>
              <View
                style={[
                  styles.inlineStatusBadge,
                  {
                    backgroundColor: currentStatusMeta.bg,
                    borderColor: currentStatusMeta.border,
                  },
                ]}
              >
                <Ionicons
                  name={currentStatusMeta.icon}
                  size={11}
                  color={currentStatusMeta.text}
                />
                <Text
                  style={[styles.inlineStatusText, { color: currentStatusMeta.text }]}
                >
                  {currentStep?.status ?? 'Not Started'}
                </Text>
              </View>
            </View>

            <Text style={styles.activeStepDesc} numberOfLines={2}>
              {currentStep?.blockerReason ||
                currentStep?.description ||
                'Browse verified suppliers and initiate raw material procurement.'}
            </Text>

            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.max(6, workflowOverview?.overallProgressPct ?? 10)}%` },
                  ]}
                />
              </View>
              <Text style={styles.progressPctText}>
                {workflowOverview?.overallProgressPct ?? 0}% Overall
              </Text>
            </View>
          </View>

          <View style={styles.continueActions}>
            <Pressable
              onPress={() =>
                router.push((currentStep?.route || '/manufacturer/newSupplierHub') as any)
              }
              testID="resume-workflow-btn"
              style={({ pressed }) => [styles.resumeBtn, pressed && styles.pressed]}
            >
              <Text style={styles.resumeBtnText}>
                Resume Step {workflowOverview?.currentStepNumber ?? 1}
              </Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>

            <Pressable
              onPress={() => router.push('/manufacturer/(tabs)/newWorkflow')}
              testID="open-full-workflow-btn"
              style={({ pressed }) => [styles.allStepsBtn, pressed && styles.pressed]}
            >
              <Ionicons
                name="git-network-outline"
                size={15}
                color={ManufacturerDesignTokens.deepGreen}
              />
              <Text style={styles.allStepsBtnText}>8-Step Map</Text>
            </Pressable>
          </View>
        </View>

        {/* Business Overview Grid (Raw Stock, Active Batches, Pending Requests, Finished Stock, Production Progress) */}
        <View style={styles.overviewSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Plant Operations Overview</Text>
            <Pressable
              onPress={() => router.push('/manufacturer/(tabs)/newWorkflow')}
              style={styles.sectionLinkBtn}
            >
              <Text style={styles.sectionLinkText}>Workflow →</Text>
            </Pressable>
          </View>

          <View style={styles.overviewGrid}>
            <Pressable
              onPress={() => router.push('/manufacturer/newRawMaterialInventory')}
              style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
            >
              <View style={styles.ovTopRow}>
                <Ionicons
                  name="layers-outline"
                  size={17}
                  color={ManufacturerDesignTokens.forestGreen}
                />
                <Text style={styles.ovStepTag}>STEP 3</Text>
              </View>
              <Text style={styles.ovValue}>
                {(m?.rawAvailableKg ?? 0).toFixed(1)} kg
              </Text>
              <Text style={styles.ovTitle}>Raw Material Stock</Text>
              <Text style={styles.ovSub}>
                {m?.rawLotsCount ?? 0} lot(s) · {(m?.rawReservedKg ?? 0).toFixed(1)} kg reserved
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/manufacturer/newProductionManagement')}
              style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
            >
              <View style={styles.ovTopRow}>
                <Ionicons
                  name="flame-outline"
                  size={17}
                  color={ManufacturerDesignTokens.forestGreen}
                />
                <Text style={styles.ovStepTag}>STEP 5</Text>
              </View>
              <Text style={styles.ovValue}>
                {m?.activeProductionBatchesCount ?? 0} Active
              </Text>
              <Text style={styles.ovTitle}>Production Batches</Text>
              <Text style={styles.ovSub}>
                {m?.completedProductionBatchesCount ?? 0} completed ·{' '}
                {m?.preservingBatchesCount ?? 0} curing
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/manufacturer/newSupplierHub')}
              style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
            >
              <View style={styles.ovTopRow}>
                <Ionicons
                  name="clipboard-outline"
                  size={17}
                  color={ManufacturerDesignTokens.forestGreen}
                />
                <Text style={styles.ovStepTag}>STEPS 1–2</Text>
              </View>
              <Text style={styles.ovValue}>
                {m?.pendingMaterialRequestsCount ?? 0} Pending
              </Text>
              <Text style={styles.ovTitle}>Material Requests</Text>
              <Text style={styles.ovSub}>
                {m?.openPurchaseOrdersCount ?? 0} POs · {m?.readyToReceiveCount ?? 0} to receive
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/manufacturer/newQualityFinishedStock')}
              style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed]}
            >
              <View style={styles.ovTopRow}>
                <Ionicons
                  name="cube-outline"
                  size={17}
                  color={ManufacturerDesignTokens.forestGreen}
                />
                <Text style={styles.ovStepTag}>STEPS 7–8</Text>
              </View>
              <Text style={styles.ovValue}>
                {m?.finishedSaleableJars ?? 0} Jars
              </Text>
              <Text style={styles.ovTitle}>Finished Pickle Stock</Text>
              <Text style={styles.ovSub}>
                {(m?.finishedSaleableKg ?? 0).toFixed(1)} kg QA approved
              </Text>
            </Pressable>
          </View>

          {/* Production Progress Strip */}
          <Pressable
            onPress={() => router.push('/manufacturer/(tabs)/newWorkflow')}
            style={({ pressed }) => [styles.progressCard, pressed && styles.pressed]}
          >
            <View style={styles.progressCardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ovTitle}>Production & Workflow Progress</Text>
                <Text style={styles.ovSub}>
                  {workflowOverview?.completedCount ?? 0} of 8 steps completed ·{' '}
                  {m?.verifiedRecipesCount ?? 0} batch recipes verified
                </Text>
              </View>
              <Text style={styles.progressBigPct}>
                {m?.productionProgressPct ?? workflowOverview?.overallProgressPct ?? 0}%
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.max(
                      5,
                      m?.productionProgressPct ?? workflowOverview?.overallProgressPct ?? 0
                    )}%`,
                  },
                ]}
              />
            </View>
          </Pressable>
        </View>

        {/* Quick Step Jump Strip for 8-Step Workflow */}
        <View style={styles.quickStepsCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.quickStepsTitle}>Quick Access · 8 Workflow Stages</Text>
            <Pressable onPress={() => router.push('/manufacturer/(tabs)/newWorkflow')}>
              <Text style={styles.sectionLinkText}>Open All 8 →</Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickStepsScroll}
          >
            {(workflowOverview?.steps ?? []).map((step) => {
              const st = getWorkflowStatusStyle(step.status);
              return (
                <Pressable
                  key={step.id}
                  onPress={() => router.push(step.route as any)}
                  style={({ pressed }) => [
                    styles.quickStepChip,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.quickStepNumBadge}>
                    <Text style={styles.quickStepNumText}>{step.stepNumber}</Text>
                  </View>
                  <Text style={styles.quickStepTitle} numberOfLines={1}>
                    {step.shortTitle}
                  </Text>
                  <Text style={[styles.quickStepStatus, { color: st.text }]} numberOfLines={1}>
                    {step.status}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Live Supabase Analytics Dashboard (Preserved) */}
        <NewManufacturerAnalyticsDashboard refreshToken={focusTick} />

        {/* Shop Out of Stock Control Banner (Preserved) */}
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
            <Ionicons name="swap-horizontal-outline" size={16} color="#FFFFFF" />
            <Text style={styles.manageStockBtnText}>MANAGE STOCK STATUS</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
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
    paddingTop: 12,
    paddingBottom: 118,
    gap: 14,
  },
  welcomeHeaderCard: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 14,
    ...Platform.select({
      web: { boxShadow: '0 6px 18px rgba(6, 77, 32, 0.22)' } as any,
      default: { elevation: 4 },
    }),
  },
  welcomeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  welcomeKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: ManufacturerDesignTokens.goldBright,
  },
  orgTitle: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    lineHeight: 25,
    color: '#FFFFFF',
    marginTop: 2,
  },
  orgSub: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ManufacturerDesignTokens.forestDarkAccent,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
  },
  adminIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminBannerTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  adminBannerSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  continueCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.8,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 22,
    padding: 15,
    gap: 12,
    ...Platform.select({
      web: { boxShadow: '0 6px 20px rgba(6, 77, 32, 0.10)' } as any,
      default: { elevation: 4 },
    }),
  },
  continueHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  continueIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: ManufacturerDesignTokens.forestGreen,
  },
  continueTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  stepPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  activeStepInner: {
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
    padding: 12,
    gap: 6,
  },
  activeStepTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  activeStepName: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: ManufacturerDesignTokens.deepGreen,
  },
  inlineStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  inlineStatusText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
  },
  activeStepDesc: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: ManufacturerDesignTokens.bodyText,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  progressTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
  },
  progressPctText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: ManufacturerDesignTokens.deepGreen,
  },
  continueActions: {
    flexDirection: 'row',
    gap: 8,
  },
  resumeBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  resumeBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  allStepsBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  allStepsBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.deepGreen,
  },
  overviewSection: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  sectionLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  sectionLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.forestGreen,
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  overviewCard: {
    width: '48.3%',
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 4,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(6, 77, 32, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  ovTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  ovStepTag: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.5,
    color: ManufacturerDesignTokens.forestGreen,
  },
  ovValue: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: ManufacturerDesignTokens.deepGreen,
  },
  ovTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  ovSub: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: ManufacturerDesignTokens.mutedText,
    lineHeight: 14,
  },
  progressCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 8,
  },
  progressCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  progressBigPct: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: ManufacturerDesignTokens.forestGreen,
  },
  quickStepsCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 13,
    gap: 10,
  },
  quickStepsTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: ManufacturerDesignTokens.deepGreen,
  },
  quickStepsScroll: {
    gap: 8,
  },
  quickStepChip: {
    width: 112,
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 14,
    padding: 9,
    gap: 4,
  },
  quickStepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStepNumText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  quickStepTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  quickStepStatus: {
    fontFamily: Fonts.sansMedium,
    fontSize: 9.5,
  },
  outStockBanner: {
    gap: 12,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 15,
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
  outStockKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: '#B45309',
  },
  outStockTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  outStockSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: ManufacturerDesignTokens.bodyText,
  },
  manageStockBtn: {
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  manageStockBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: 0.5,
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
