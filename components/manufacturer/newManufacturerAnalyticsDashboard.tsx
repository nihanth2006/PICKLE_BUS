import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import type {
  AnalyticsDatePreset,
  FinishedProductRow,
  ManufacturerAnalyticsDashboardData,
} from '@/services/newManufacturerAnalyticsEngine';
import { fetchManufacturerAnalyticsDashboard } from '@/services/newManufacturerAnalyticsService';
import {
  formatKg,
  NewHistoricalTrendsChart,
  NewHorizontalBarChart,
  NewStockMovementChart,
  NewVerticalColumnChart,
} from './newAnalyticsCharts';

type AnalyticsTabId =
  | 'trends'
  | 'procurement'
  | 'rawStock'
  | 'production'
  | 'preservationQa'
  | 'finishedGoods';

const DATE_PRESETS: Array<{ id: AnalyticsDatePreset; label: string }> = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '3m', label: '3M' },
  { id: '6m', label: '6M' },
  { id: 'custom', label: 'Custom' },
];

const ANALYTICS_TABS: Array<{ id: AnalyticsTabId; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { id: 'trends', label: 'Trends & Yield', icon: 'trending-up-outline' },
  { id: 'procurement', label: 'Procurement', icon: 'cart-outline' },
  { id: 'rawStock', label: 'Raw Stock', icon: 'layers-outline' },
  { id: 'production', label: 'Production', icon: 'flask-outline' },
  { id: 'preservationQa', label: 'Curing & QA', icon: 'shield-checkmark-outline' },
  { id: 'finishedGoods', label: 'Finished (56)', icon: 'cube-outline' },
];

interface Props {
  refreshToken?: number;
}

