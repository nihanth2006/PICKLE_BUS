import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, StatusTone, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { useAppStore } from '@/store/useAppStore';
import {
  buildDemandForecastReport,
  ForecastConfidence,
  ProductDemandForecast,
} from '@/services/demandForecastingEngine';
import { translateStatus, useTranslation } from '@/lib/i18n';

const SAFETY_STOCK_OPTIONS = [
  { label: '0%', value: 0 },
  { label: '10%', value: 0.1 },
  { label: '15%', value: 0.15 },
  { label: '20%', value: 0.2 },
] as const;

function confidenceTone(conf: ForecastConfidence): StatusTone {
  if (conf === 'High') return 'green';
  if (conf === 'Medium') return 'amber';
  if (conf === 'Low') return 'blue';
  return 'grey';
}

export default function ManufacturerDemandForecastingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const digitizedNotebooks = useAppStore((s) => s.digitizedNotebooks);
  const customerOrders = useAppStore((s) => s.customerOrders);
  const customerProducts = useAppStore((s) => s.customerProducts);
  const pickleRecipes = useAppStore((s) => s.pickleRecipes);
  const inventoryLots = useAppStore((s) => s.inventoryLots);
  const finishedGoods = useAppStore((s) => s.finishedGoods);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const batches = useAppStore((s) => s.batches);
  const supplierOrders = useAppStore((s) => s.supplierOrders);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const updateNotebookApprovalStatus = useAppStore(
    (s) => s.updateNotebookApprovalStatus
  );
  const prefillBatchDraftFromForecast = useAppStore(
    (s) => s.prefillBatchDraftFromForecast
  );

  const [safetyStockPct, setSafetyStockPct] = useState<number>(0.15);
  const [customBatchKgMap, setCustomBatchKgMap] = useState<Record<string, string>>({});
  const [expandedProductIds, setExpandedProductIds] = useState<Record<string, boolean>>({});

  const forecast = useMemo(
    () =>
      buildDemandForecastReport({
        digitizedNotebooks,
        customerOrders,
        customerProducts,
        pickleRecipes,
        inventoryLots,
        finishedGoods,
        finishedInventoryLots,
        batches,
        supplierOrders,
        safetyStockPct,
      }),
    [
      digitizedNotebooks,
      customerOrders,
      customerProducts,
      pickleRecipes,
      inventoryLots,
      finishedGoods,
      finishedInventoryLots,
      batches,
      supplierOrders,
      safetyStockPct,
    ]
  );

  const avatarText =
    (manufacturerProfile?.companyName || 'Sri Lakshmi Foods')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const handleOpenBatchWizard = (item: ProductDemandForecast) => {
    if (!item.approvedRecipeId) {
      showToast(
        `No Approved recipe found for ${item.productName}. Approve a recipe before creating a batch.`
      );
      return;
    }

    const rawInput = customBatchKgMap[item.productId];
    const parsedInput = rawInput !== undefined ? Number(rawInput) : NaN;
    const chosenKg =
      Number.isFinite(parsedInput) && parsedInput > 0
        ? parsedInput
        : item.netRecommendedProductionKg > 0
        ? item.netRecommendedProductionKg
        : item.twoMonthForecastKg;

    if (!chosenKg || chosenKg <= 0) {
      showToast('Enter a positive batch yield (kg) to open the production wizard.');
      return;
    }

    const note = [
      `Demand Forecast (${item.forecastMonth1Label}–${item.forecastMonth2Label}): ${item.twoMonthForecastKg} kg`,
      `Method: ${item.forecastMethod} (${item.confidence} confidence)`,
      `Inventory ${item.availableInventoryKg} kg, Pending Orders ${item.pendingOrdersKg} kg, Safety Stock ${item.safetyStockKg} kg`,
    ].join(' · ');

    const res = prefillBatchDraftFromForecast({
      productId: item.productId,
      recipeId: item.approvedRecipeId,
      recommendedKg: chosenKg,
      forecastSummaryNote: note,
    });

    if (!res.ok) {
      showToast(res.error ?? 'Unable to prefill production batch wizard.');
      return;
    }

    router.push('/manufacturer/newProductionManagement' as any);
  };

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.demandForecasting')} showBack avatarText={avatarText} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* HERO SUMMARY */}
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>
                {t('manufacturer.forecast.heroKicker')} · {forecast.forecastMonth1Label.toUpperCase()} –{' '}
                {forecast.forecastMonth2Label.toUpperCase()}
              </Text>
              <Text style={styles.heroVal}>
                {forecast.totalTwoMonthForecastKg.toLocaleString('en-IN')} {t('units.kg')}
              </Text>
              <Text style={styles.heroSub}>
                {t('manufacturer.forecast.recommendedRun')}:{' '}
                <Text style={{ fontFamily: Fonts.sansBold, color: Burgundy.goldLight }}>
                  {forecast.totalNetRecommendedProductionKg.toLocaleString('en-IN')} {t('units.kg')}
                </Text>
              </Text>
            </View>
            <StatusBadge
              label={`${forecast.deduplication.approvedNotebooksEvaluated} ${t('manufacturer.forecast.approvedLedgers')}`}
              tone="green"
            />
          </View>

          <View style={styles.heroMetricsRow}>
            <View style={styles.heroMiniTile}>
              <Text style={styles.heroMiniLbl}>{t('manufacturer.forecast.historyQty')}</Text>
              <Text style={styles.heroMiniVal}>
                {forecast.totalHistoricalNotebookKg.toLocaleString('en-IN')} {t('units.kg')}
              </Text>
            </View>
            <View style={styles.heroMiniTile}>
              <Text style={styles.heroMiniLbl}>{t('manufacturer.forecast.projectedQty')}</Text>
              <Text style={styles.heroMiniVal}>
                {forecast.totalHistoricalShopKg.toLocaleString('en-IN')} {t('units.kg')}
              </Text>
            </View>
            <View style={styles.heroMiniTile}>
              <Text style={styles.heroMiniLbl}>{t('manufacturer.forecast.totalProjectedKg')}</Text>
              <Text style={styles.heroMiniVal}>
                ₹{forecast.totalHistoricalSalesInr.toLocaleString('en-IN')}
              </Text>
            </View>
          </View>

          <Text style={styles.coverageFoot}>
            {t('manufacturer.forecast.heroSub')}
            {forecast.earliestHistoricalDate && forecast.latestHistoricalDate
              ? ` (${forecast.earliestHistoricalDate} → ${forecast.latestHistoricalDate})`
              : ''}
          </Text>
        </View>

        {/* SAFETY STOCK BUFFER SELECTOR */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Safety Stock & Planning Buffer</Text>
              <Text style={styles.cardSub}>
                Adjust safety stock percentage applied to the 2-month forecast before netting available finished stock and in-progress batches.
              </Text>
            </View>
          </View>
          <View style={styles.chipRow}>
            {SAFETY_STOCK_OPTIONS.map((opt) => {
              const active = Math.abs(safetyStockPct - opt.value) < 0.001;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => setSafetyStockPct(opt.value)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {opt.label} Buffer
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* NOTEBOOK APPROVAL GATE & DEDUPLICATION AUDIT */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepKicker}>{t('manufacturer.forecast.heroTitle')}</Text>
              <Text style={styles.cardTitle}>{t('manufacturer.profile.combinedHistory')}</Text>
              <Text style={styles.cardSub}>
                {forecast.deduplication.unapprovedNotebooksExcluded > 0
                  ? t('manufacturer.forecast.pendingLedgersWarn', {
                      count: forecast.deduplication.unapprovedNotebooksExcluded,
                    })
                  : t('manufacturer.forecast.heroSub')}
              </Text>
            </View>
            <StatusBadge
              label={
                forecast.deduplication.unapprovedNotebooksExcluded > 0
                  ? `${forecast.deduplication.unapprovedNotebooksExcluded} ${translateStatus('PENDING')}`
                  : translateStatus('VERIFIED')
              }
              tone={
                forecast.deduplication.unapprovedNotebooksExcluded > 0 ? 'amber' : 'green'
              }
            />
          </View>

          <View style={styles.auditStatsGrid}>
            <View style={styles.auditStatTile}>
              <Text style={styles.auditStatVal}>
                {forecast.deduplication.approvedNotebooksEvaluated}
              </Text>
              <Text style={styles.auditStatLbl}>{t('manufacturer.forecast.approvedLedgers')}</Text>
            </View>
            <View style={styles.auditStatTile}>
              <Text style={styles.auditStatVal}>
                {forecast.deduplication.unapprovedNotebooksExcluded}
              </Text>
              <Text style={styles.auditStatLbl}>{translateStatus('PENDING')}</Text>
            </View>
            <View style={styles.auditStatTile}>
              <Text style={styles.auditStatVal}>
                {forecast.deduplication.duplicateNotebooksSkipped +
                  forecast.deduplication.duplicateNotebookRowsSkipped +
                  forecast.deduplication.crossSourceOverlapsSkipped}
              </Text>
              <Text style={styles.auditStatLbl}>{translateStatus('BLOCKED')}</Text>
            </View>
          </View>

          {forecast.deduplication.auditNotes.map((note, idx) => (
            <View key={idx} style={styles.auditNoteBox}>
              <Ionicons name="shield-checkmark-outline" size={14} color={Burgundy.goldLight} />
              <Text style={styles.auditNoteText}>{note}</Text>
            </View>
          ))}

          {digitizedNotebooks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>{t('manufacturer.notebookOcr.noImportedYet')}</Text>
              <Text style={styles.emptySub}>
                {t('manufacturer.notebookOcr.subtitle')}
              </Text>
              <Button
                title={t('manufacturer.profile.notebookOcr')}
                variant="turmeric"
                compact
                onPress={() => router.push('/manufacturer/tools/notebook-digitization' as any)}
                style={{ marginTop: 8 }}
              />
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              {digitizedNotebooks.map((nb) => {
                const status = nb.approvalStatus || 'Pending Approval';
                const tone: StatusTone =
                  status === 'Approved' ? 'green' : status === 'Rejected' ? 'red' : 'amber';
                const latestHistory = nb.approvalHistory?.[0];
                return (
                  <View key={nb.id} style={styles.sourceCard}>
                    <View style={styles.sourceHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sourceTitle}>{nb.title}</Text>
                        <Text style={styles.sourceMeta}>
                          Source: {nb.sourceFileName} · {nb.entries.length} rows · ₹
                          {nb.calculatedTotalSales.toLocaleString('en-IN')}
                        </Text>
                        <Text style={styles.sourceMeta}>
                          Confirmed by {nb.confirmedBy || 'Manufacturer'} ({nb.createdAt.slice(0, 10)})
                          {nb.approvedBy
                            ? ` · Approved by ${nb.approvedBy} (${(nb.approvedAt || nb.createdAt).slice(0, 10)})`
                            : ''}
                        </Text>
                        {latestHistory && (
                          <Text style={styles.historyTrace}>
                            History ({nb.approvalHistory?.length ?? 1}): {latestHistory.status} by{' '}
                            {latestHistory.actorName} — {latestHistory.note}
                          </Text>
                        )}
                      </View>
                      <StatusBadge label={translateStatus(status)} tone={tone} />
                    </View>

                    <View style={styles.sourceActions}>
                      {status !== 'Approved' && (
                        <Button
                          title={t('actions.approve')}
                          variant="primary"
                          compact
                          onPress={() => updateNotebookApprovalStatus(nb.id, 'Approved')}
                        />
                      )}
                      {status === 'Approved' && (
                        <Button
                          title={t('actions.reset')}
                          variant="secondary"
                          compact
                          onPress={() =>
                            updateNotebookApprovalStatus(
                              nb.id,
                              'Pending Approval',
                              'Approval revoked by manufacturer; excluded from active forecast'
                            )
                          }
                        />
                      )}
                      {status !== 'Rejected' && (
                        <Button
                          title={t('actions.reject')}
                          variant="ghost"
                          compact
                          onPress={() => updateNotebookApprovalStatus(nb.id, 'Rejected')}
                        />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* MONTH-WISE SALES BREAKDOWN */}
        {forecast.monthlyBreakdown.length > 0 && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.stepKicker}>MONTH-WISE HISTORICAL DEMAND</Text>
            <Text style={styles.cardTitle}>Calendar Month Sales Breakdown (kg)</Text>
            {forecast.monthlyBreakdown.map((m) => (
              <View key={m.monthKey} style={styles.monthRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.monthName}>{m.monthLabel}</Text>
                  <Text style={styles.monthSub}>
                    Notebook: {m.notebookKg} kg · Shop: {m.shopKg} kg · {m.lineCount} entries
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.monthKg}>{m.totalKg.toLocaleString('en-IN')} kg</Text>
                  <Text style={styles.monthSales}>
                    ₹{m.totalSalesInr.toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* PRODUCT-WISE FORECAST & PRODUCTION RECOMMENDATIONS */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t('manufacturer.forecast.skuBreakdownHeading')} ({forecast.productForecasts.length})
          </Text>
        </View>

        {forecast.productForecasts.map((item) => {
          const isExpanded = Boolean(expandedProductIds[item.productId]);
          const customValue =
            customBatchKgMap[item.productId] ??
            String(
              item.netRecommendedProductionKg > 0
                ? item.netRecommendedProductionKg
                : item.twoMonthForecastKg
            );
          const productSampleLines = forecast.normalizedLines
            .filter((l) => l.productId === item.productId)
            .slice(0, 4);

          return (
            <View key={item.productId} style={styles.productCard}>
              <FrostedBackdrop />
              <View style={styles.productHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.productTitle}>{item.productName}</Text>
                  <Text style={styles.productCoverage}>
                    {item.historicalMonthsCount} historical month
                    {item.historicalMonthsCount === 1 ? '' : 's'} ·{' '}
                    {item.earliestSaleDate && item.latestSaleDate
                      ? `${item.earliestSaleDate} → ${item.latestSaleDate}`
                      : 'Pending orders only'}
                  </Text>
                </View>
                <StatusBadge
                  label={`${item.confidence} (${item.confidenceScore}%)`}
                  tone={confidenceTone(item.confidence)}
                />
              </View>

              {/* Forecast Horizon Boxes */}
              <View style={styles.forecastHorizonRow}>
                <View style={styles.horizonTile}>
                  <Text style={styles.horizonLbl}>{item.forecastMonth1Label}</Text>
                  <Text style={styles.horizonVal}>{item.forecastMonth1Kg} kg</Text>
                </View>
                <View style={styles.horizonTile}>
                  <Text style={styles.horizonLbl}>{item.forecastMonth2Label}</Text>
                  <Text style={styles.horizonVal}>{item.forecastMonth2Kg} kg</Text>
                </View>
                <View style={[styles.horizonTile, styles.horizonTileAccent]}>
                  <Text style={styles.horizonLbl}>{t('manufacturer.forecast.projectedQty')}</Text>
                  <Text style={[styles.horizonVal, { color: Burgundy.goldLight }]}>
                    {item.twoMonthForecastKg} {t('units.kg')}
                  </Text>
                </View>
              </View>

              {/* Statistical Method & Source Mix */}
              <View style={styles.methodBox}>
                <Text style={styles.methodTitle}>Method: {item.forecastMethod}</Text>
                <Text style={styles.methodDetail}>{item.forecastMethodDetail}</Text>
                <Text style={styles.methodDetail}>
                  Sources: {item.notebookRowsCount} notebook rows ({item.historicalNotebookKg} kg) +{' '}
                  {item.shopOrderLinesCount} Customer Shop lines ({item.historicalShopKg} kg)
                </Text>
              </View>

              {/* Net Production Math */}
              <View style={styles.mathBox}>
                <Text style={styles.mathTitle}>Production Quantity Calculation</Text>
                {[
                  ['2-Month Forecast Demand', `+ ${item.twoMonthForecastKg} kg`],
                  ['Pending Customer Orders', `+ ${item.pendingOrdersKg} kg`],
                  [
                    `Safety Stock (${Math.round(forecast.safetyStockPct * 100)}%)`,
                    `+ ${item.safetyStockKg} kg`,
                  ],
                  ['Available Finished Inventory', `− ${item.availableInventoryKg} kg`],
                  ['Confirmed In-Progress Batches', `− ${item.confirmedIncomingStockKg} kg`],
                ].map(([label, val]) => (
                  <View key={label} style={styles.mathRow}>
                    <Text style={styles.mathLbl}>{label}</Text>
                    <Text style={styles.mathVal}>{val}</Text>
                  </View>
                ))}
                <View style={styles.mathTotalRow}>
                  <Text style={styles.mathTotalLbl}>{t('manufacturer.forecast.recommendedRun')}</Text>
                  <Text style={styles.mathTotalVal}>
                    {item.netRecommendedProductionKg} {t('units.kg')}
                  </Text>
                </View>
              </View>

              {/* Approved Recipe Raw Material Requirements */}
              {item.approvedRecipeId ? (
                <View style={styles.bomBox}>
                  <Text style={styles.bomTitle}>
                    Raw Material Requirements · {item.approvedRecipeName} ({item.approvedRecipeVersion})
                  </Text>
                  {item.rawMaterialRequirements.length === 0 ? (
                    <Text style={styles.bomEmpty}>
                      No net production required right now — available inventory and incoming batches cover forecast demand.
                    </Text>
                  ) : (
                    item.rawMaterialRequirements.map((rm) => (
                      <View key={rm.ingredientName} style={styles.bomRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.bomIng}>
                            {rm.ingredientName}
                            {rm.isOptional ? ' (Optional)' : ''}
                          </Text>
                          <Text style={styles.bomMeta}>
                            Stock: {rm.availableLotQty} {rm.unit}
                            {rm.incomingPoQty > 0
                              ? ` · Incoming PO: ${rm.incomingPoQty} ${rm.unit}`
                              : ''}
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.bomReq}>
                            {rm.requiredQty} {rm.unit}
                          </Text>
                          {rm.shortfallQty > 0 ? (
                            <Text style={styles.bomShort}>
                              Shortfall: {rm.shortfallQty} {rm.unit}
                            </Text>
                          ) : (
                            <Text style={styles.bomOk}>Covered</Text>
                          )}
                        </View>
                      </View>
                    ))
                  )}
                </View>
              ) : (
                <View style={styles.noRecipeWarn}>
                  <Ionicons name="warning-outline" size={16} color={Burgundy.goldLight} />
                  <Text style={styles.noRecipeText}>
                    No Approved recipe mapped for {item.productName}. Approve a recipe before creating a regular batch.
                  </Text>
                </View>
              )}

              {/* Unit Conversion Audit Toggle */}
              {productSampleLines.length > 0 && (
                <Pressable
                  onPress={() =>
                    setExpandedProductIds((prev) => ({
                      ...prev,
                      [item.productId]: !prev[item.productId],
                    }))
                  }
                  style={styles.auditToggle}
                >
                  <Text style={styles.auditToggleText}>
                    {isExpanded ? 'Hide' : 'Show'} unit conversion & source history (
                    {productSampleLines.length} sample lines)
                  </Text>
                  <Ionicons
                    name={isExpanded ? 'chevron-up' : 'chevron-down'}
                    size={15}
                    color={Burgundy.goldLight}
                  />
                </Pressable>
              )}

              {isExpanded && (
                <View style={styles.traceList}>
                  {productSampleLines.map((line) => (
                    <View key={line.id} style={styles.traceItem}>
                      <Text style={styles.tracePrimary}>
                        {line.isoDate} ·{' '}
                        {line.sourceType === 'approved_notebook'
                          ? `Notebook (${line.sourceTitle})`
                          : line.sourceTitle}
                      </Text>
                      <Text style={styles.traceSub}>
                        {line.conversionNote} · ₹{line.totalAmount.toLocaleString('en-IN')} ·{' '}
                        {line.customerName}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Prefill Create Production Batch CTA */}
              {item.approvedRecipeId && (
                <View style={styles.batchCtaRow}>
                  <View style={{ width: 112 }}>
                    <Text style={styles.inputLbl}>{t('manufacturer.createBatch.targetYieldKg')}</Text>
                    <TextInput
                      value={customValue}
                      onChangeText={(val) =>
                        setCustomBatchKgMap((prev) => ({ ...prev, [item.productId]: val }))
                      }
                      keyboardType="numeric"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.kgInput}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={t('manufacturer.forecast.prefillBatchBtn')}
                      variant="primary"
                      fullWidth
                      leftIcon={<Ionicons name="flask-outline" size={16} color={Burgundy.creamBtnText} />}
                      onPress={() => handleOpenBatchWizard(item)}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    padding: 18,
    paddingBottom: 42,
    gap: 14,
  },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 12,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  heroVal: { fontFamily: Fonts.serif, fontSize: 32, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 2 },
  heroMetricsRow: { flexDirection: 'row', gap: 8 },
  heroMiniTile: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 2,
  },
  heroMiniLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  heroMiniVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  coverageFoot: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 15,
    gap: 10,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  stepKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, lineHeight: 17 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  chipActive: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.gold,
  },
  chipText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamSoft },
  chipTextActive: { color: Burgundy.cream },
  auditStatsGrid: { flexDirection: 'row', gap: 8 },
  auditStatTile: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    alignItems: 'center',
  },
  auditStatVal: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  auditStatLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted, textAlign: 'center' },
  auditNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.sm,
    padding: 9,
  },
  auditNoteText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight, flex: 1 },
  emptyBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 14,
    gap: 4,
  },
  emptyTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, lineHeight: 16 },
  sourceCard: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 12,
    gap: 8,
  },
  sourceHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  sourceTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  sourceMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  historyTrace: { fontFamily: Fonts.sansMedium, fontSize: 10, color: Burgundy.goldLight, marginTop: 3 },
  sourceActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  monthName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  monthSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  monthKg: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  monthSales: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  sectionHeader: { marginTop: 4 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  productCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 15,
    gap: 11,
    ...WebGlassStyle.card(Radii.lg),
  },
  productHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  productTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  productCoverage: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  forecastHorizonRow: { flexDirection: 'row', gap: 8 },
  horizonTile: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    gap: 2,
  },
  horizonTileAccent: {
    backgroundColor: Burgundy.goldSoft,
    borderColor: Burgundy.glassBorderStrong,
  },
  horizonLbl: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.creamMuted },
  horizonVal: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  methodBox: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    padding: 10,
    gap: 3,
  },
  methodTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  methodDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  mathBox: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 11,
    gap: 5,
  },
  mathTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginBottom: 2 },
  mathRow: { flexDirection: 'row', justifyContent: 'space-between' },
  mathLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  mathVal: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.cream },
  mathTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorder,
    paddingTop: 6,
    marginTop: 3,
  },
  mathTotalLbl: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  mathTotalVal: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  bomBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 11,
    gap: 6,
  },
  bomTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  bomEmpty: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  bomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  bomIng: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  bomMeta: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  bomReq: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  bomShort: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.redText },
  bomOk: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.mintText },
  noRecipeWarn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.sm,
    padding: 10,
  },
  noRecipeText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight, flex: 1 },
  auditToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  auditToggleText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  traceList: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    padding: 9,
    gap: 6,
  },
  traceItem: { gap: 1 },
  tracePrimary: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.cream },
  traceSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  batchCtaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 2 },
  inputLbl: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.creamSoft, marginBottom: 3 },
  kgInput: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(Radii.md),
  },
});