export function NewManufacturerAnalyticsDashboard({ refreshToken = 0 }: Props) {
  const router = useRouter();
  const [preset, setPreset] = useState<AnalyticsDatePreset>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [appliedCustomFrom, setAppliedCustomFrom] = useState<string | null>(null);
  const [appliedCustomTo, setAppliedCustomTo] = useState<string | null>(null);
  const [customValidationErr, setCustomValidationErr] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AnalyticsTabId>('trends');
  const [finishedSearch, setFinishedSearch] = useState('');
  const [finishedFilter, setFinishedFilter] = useState<'all' | FinishedProductRow['availability']>('all');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<ManufacturerAnalyticsDashboardData | null>(null);

  const loadAnalytics = useCallback(
    async (opts?: { silent?: boolean; overridePreset?: AnalyticsDatePreset; from?: string | null; to?: string | null }) => {
      const targetPreset = opts?.overridePreset ?? preset;
      const fromVal = opts?.from !== undefined ? opts.from : appliedCustomFrom;
      const toVal = opts?.to !== undefined ? opts.to : appliedCustomTo;

      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);

      const res = await fetchManufacturerAnalyticsDashboard({
        preset: targetPreset,
        customFrom: targetPreset === 'custom' ? fromVal : null,
        customTo: targetPreset === 'custom' ? toVal : null,
      });

      if (res.ok && res.dashboard) {
        setDashboard(res.dashboard);
        setErrorMsg(null);
      } else {
        // NEVER fabricate fake zeros on failure
        setErrorMsg(res.error || 'Unable to load live Manufacturer analytics.');
      }
      setLoading(false);
      setRefreshing(false);
    },
    [preset, appliedCustomFrom, appliedCustomTo]
  );

  useEffect(() => {
    void loadAnalytics({ silent: Boolean(dashboard) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, appliedCustomFrom, appliedCustomTo, refreshToken]);

  const handleSelectPreset = (next: AnalyticsDatePreset) => {
    setCustomValidationErr(null);
    setPreset(next);
  };

  const handleApplyCustomRange = () => {
    const isoRe = /^\d{4}-\d{2}-\d{2}$/;
    const fromTrim = customFrom.trim();
    const toTrim = customTo.trim();
    if (!fromTrim && !toTrim) {
      setCustomValidationErr('Enter at least a start or end date (YYYY-MM-DD).');
      return;
    }
    if ((fromTrim && !isoRe.test(fromTrim)) || (toTrim && !isoRe.test(toTrim))) {
      setCustomValidationErr('Use valid YYYY-MM-DD dates (e.g. 2026-12-01).');
      return;
    }
    if (fromTrim && toTrim && fromTrim > toTrim) {
      setCustomValidationErr('Start date must be on or before end date.');
      return;
    }
    setCustomValidationErr(null);
    setAppliedCustomFrom(fromTrim || null);
    setAppliedCustomTo(toTrim || null);
    void loadAnalytics({
      silent: Boolean(dashboard),
      overridePreset: 'custom',
      from: fromTrim || null,
      to: toTrim || null,
    });
  };

  const filteredFinishedProducts = useMemo(() => {
    if (!dashboard) return [];
    const q = finishedSearch.trim().toLowerCase();
    return dashboard.finishedGoods.rows.filter((row) => {
      if (finishedFilter !== 'all' && row.availability !== finishedFilter) return false;
      if (!q) return true;
      return (
        row.pickleName.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.availability.toLowerCase().includes(q)
      );
    });
  }, [dashboard, finishedSearch, finishedFilter]);

  const kpis = dashboard?.kpis;

  return (
    <View style={[styles.container, WebGlassStyle.elevated(24)]} testID="manufacturer-analytics-dashboard">
      <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.22} />

      {/* Header adapted to MA INTI PACHALLU three-colour system */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Manufacturer Overview</Text>
          <Text style={styles.subtitle}>Production & Inventory Dashboard</Text>
        </View>

        <View style={styles.headerRight}>
          <View
            style={[
              styles.livePill,
              errorMsg
                ? styles.livePillError
                : loading && !dashboard
                ? styles.livePillSyncing
                : null,
            ]}
          >
            <View
              style={[
                styles.liveDot,
                errorMsg
                  ? { backgroundColor: '#DC2626' }
                  : loading && !dashboard
                  ? { backgroundColor: '#D97706' }
                  : null,
              ]}
            />
            <Text
              style={[
                styles.liveText,
                errorMsg
                  ? { color: '#991B1B' }
                  : loading && !dashboard
                  ? { color: '#92400E' }
                  : null,
              ]}
            >
              {errorMsg ? 'Offline' : loading && !dashboard ? 'Syncing' : 'Live data'}
            </Text>
          </View>
          <Pressable
            onPress={() => void loadAnalytics({ silent: true })}
            accessibilityRole="button"
            accessibilityLabel="Refresh manufacturer analytics"
            testID="analytics-refresh-btn"
            style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={BrandPalette.blue} />
            ) : (
              <Ionicons name="refresh" size={16} color={BrandPalette.blue} />
            )}
          </Pressable>
        </View>
      </View>

      {/* Subheader + KG badge */}
      <View style={styles.metaRow}>
        <Text style={styles.metaText}>
          Inventory summary · {dashboard?.dateRange.label || 'All Time'} ·{' '}
          {dashboard ? `${dashboard.kpis.finishedGoods.totalCatalogProducts} products` : 'Real Supabase data'}
        </Text>
        <View style={styles.unitBadge}>
          <Text style={styles.unitBadgeText}>KG</Text>
        </View>
      </View>

      {/* Date Range Filters */}
      <View style={styles.presetRow}>
        {DATE_PRESETS.map((item) => {
          const active = preset === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => handleSelectPreset(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`Filter analytics by ${item.label}`}
              style={[styles.presetChip, active && styles.presetChipActive]}
            >
              <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Custom Date Range Inputs */}
      {preset === 'custom' && (
        <View style={styles.customRangeBox}>
          <View style={styles.customInputsRow}>
            <View style={styles.dateField}>
              <Text style={styles.dateLabel}>From</Text>
              <TextInput
                value={customFrom}
                onChangeText={setCustomFrom}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={BrandPalette.textMuted}
                accessibilityLabel="Custom range start date"
                style={styles.dateInput}
              />
            </View>
            <View style={styles.dateField}>
              <Text style={styles.dateLabel}>To</Text>
              <TextInput
                value={customTo}
                onChangeText={setCustomTo}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={BrandPalette.textMuted}
                accessibilityLabel="Custom range end date"
                style={styles.dateInput}
              />
            </View>
            <Pressable
              onPress={handleApplyCustomRange}
              accessibilityRole="button"
              accessibilityLabel="Apply custom date range"
              style={({ pressed }) => [styles.applyBtn, pressed && styles.pressed]}
            >
              <Text style={styles.applyBtnText}>Apply</Text>
            </Pressable>
          </View>
          {customValidationErr ? <Text style={styles.validationErr}>{customValidationErr}</Text> : null}
        </View>
      )}

      {/* Loading State */}
      {loading && !dashboard ? (
        <View style={styles.stateBox}>
          <ActivityIndicator size="small" color={Burgundy.goldLight} />
          <Text style={styles.stateTitle}>Loading live production & inventory analytics...</Text>
          <Text style={styles.stateSub}>Querying your verified Supabase procurement, store, batch & QA records.</Text>
        </View>
      ) : null}

      {/* Error State (Never silently replaced with fake zeros) */}
      {errorMsg ? (
        <View style={styles.errorBox} testID="analytics-error-box">
          <Ionicons name="warning-outline" size={20} color="#DC2626" />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.errorTitle}>Could not load live analytics</Text>
            <Text style={styles.errorSub}>{errorMsg}</Text>
          </View>
          <Pressable
            onPress={() => void loadAnalytics()}
            accessibilityRole="button"
            accessibilityLabel="Retry loading analytics"
            style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Main Analytics Content */}
      {dashboard && kpis ? (
        <View style={styles.contentStack}>
          {/* 6 Clickable Top-Level KPI Cards (2-Column Responsive Grid) */}
          <View style={styles.kpiGrid}>
            {/* Card 1: Raw Material Procurement */}
            <Pressable
              onPress={() => router.push('/manufacturer/newPurchaseOrders')}
              accessibilityRole="button"
              accessibilityLabel="Raw Material Procurement KPI, open Purchase Orders"
              style={({ pressed }) => [
                styles.kpiCard,
                { borderColor: BrandPalette.borderBlue, backgroundColor: BrandPalette.blueSoft },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.kpiTopRow}>
                <Ionicons name="car-outline" size={18} color={BrandPalette.blue} />
                <Text style={[styles.stageTag, { color: BrandPalette.blueDark, borderColor: BrandPalette.borderBlue, backgroundColor: BrandPalette.white }]}>RAW</Text>
              </View>
              <Text style={styles.kpiLabel}>Raw Material Procurement</Text>
              <Text style={[styles.kpiHero, { color: BrandPalette.blue }]}>{formatKg(kpis.procurement.totalOrderedKg)}</Text>
              <Text style={styles.kpiCaption}>
                Accepted {formatKg(kpis.procurement.supplierAcceptedKg)} · In transit {formatKg(kpis.procurement.inTransitKg)}
              </Text>
              <Text style={styles.kpiMicro}>
                Dispatched {formatKg(kpis.procurement.dispatchedKg)} · Recv {formatKg(kpis.procurement.receivedKg)} · Pending{' '}
                {formatKg(kpis.procurement.pendingDeliveryKg)}
                {kpis.procurement.nonKgVolumeLiters > 0 ? ` · +${kpis.procurement.nonKgVolumeLiters} L` : ''}
              </Text>
            </Pressable>

            {/* Card 2: Raw Material Inventory */}
            <Pressable
              onPress={() => router.push('/manufacturer/newRawMaterialInventory')}
              accessibilityRole="button"
              accessibilityLabel="Raw Material Inventory KPI, open Raw Material Stock"
              style={({ pressed }) => [
                styles.kpiCard,
                { borderColor: BrandPalette.borderEmerald, backgroundColor: BrandPalette.emeraldSoft },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.kpiTopRow}>
                <Ionicons name="layers-outline" size={18} color={BrandPalette.emeraldDark} />
                <Text style={[styles.stageTag, { color: BrandPalette.emeraldDeep, borderColor: BrandPalette.borderEmerald, backgroundColor: BrandPalette.white }]}>RAW</Text>
              </View>
              <Text style={styles.kpiLabel}>Raw Material Inventory</Text>
              <Text style={[styles.kpiHero, { color: BrandPalette.emeraldDark }]}>{formatKg(kpis.rawInventory.availableKg)}</Text>
              <Text style={styles.kpiCaption}>
                Accepted available · Reserved {formatKg(kpis.rawInventory.reservedKg)}
              </Text>
              <Text style={styles.kpiMicro}>
                Total In {formatKg(kpis.rawInventory.totalAcceptedKg)} · Used {formatKg(kpis.rawInventory.consumedKg)} · Rej{' '}
                {formatKg(kpis.rawInventory.rejectedKg)} · Low {kpis.rawInventory.lowStockIngredientCount}
              </Text>
            </Pressable>

            {/* Card 3: Production Overview */}
            <Pressable
              onPress={() => router.push('/manufacturer/newProductionManagement')}
              accessibilityRole="button"
              accessibilityLabel="Production Overview KPI, open Production Management"
              style={({ pressed }) => [
                styles.kpiCard,
                { borderColor: BrandPalette.borderCream, backgroundColor: BrandPalette.warmCream },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.kpiTopRow}>
                <Ionicons name="flask-outline" size={18} color="#B45309" />
                <Text style={[styles.stageTag, { color: '#92400E', borderColor: '#FCD34D', backgroundColor: BrandPalette.white }]}>
                  PICKLE
                </Text>
              </View>
              <Text style={styles.kpiLabel}>Production Overview</Text>
              <Text style={[styles.kpiHero, { color: '#B45309' }]}>{formatKg(kpis.production.actualProductionOutputKg)}</Text>
              <Text style={styles.kpiCaption}>
                Actual output · In progress {formatKg(kpis.production.productionInProgressKg)}
              </Text>
              <Text style={styles.kpiMicro}>
                Active {kpis.production.activeBatchesCount} · Done {kpis.production.completedBatchesCount} · Planned{' '}
                {formatKg(kpis.production.plannedProductionKg)} · Raw Used {formatKg(kpis.production.rawMaterialsConsumedKg)}
              </Text>
            </Pressable>

            {/* Card 4: Preservation & Maturation */}
            <Pressable
              onPress={() => router.push('/manufacturer/newPreservationManagement')}
              accessibilityRole="button"
              accessibilityLabel="Preservation and Maturation KPI, open Preservation Management"
              style={({ pressed }) => [
                styles.kpiCard,
                { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.kpiTopRow}>
                <Ionicons name="time-outline" size={18} color="#D97706" />
                <Text style={[styles.stageTag, { color: '#92400E', borderColor: '#FDE68A', backgroundColor: BrandPalette.white }]}>
                  CURING
                </Text>
              </View>
              <Text style={styles.kpiLabel}>Preservation & Maturation</Text>
              <Text style={[styles.kpiHero, { color: '#B45309' }]}>{formatKg(kpis.preservation.quantityMaturingKg)}</Text>
              <Text style={styles.kpiCaption}>
                {kpis.preservation.totalUnderPreservation} batches curing · Overdue {kpis.preservation.overdueBatchesCount}
              </Text>
              <Text style={styles.kpiMicro}>
                Completed {formatKg(kpis.preservation.maturationCompletedKg)} · Pending{' '}
                {formatKg(kpis.preservation.maturationPendingKg)}
              </Text>
            </Pressable>

            {/* Card 5: Quality Check */}
            <Pressable
              onPress={() => router.push('/manufacturer/newQualityFinishedStock')}
              accessibilityRole="button"
              accessibilityLabel="Quality Check KPI, open Quality Check and Finished Stock"
              style={({ pressed }) => [
                styles.kpiCard,
                { borderColor: BrandPalette.borderPurple, backgroundColor: BrandPalette.purpleSoft },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.kpiTopRow}>
                <Ionicons name="shield-checkmark-outline" size={18} color={BrandPalette.purple} />
                <Text style={[styles.stageTag, { color: BrandPalette.purpleDark, borderColor: BrandPalette.borderPurple, backgroundColor: BrandPalette.white }]}>QA</Text>
              </View>
              <Text style={styles.kpiLabel}>Quality Check</Text>
              <Text style={[styles.kpiHero, { color: BrandPalette.purple }]}>{formatKg(kpis.qualityCheck.qaApprovedKg)}</Text>
              <Text style={styles.kpiCaption}>
                QA approved · Awaiting {formatKg(kpis.qualityCheck.awaitingInspectionKg)}
              </Text>
              <Text style={styles.kpiMicro}>
                On Hold {formatKg(kpis.qualityCheck.onHoldKg)} · Rejected {formatKg(kpis.qualityCheck.rejectedKg)}
              </Text>
            </Pressable>

            {/* Card 6: Finished Goods Inventory */}
            <Pressable
              onPress={() => router.push('/manufacturer/newCustomerExploreStock')}
              accessibilityRole="button"
              accessibilityLabel="Finished Goods Inventory KPI, open Customer Explore Stock"
              style={({ pressed }) => [
                styles.kpiCard,
                { borderColor: BrandPalette.borderPurple, backgroundColor: '#EDE9FE' },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.kpiTopRow}>
                <Ionicons name="cube-outline" size={18} color={BrandPalette.purpleDark} />
                <Text style={[styles.stageTag, { color: BrandPalette.purpleDeep, borderColor: BrandPalette.borderPurple, backgroundColor: BrandPalette.white }]}>
                  SALEABLE
                </Text>
              </View>
              <Text style={styles.kpiLabel}>Finished Goods</Text>
              <Text style={[styles.kpiHero, { color: BrandPalette.purpleDark }]}>{formatKg(kpis.finishedGoods.saleableStockKg)}</Text>
              <Text style={styles.kpiCaption}>
                QA-approved saleable · OOS {kpis.finishedGoods.outOfStockProductCount}/{kpis.finishedGoods.totalCatalogProducts}
              </Text>
              <Text style={styles.kpiMicro}>
                QA Total {formatKg(kpis.finishedGoods.totalQaApprovedKg)} · Res {formatKg(kpis.finishedGoods.reservedForOrdersKg)} · Sold{' '}
                {formatKg(kpis.finishedGoods.soldStockKg)}
              </Text>
            </Pressable>
          </View>

          {/* 8-Stage Manufacturing Pipeline Visualization */}
          <View style={styles.pipelineSection}>
            <View style={styles.sectionHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionHeading}>8-Stage Material-to-Pickle Flow</Text>
                <Text style={styles.sectionSub}>
                  Raw materials (Steps 1–3) and finished pickle output (Steps 4–8) are strictly separated
                </Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pipelineScroll}>
              {dashboard.pipeline.map((stage, idx) => {
                const isRaw = stage.weightClass === 'RAW_MATERIAL';
                return (
                  <React.Fragment key={stage.id}>
                    <Pressable
                      onPress={() => router.push(stage.route as any)}
                      accessibilityRole="button"
                      accessibilityLabel={`Stage ${stage.stepNumber}: ${stage.title}`}
                      style={({ pressed }) => [styles.stageCard, pressed && styles.pressed]}
                    >
                      <View style={styles.stageTop}>
                        <Text style={styles.stageStep}>STEP {stage.stepNumber}</Text>
                        <View
                          style={[
                            styles.weightBadge,
                            isRaw ? styles.weightBadgeRaw : styles.weightBadgeFinished,
                          ]}
                        >
                          <Text style={styles.weightBadgeText}>{isRaw ? 'RAW MATERIAL' : 'FINISHED PICKLE'}</Text>
                        </View>
                      </View>
                      <Text style={styles.stageTitle} numberOfLines={2}>
                        {stage.title}
                      </Text>
                      <Text style={styles.stageQty}>{formatKg(stage.quantityKg)}</Text>
                      <Text style={styles.stageMeta}>
                        Active: {stage.activeCount} · Done: {formatKg(stage.completedKg)}
                      </Text>
                      <Text style={styles.stageMeta}>Pending: {formatKg(stage.pendingKg)}</Text>
                    </Pressable>
                    {idx < dashboard.pipeline.length - 1 ? (
                      <View style={styles.pipelineArrow}>
                        <Ionicons name="arrow-forward" size={14} color={Burgundy.goldLight} />
                      </View>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </ScrollView>
          </View>

          {/* Segmented Deep-Dive Analytics Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll}>
            <View style={styles.tabsRow}>
              {ANALYTICS_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setActiveTab(tab.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${tab.label} analytics`}
                    testID={`analytics-tab-${tab.id}`}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Ionicons
                      name={tab.icon}
                      size={14}
                      color={active ? BrandPalette.white : BrandPalette.textSecondary}
                    />
                    <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{tab.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          {/* TAB 1: HISTORICAL TRENDS, WASTAGE & EFFICIENCY */}
          {activeTab === 'trends' && (
            <View style={styles.tabBody}>
              <NewHistoricalTrendsChart data={dashboard.historicalTrends} />

              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Wastage & Rejection Breakdown (Strictly Separated)</Text>
                <Text style={styles.panelSub}>
                  Pre-production raw rejection, in-process production loss, and finished QA rejection are never blended.
                </Text>
                <View style={styles.threeColRow}>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Raw Material Rej.</Text>
                    <Text style={[styles.miniMetricVal, { color: '#C2410C' }]}>
                      {formatKg(dashboard.wastageEfficiency.rawMaterialRejectionKg)}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Production Waste</Text>
                    <Text style={[styles.miniMetricVal, { color: '#DC2626' }]}>
                      {formatKg(dashboard.wastageEfficiency.productionWastageKg)}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Finished QA Rej.</Text>
                    <Text style={[styles.miniMetricVal, { color: BrandPalette.purple }]}>
                      {formatKg(dashboard.wastageEfficiency.finishedQaRejectionKg)}
                    </Text>
                  </View>
                </View>

                <View style={styles.divider} />

                <Text style={styles.panelTitle}>Production Efficiency & Batch Yield</Text>
                <View style={styles.threeColRow}>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Recipe vs Actual Input</Text>
                    <Text style={styles.miniMetricVal}>
                      {formatKg(dashboard.wastageEfficiency.recipeRequirementInputKg)} →{' '}
                      {formatKg(dashboard.wastageEfficiency.actualInputConsumedKg)}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Planned vs Actual Out</Text>
                    <Text style={styles.miniMetricVal}>
                      {formatKg(dashboard.wastageEfficiency.plannedOutputKg)} →{' '}
                      {formatKg(dashboard.wastageEfficiency.actualOutputKg)}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Batch Yield %</Text>
                    <Text style={[styles.miniMetricVal, { color: Burgundy.goldLight }]}>
                      {dashboard.wastageEfficiency.batchYieldPct !== null
                        ? `${dashboard.wastageEfficiency.batchYieldPct}%`
                        : 'Pending data'}
                    </Text>
                  </View>
                </View>
              </View>

              {dashboard.dataGaps.length > 0 && (
                <View style={styles.infoNoteBox}>
                  <Ionicons name="information-circle-outline" size={16} color={Burgundy.goldLight} />
                  <View style={{ flex: 1, gap: 3 }}>
                    {dashboard.dataGaps.map((note, i) => (
                      <Text key={i} style={styles.infoNoteText}>
                        {note}
                      </Text>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* TAB 2: PROCUREMENT ANALYTICS */}
          {activeTab === 'procurement' && (
            <View style={styles.tabBody}>
              <NewHorizontalBarChart
                title="Ordered vs Received by Ingredient (kg)"
                subtitle="Gold = Ordered · Green = Physically Received"
                data={dashboard.procurement.orderedVsReceived}
                primaryColor={Burgundy.gold}
                secondaryColor="#34D399"
                primaryLabel="Ordered"
                secondaryLabel="Received"
                showSecondary
              />
              <NewHorizontalBarChart
                title="Procurement Volume by Supplier (kg)"
                data={dashboard.procurement.bySupplier}
                primaryColor="#60A5FA"
              />
              <NewVerticalColumnChart
                title="Monthly Raw Material Procurement Trend (kg)"
                data={dashboard.procurement.monthlyTrend}
                barColor="#60A5FA"
              />

              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Procurement Orders & Requirements ({dashboard.procurement.rows.length})</Text>
                {dashboard.procurement.rows.length === 0 ? (
                  <Text style={styles.emptyTableText}>No procurement orders or supplier requests in this date window.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View>
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, { width: 120 }]}>Ingredient</Text>
                        <Text style={[styles.th, { width: 115 }]}>Supplier</Text>
                        <Text style={[styles.th, { width: 68 }]}>Req</Text>
                        <Text style={[styles.th, { width: 68 }]}>Supp Acc</Text>
                        <Text style={[styles.th, { width: 68 }]}>Disp</Text>
                        <Text style={[styles.th, { width: 68 }]}>Recv</Text>
                        <Text style={[styles.th, { width: 68 }]}>Acc/Rej</Text>
                        <Text style={[styles.th, { width: 68 }]}>Pending</Text>
                        <Text style={[styles.th, { width: 105 }]}>Status</Text>
                      </View>
                      {dashboard.procurement.rows.slice(0, 25).map((r) => (
                        <View key={r.id} style={styles.tableDataRow}>
                          <Text style={[styles.tdStrong, { width: 120 }]} numberOfLines={1}>
                            {r.ingredientName}
                          </Text>
                          <Text style={[styles.td, { width: 115 }]} numberOfLines={1}>
                            {r.supplierName}
                          </Text>
                          <Text style={[styles.td, { width: 68 }]}>{r.requestedKg}</Text>
                          <Text style={[styles.td, { width: 68 }]}>{r.supplierAcceptedKg}</Text>
                          <Text style={[styles.td, { width: 68 }]}>{r.dispatchedKg}</Text>
                          <Text style={[styles.td, { width: 68 }]}>{r.receivedKg}</Text>
                          <Text style={[styles.td, { width: 68 }]}>
                            {r.acceptedKg}/{r.rejectedKg}
                          </Text>
                          <Text style={[styles.td, { width: 68 }]}>{r.pendingKg}</Text>
                          <Text style={[styles.tdStatus, { width: 105 }]} numberOfLines={1}>
                            {r.poStatus}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>
            </View>
          )}

          {/* TAB 3: RAW MATERIAL INVENTORY ANALYTICS */}
          {activeTab === 'rawStock' && (
            <View style={styles.tabBody}>
              {(dashboard.rawInventory.lowStockWarnings.length > 0 ||
                dashboard.rawInventory.zeroStockIngredients.length > 0) && (
                <View style={styles.warningCard}>
                  <Ionicons name="alert-circle" size={18} color="#B45309" />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.warningTitle}>
                      Stock Attention: {dashboard.rawInventory.lowStockWarnings.length} Low-Stock ·{' '}
                      {dashboard.rawInventory.zeroStockIngredients.length} Zero-Stock
                    </Text>
                    <Text style={styles.warningSub}>
                      {[...dashboard.rawInventory.zeroStockIngredients, ...dashboard.rawInventory.lowStockWarnings]
                        .slice(0, 6)
                        .map((i) => `${i.ingredientName} (${i.availableKg} ${i.unit})`)
                        .join(' · ')}
                    </Text>
                  </View>
                </View>
              )}

              <NewStockMovementChart movement={dashboard.rawInventory.stockMovement} />

              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>
                  Ingredient-Wise Raw Stock ({dashboard.rawInventory.rows.length})
                </Text>
                {dashboard.rawInventory.rows.length === 0 ? (
                  <Text style={styles.emptyTableText}>No raw material lots recorded yet.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View>
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, { width: 130 }]}>Ingredient</Text>
                        <Text style={[styles.th, { width: 72 }]}>Recv</Text>
                        <Text style={[styles.th, { width: 72 }]}>Reserved</Text>
                        <Text style={[styles.th, { width: 72 }]}>Consumed</Text>
                        <Text style={[styles.th, { width: 76 }]}>Available</Text>
                        <Text style={[styles.th, { width: 82 }]}>Status</Text>
                        <Text style={[styles.th, { width: 135 }]}>Suppliers / Lots</Text>
                      </View>
                      {dashboard.rawInventory.rows.map((r) => (
                        <View key={r.ingredientName} style={styles.tableDataRow}>
                          <Text style={[styles.tdStrong, { width: 130 }]} numberOfLines={1}>
                            {r.ingredientName}
                          </Text>
                          <Text style={[styles.td, { width: 72 }]}>
                            {r.totalReceivedKg} {r.unit}
                          </Text>
                          <Text style={[styles.td, { width: 72 }]}>{r.reservedKg}</Text>
                          <Text style={[styles.td, { width: 72 }]}>{r.consumedKg}</Text>
                          <Text style={[styles.tdStrong, { width: 76, color: BrandPalette.emeraldDark }]}>
                            {r.availableKg} {r.unit}
                          </Text>
                          <Text
                            style={[
                              styles.tdStatus,
                              {
                                width: 82,
                                color:
                                  r.status === 'Zero Stock'
                                    ? '#DC2626'
                                    : r.status === 'Low Stock'
                                    ? '#B45309'
                                    : BrandPalette.emeraldDark,
                              },
                            ]}
                          >
                            {r.status}
                          </Text>
                          <Text style={[styles.td, { width: 135 }]} numberOfLines={1}>
                            {r.suppliers.join(', ') || r.lotCodes.join(', ') || '—'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>

              {dashboard.rawInventory.recentMovements.length > 0 && (
                <View style={styles.panelCard}>
                  <Text style={styles.panelTitle}>Recent Raw Material Ledger Movements</Text>
                  <View style={{ gap: 8, marginTop: 4 }}>
                    {dashboard.rawInventory.recentMovements.slice(0, 8).map((m) => (
                      <View key={m.id} style={styles.ledgerRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tdStrong}>
                            {m.ingredientName} · {m.transactionType}
                          </Text>
                          <Text style={styles.ledgerSub}>
                            Ref: {m.referenceId || '—'} · Balance: {m.previousBalance} → {m.newBalance} {m.unit}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.tdStrong,
                            { color: m.quantity >= 0 ? '#34D399' : '#FB923C' },
                          ]}
                        >
                          {m.quantity >= 0 ? `+${m.quantity}` : m.quantity} {m.unit}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
          )}

          {/* TAB 4: PRODUCTION ANALYTICS */}
          {activeTab === 'production' && (
            <View style={styles.tabBody}>
              <NewHorizontalBarChart
                title="Actual vs Planned Production by Pickle (kg)"
                subtitle="Gold = Actual Output · Amber-Soft = Planned Target"
                data={dashboard.production.plannedVsActual}
                primaryColor={Burgundy.gold}
                secondaryColor="#94A3B8"
                primaryLabel="Actual"
                secondaryLabel="Planned"
                showSecondary
              />
              <NewVerticalColumnChart
                title="Monthly Pickle Production Output (kg)"
                data={dashboard.production.monthlyOutput}
                barColor="#F59E0B"
              />
              <NewHorizontalBarChart
                title="Raw Material Consumption by Ingredient (kg)"
                data={dashboard.production.consumptionByIngredient}
                primaryColor="#FB7185"
              />
              <NewHorizontalBarChart
                title="Production Batch Status Distribution"
                data={dashboard.production.statusDistribution}
                primaryColor="#A78BFA"
              />

              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Production Batches ({dashboard.production.rows.length})</Text>
                {dashboard.production.rows.length === 0 ? (
                  <Text style={styles.emptyTableText}>No production batches recorded in this period.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View>
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, { width: 112 }]}>Batch ID</Text>
                        <Text style={[styles.th, { width: 125 }]}>Pickle</Text>
                        <Text style={[styles.th, { width: 115 }]}>Recipe</Text>
                        <Text style={[styles.th, { width: 70 }]}>Plan In</Text>
                        <Text style={[styles.th, { width: 70 }]}>Act In</Text>
                        <Text style={[styles.th, { width: 72 }]}>Plan Out</Text>
                        <Text style={[styles.th, { width: 72 }]}>Act Out</Text>
                        <Text style={[styles.th, { width: 105 }]}>Status</Text>
                        <Text style={[styles.th, { width: 85 }]}>Started</Text>
                      </View>
                      {dashboard.production.rows.slice(0, 25).map((b) => (
                        <View key={b.batchId} style={styles.tableDataRow}>
                          <Text style={[styles.tdStrong, { width: 112 }]} numberOfLines={1}>
                            {b.batchId}
                          </Text>
                          <Text style={[styles.td, { width: 125 }]} numberOfLines={1}>
                            {b.productName}
                          </Text>
                          <Text style={[styles.td, { width: 115 }]} numberOfLines={1}>
                            {b.recipeLabel}
                          </Text>
                          <Text style={[styles.td, { width: 70 }]}>{b.plannedInputKg} kg</Text>
                          <Text style={[styles.td, { width: 70 }]}>{b.actualConsumptionKg} kg</Text>
                          <Text style={[styles.td, { width: 72 }]}>{b.plannedOutputKg} kg</Text>
                          <Text style={[styles.tdStrong, { width: 72, color: Burgundy.goldLight }]}>
                            {b.actualOutputKg} kg
                          </Text>
                          <Text style={[styles.tdStatus, { width: 105 }]} numberOfLines={1}>
                            {b.status}
                          </Text>
                          <Text style={[styles.td, { width: 85 }]}>{b.startDate || '—'}</Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>
            </View>
          )}

          {/* TAB 5: PRESERVATION & QUALITY CHECK ANALYTICS */}
          {activeTab === 'preservationQa' && (
            <View style={styles.tabBody}>
              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Preservation & Maturation Summary</Text>
                <View style={styles.fourColRow}>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Maturing</Text>
                    <Text style={[styles.miniMetricVal, { color: Burgundy.goldLight }]}>
                      {dashboard.preservation.maturingCount}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Completed</Text>
                    <Text style={[styles.miniMetricVal, { color: '#34D399' }]}>
                      {dashboard.preservation.completedCount}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Pending</Text>
                    <Text style={styles.miniMetricVal}>{dashboard.preservation.pendingCount}</Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Overdue</Text>
                    <Text style={[styles.miniMetricVal, { color: '#F87171' }]}>
                      {dashboard.preservation.overdueCount}
                    </Text>
                  </View>
                </View>

                {dashboard.preservation.rows.length === 0 ? (
                  <Text style={styles.emptyTableText}>No preservation batches recorded in this period.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                    <View>
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, { width: 108 }]}>Batch</Text>
                        <Text style={[styles.th, { width: 120 }]}>Pickle</Text>
                        <Text style={[styles.th, { width: 72 }]}>Curing</Text>
                        <Text style={[styles.th, { width: 86 }]}>Start</Text>
                        <Text style={[styles.th, { width: 86 }]}>Expected</Text>
                        <Text style={[styles.th, { width: 112 }]}>Status</Text>
                      </View>
                      {dashboard.preservation.rows.map((p) => (
                        <View key={p.id} style={styles.tableDataRow}>
                          <Text style={[styles.tdStrong, { width: 108 }]} numberOfLines={1}>
                            {p.batchId}
                          </Text>
                          <Text style={[styles.td, { width: 120 }]} numberOfLines={1}>
                            {p.pickleName}
                          </Text>
                          <Text style={[styles.td, { width: 72 }]}>{p.actualOutputKg} kg</Text>
                          <Text style={[styles.td, { width: 86 }]}>{p.startDate || '—'}</Text>
                          <Text
                            style={[
                              styles.td,
                              { width: 86, color: p.isOverdue ? '#DC2626' : BrandPalette.textSecondary },
                            ]}
                          >
                            {p.expectedCompletionDate || '—'}
                          </Text>
                          <Text
                            style={[
                              styles.tdStatus,
                              { width: 112, color: p.isOverdue ? '#DC2626' : BrandPalette.blue },
                            ]}
                            numberOfLines={1}
                          >
                            {p.isOverdue ? `OVERDUE · ${p.status}` : p.status}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>

              <NewHorizontalBarChart
                title="Quality Inspection Breakdown (kg)"
                subtitle="Only QA-approved released batches enter Customer Explore saleable stock"
                data={dashboard.qualityCheck.summaryChart}
                primaryColor={BrandPalette.purple}
              />

              <View style={styles.panelCard}>
                <Text style={styles.panelTitle}>Quality Check Ledger ({dashboard.qualityCheck.rows.length})</Text>
                {dashboard.qualityCheck.rows.length === 0 ? (
                  <Text style={styles.emptyTableText}>No batches submitted to QA inspection in this period.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View>
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, { width: 108 }]}>Batch</Text>
                        <Text style={[styles.th, { width: 120 }]}>Product</Text>
                        <Text style={[styles.th, { width: 68 }]}>Subm.</Text>
                        <Text style={[styles.th, { width: 68 }]}>Appr.</Text>
                        <Text style={[styles.th, { width: 62 }]}>Rej.</Text>
                        <Text style={[styles.th, { width: 64 }]}>Hold</Text>
                        <Text style={[styles.th, { width: 84 }]}>Date</Text>
                        <Text style={[styles.th, { width: 110 }]}>Status</Text>
                      </View>
                      {dashboard.qualityCheck.rows.map((q) => (
                        <View key={q.batchId} style={styles.tableDataRow}>
                          <Text style={[styles.tdStrong, { width: 108 }]} numberOfLines={1}>
                            {q.batchId}
                          </Text>
                          <Text style={[styles.td, { width: 120 }]} numberOfLines={1}>
                            {q.productName}
                          </Text>
                          <Text style={[styles.td, { width: 68 }]}>{q.submittedKg} kg</Text>
                          <Text style={[styles.tdStrong, { width: 68, color: BrandPalette.emeraldDark }]}>{q.approvedKg} kg</Text>
                          <Text style={[styles.td, { width: 62, color: '#DC2626' }]}>{q.rejectedKg}</Text>
                          <Text style={[styles.td, { width: 64 }]}>{q.onHoldKg}</Text>
                          <Text style={[styles.td, { width: 84 }]}>{q.inspectionDate || '—'}</Text>
                          <Text style={[styles.tdStatus, { width: 110 }]} numberOfLines={1}>
                            {q.qualityStatus}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>
            </View>
          )}

          {/* TAB 6: FINISHED GOODS INVENTORY ANALYTICS (ALL 56 PICKLES) */}
          {activeTab === 'finishedGoods' && (
            <View style={styles.tabBody}>
              <View style={styles.panelCard}>
                <View style={styles.sectionHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.panelTitle}>
                      Finished Goods Catalog ({dashboard.finishedGoods.rows.length} Pickles)
                    </Text>
                    <Text style={styles.panelSub}>
                      Synchronized live with QA lots & Out-of-Stock Management
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => router.push('/manufacturer/newOutStockManagement')}
                    accessibilityRole="button"
                    accessibilityLabel="Open Out of Stock Management"
                    style={({ pressed }) => [styles.smallLinkBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.smallLinkText}>OOS Control →</Text>
                  </Pressable>
                </View>

                <View style={styles.fourColRow}>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Out of Stock</Text>
                    <Text style={[styles.miniMetricVal, { color: '#DC2626' }]}>
                      {dashboard.finishedGoods.outOfStockProducts.length}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Low Stock</Text>
                    <Text style={[styles.miniMetricVal, { color: '#B45309' }]}>
                      {dashboard.finishedGoods.lowStockProducts.length}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Await Release</Text>
                    <Text style={[styles.miniMetricVal, { color: BrandPalette.blue }]}>
                      {dashboard.finishedGoods.awaitingReleaseProducts.length}
                    </Text>
                  </View>
                  <View style={styles.miniMetricBox}>
                    <Text style={styles.miniMetricLabel}>Saleable kg</Text>
                    <Text style={[styles.miniMetricVal, { color: BrandPalette.emeraldDark }]}>
                      {formatKg(dashboard.kpis.finishedGoods.saleableStockKg)}
                    </Text>
                  </View>
                </View>

                {/* Search & Availability Filter */}
                <View style={styles.searchBox}>
                  <Ionicons name="search-outline" size={16} color={BrandPalette.textMuted} />
                  <TextInput
                    value={finishedSearch}
                    onChangeText={setFinishedSearch}
                    placeholder="Search all 56 pickles by name or category..."
                    placeholderTextColor={BrandPalette.textMuted}
                    accessibilityLabel="Search finished pickle inventory"
                    style={styles.searchInput}
                  />
                  {finishedSearch.length > 0 ? (
                    <Pressable
                      onPress={() => setFinishedSearch('')}
                      accessibilityRole="button"
                      accessibilityLabel="Clear finished goods search"
                    >
                      <Ionicons name="close-circle" size={16} color={BrandPalette.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                  <View style={styles.presetRow}>
                    {(['all', 'Available', 'Low Stock', 'Out of Stock', 'Awaiting Release'] as const).map((status) => {
                      const active = finishedFilter === status;
                      return (
                        <Pressable
                          key={status}
                          onPress={() => setFinishedFilter(status)}
                          accessibilityRole="button"
                          accessibilityLabel={`Filter finished products by ${status}`}
                          style={[styles.presetChip, active && styles.presetChipActive]}
                        >
                          <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                            {status === 'all' ? 'All Products' : status}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>

                {filteredFinishedProducts.length === 0 ? (
                  <Text style={styles.emptyTableText}>No pickle products match your search or filter.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View>
                      <View style={styles.tableHeaderRow}>
                        <Text style={[styles.th, { width: 150 }]}>Pickle Product</Text>
                        <Text style={[styles.th, { width: 68 }]}>Prod kg</Text>
                        <Text style={[styles.th, { width: 68 }]}>QA kg</Text>
                        <Text style={[styles.th, { width: 64 }]}>Res kg</Text>
                        <Text style={[styles.th, { width: 64 }]}>Sold kg</Text>
                        <Text style={[styles.th, { width: 88 }]}>Saleable</Text>
                        <Text style={[styles.th, { width: 105 }]}>Availability</Text>
                      </View>
                      {filteredFinishedProducts.map((p) => (
                        <View key={p.productId || p.pickleName} style={styles.tableDataRow}>
                          <Text style={[styles.tdStrong, { width: 150 }]} numberOfLines={1}>
                            {p.pickleName}
                          </Text>
                          <Text style={[styles.td, { width: 68 }]}>{p.producedKg}</Text>
                          <Text style={[styles.td, { width: 68 }]}>{p.qaApprovedKg}</Text>
                          <Text style={[styles.td, { width: 64 }]}>{p.reservedKg}</Text>
                          <Text style={[styles.td, { width: 64 }]}>{p.soldKg}</Text>
                          <Text style={[styles.tdStrong, { width: 88, color: BrandPalette.emeraldDark }]}>
                            {p.saleableStockKg} kg{p.saleableJars > 0 ? ` (${p.saleableJars})` : ''}
                          </Text>
                          <Text
                            style={[
                              styles.tdStatus,
                              {
                                width: 105,
                                color:
                                  p.availability === 'Out of Stock'
                                    ? '#DC2626'
                                    : p.availability === 'Low Stock'
                                    ? '#B45309'
                                    : p.availability === 'Awaiting Release'
                                    ? BrandPalette.blue
                                    : BrandPalette.emeraldDark,
                              },
                            ]}
                          >
                            {p.manualOutOfStock ? 'OOS (Manual)' : p.availability}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                )}
              </View>
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    borderRadius: Radii.xl,
    padding: 16,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    gap: 10,
    ...Shadows.card,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    lineHeight: 22,
    color: BrandPalette.textDark,
  },
  subtitle: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: BrandPalette.textSecondary,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderEmerald,
  },
  livePillSyncing: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  livePillError: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  liveDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 4,
    backgroundColor: BrandPalette.emerald,
  },
  liveText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: BrandPalette.emeraldDeep,
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: BrandPalette.textMuted,
  },
  unitBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
  },
  unitBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: BrandPalette.blueDark,
    letterSpacing: 0.6,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 2,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: '#F8FAFC',
  },
  presetChipActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  presetChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.textSecondary,
  },
  presetChipTextActive: {
    color: BrandPalette.white,
  },
  customRangeBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    padding: 10,
    gap: 8,
  },
  customInputsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  dateField: {
    flex: 1,
    gap: 3,
  },
  dateLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: BrandPalette.textMuted,
  },
  dateInput: {
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: BrandPalette.white,
    color: BrandPalette.textDark,
    fontFamily: Fonts.sans,
    fontSize: 12,
    paddingHorizontal: 9,
  },
  applyBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: BrandPalette.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.white,
  },
  validationErr: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#DC2626',
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 6,
  },
  stateTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.textDark,
  },
  stateSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: BrandPalette.textMuted,
    textAlign: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: '#991B1B',
  },
  errorSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#B91C1C',
  },
  retryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blue,
  },
  retryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: BrandPalette.white,
  },
  contentStack: {
    gap: 14,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 148,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  kpiTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  stageTag: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 0.7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    borderWidth: 1,
    overflow: 'hidden',
  },
  kpiLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textSecondary,
  },
  kpiHero: {
    fontFamily: Fonts.sansBold,
    fontSize: 22,
    letterSpacing: -0.3,
    marginVertical: 1,
  },
  kpiCaption: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textDark,
    lineHeight: 15,
  },
  kpiMicro: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: BrandPalette.textMuted,
    lineHeight: 14,
  },
  pipelineSection: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: BrandPalette.textDark,
  },
  sectionSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textMuted,
  },
  pipelineScroll: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  stageCard: {
    width: 158,
    borderRadius: 14,
    padding: 11,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    gap: 4,
  },
  stageTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  stageStep: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    color: BrandPalette.blue,
    letterSpacing: 0.5,
  },
  weightBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
  },
  weightBadgeRaw: {
    backgroundColor: BrandPalette.emeraldSoft,
  },
  weightBadgeFinished: {
    backgroundColor: BrandPalette.purpleSoft,
  },
  weightBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 8,
    color: BrandPalette.textDark,
    letterSpacing: 0.4,
  },
  stageTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.textDark,
    minHeight: 30,
  },
  stageQty: {
    fontFamily: Fonts.sansBold,
    fontSize: 16,
    color: BrandPalette.blue,
  },
  stageMeta: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: BrandPalette.textMuted,
  },
  pipelineArrow: {
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsScroll: {
    marginHorizontal: -2,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: '#F8FAFC',
  },
  tabBtnActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  tabBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: BrandPalette.textSecondary,
  },
  tabBtnTextActive: {
    color: BrandPalette.white,
  },
  tabBody: {
    gap: 10,
  },
  panelCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 8,
  },
  panelTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: BrandPalette.textDark,
  },
  panelSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textMuted,
    lineHeight: 15,
  },
  threeColRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fourColRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  miniMetricBox: {
    flex: 1,
    minWidth: 82,
    borderRadius: 10,
    padding: 9,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    gap: 3,
  },
  miniMetricLabel: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: BrandPalette.textMuted,
  },
  miniMetricVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.textDark,
  },
  divider: {
    height: 1,
    backgroundColor: BrandPalette.borderLight,
    marginVertical: 4,
  },
  infoNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
  },
  infoNoteText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textSecondary,
    lineHeight: 15,
  },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warningTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#92400E',
  },
  warningSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#B45309',
    lineHeight: 15,
  },
  tableHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: BrandPalette.borderLight,
    paddingBottom: 6,
    marginBottom: 4,
    gap: 6,
  },
  th: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: BrandPalette.blueDark,
  },
  tableDataRow: {
    flexDirection: 'row',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: 6,
    alignItems: 'center',
  },
  td: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textSecondary,
  },
  tdStrong: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.textDark,
  },
  tdStatus: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: BrandPalette.blue,
  },
  emptyTableText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textMuted,
    paddingVertical: 8,
  },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  ledgerSub: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: BrandPalette.textMuted,
    marginTop: 2,
  },
  smallLinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
  },
  smallLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.blueDark,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    backgroundColor: BrandPalette.white,
    paddingHorizontal: 11,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: BrandPalette.textDark,
  },
  pressed: { opacity: 0.88 },
});
