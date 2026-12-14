import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newBatchService } from '@/services/newBatchService';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function NewBatchDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    batchId?: string;
    productId?: string;
    productName?: string;
    recipeId?: string;
    recipeVersion?: string;
    targetKg?: string;
    packageGrams?: string;
    finishedJars?: string;
    manufacturingLocation?: string;
    totalProductionCost?: string;
    costPerJar?: string;
    selectedMarginPct?: string;
    recommendedSellingPricePerJar?: string;
    approvalNotes?: string;
    verifiedBy?: string;
    persistedToSupabase?: string;
  }>();

  const paramBatchId = typeof params.batchId === 'string' ? params.batchId.trim() : '';
  const storeBatches = useAppStore((s) => s.batches);
  const storeMatch = storeBatches.find((b) => b.id === paramBatchId);

  const [dbBatch, setDbBatch] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(paramBatchId));

  useEffect(() => {
    let active = true;
    if (!paramBatchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    newBatchService
      .fetchBatchById(paramBatchId)
      .then((res) => {
        if (!active) return;
        setDbBatch(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paramBatchId]);

  const resolvedBatchId = dbBatch?.batch_id || storeMatch?.id || paramBatchId;
  const productName =
    dbBatch?.pickle_name ||
    storeMatch?.productName ||
    (typeof params.productName === 'string' && params.productName) ||
    'Pickle Production Batch';
  const recipeId =
    dbBatch?.recipe_id ||
    storeMatch?.recipeId ||
    (typeof params.recipeId === 'string' && params.recipeId) ||
    'Standard Master Recipe';
  const recipeVersion =
    dbBatch?.recipe_version ||
    storeMatch?.recipeVersion ||
    (typeof params.recipeVersion === 'string' && params.recipeVersion) ||
    'Recipe v1.0';
  const targetKg =
    Number(dbBatch?.target_kg ?? storeMatch?.targetKg ?? params.targetKg) || 0;
  const packageGrams =
    Number(dbBatch?.package_grams ?? params.packageGrams) || 500;
  const finishedJars =
    Number(dbBatch?.finished_jars ?? params.finishedJars) ||
    (targetKg > 0 && packageGrams > 0 ? Math.floor((targetKg * 1000) / packageGrams) : 0);
  const manufacturingLocation =
    dbBatch?.manufacturing_location ||
    storeMatch?.productionLocation ||
    (typeof params.manufacturingLocation === 'string' && params.manufacturingLocation) ||
    'Jeedimetla Plant, Hyderabad';
  const verifiedBy =
    dbBatch?.verified_by ||
    storeMatch?.operator ||
    (typeof params.verifiedBy === 'string' && params.verifiedBy) ||
    'Manufacturer Supervisor';
  const approvalNotes =
    dbBatch?.approval_notes ||
    storeMatch?.productionNotes ||
    (typeof params.approvalNotes === 'string' ? params.approvalNotes : '');
  const statusLabel = dbBatch?.status || storeMatch?.status || 'VERIFIED_AND_STARTED';
  const createdTimestamp =
    dbBatch?.verified_date || dbBatch?.created_at
      ? new Date(dbBatch.verified_date || dbBatch.created_at).toLocaleString()
      : storeMatch?.startedAt || 'Just created';

  const totalProductionCost =
    Number(dbBatch?.total_production_cost ?? params.totalProductionCost) || 0;
  const costPerJar = Number(dbBatch?.cost_per_jar ?? params.costPerJar) || 0;
  const selectedMarginPct =
    Number(dbBatch?.selected_margin_pct ?? params.selectedMarginPct) || 0;
  const recommendedSellingPricePerJar =
    Number(dbBatch?.recommended_selling_price_per_jar ?? params.recommendedSellingPricePerJar) ||
    0;

  const isSupabaseSynced =
    Boolean(dbBatch?.persistedToSupabase) || params.persistedToSupabase === '1';

  const ingredients: any[] = Array.isArray(dbBatch?.ingredient_snapshot)
    ? dbBatch.ingredient_snapshot
    : (storeMatch?.lotsUsed || []).map((l, idx) => ({
        id: `lot-${idx}`,
        name: l.ingredient,
        quantity: l.quantityLabel,
        unit: '',
        supplier: l.lotId,
      }));

  const validations = storeMatch?.validations || [
    { id: 'v1', title: 'Recipe & Yield Verified', detail: `${recipeVersion} · ${targetKg} kg`, status: 'PASS' },
    { id: 'v2', title: 'Batch Snapshot Logged', detail: isSupabaseSynced ? 'Synced to Supabase' : 'Saved locally', status: 'PASS' },
  ];

  const handleSafeBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/manufacturer/newVerifiedBatches');
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Batch Details" showBack onBack={handleSafeBack} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading && !dbBatch && !storeMatch ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Burgundy.goldLight} />
            <Text style={styles.loadingText}>Loading batch details...</Text>
          </View>
        ) : !resolvedBatchId ? (
          <View style={[styles.card, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={24} />
            <Text style={styles.title}>Batch ID Missing</Text>
            <Text style={styles.subText}>
              Select a batch from Verified Batches or create one from the Recipe Cost Simulator.
            </Text>
            <Button
              title="Open Recipe Cost Simulator"
              onPress={() => router.replace('/manufacturer/tools/cost-simulator')}
            />
          </View>
        ) : (
          <>
            <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
              <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.26} />
              <View style={styles.rowBetween}>
                <View style={styles.confirmedPill}>
                  <Ionicons name="checkmark-circle" size={16} color="#A7E3B8" />
                  <Text style={styles.confirmedText}>Batch Confirmed & Started</Text>
                </View>
                <StatusBadge label={statusLabel.replace(/_/g, ' ')} tone="green" />
              </View>

              <Text style={styles.batchCode}>{resolvedBatchId}</Text>
              <Text style={styles.productTitle}>{productName}</Text>
              <Text style={styles.subText}>
                {createdTimestamp} · {isSupabaseSynced ? 'Saved to Supabase' : 'Local snapshot active'}
              </Text>
            </View>

            <SectionTitle title="Recipe & Yield Allocation" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} />
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Recipe ID</Text>
                <Text style={styles.detailVal}>{recipeId}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Recipe Version</Text>
                <Text style={styles.detailVal}>{recipeVersion}</Text>
              </View>
              {targetKg > 0 && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Target Batch Yield</Text>
                  <Text style={styles.detailVal}>{targetKg} kg</Text>
                </View>
              )}
              {finishedJars > 0 && (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Expected Packaging Output</Text>
                  <Text style={styles.detailVal}>
                    {finishedJars} jars ({packageGrams}g)
                  </Text>
                </View>
              )}
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Plant Location</Text>
                <Text style={styles.detailVal}>{manufacturingLocation}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Verified / Started By</Text>
                <Text style={styles.detailVal}>{verifiedBy}</Text>
              </View>
              {Boolean(approvalNotes) && (
                <View style={styles.notesBox}>
                  <Text style={styles.notesLabel}>Production & Margin Notes</Text>
                  <Text style={styles.notesText}>{approvalNotes}</Text>
                </View>
              )}
            </View>

            {totalProductionCost > 0 && (
              <>
                <SectionTitle title="Batch Costing & Selling Margin" />
                <View style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={22} />
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Total Production Cost</Text>
                    <Text style={styles.detailVal}>{formatINR(totalProductionCost)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Cost Per Jar</Text>
                    <Text style={styles.detailVal}>{formatINR(costPerJar)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Approved Gross Margin</Text>
                    <Text style={styles.detailVal}>{selectedMarginPct}%</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>Recommended Selling Price</Text>
                    <Text style={[styles.detailVal, { color: Burgundy.goldLight }]}>
                      {formatINR(recommendedSellingPricePerJar)} / jar
                    </Text>
                  </View>
                </View>
              </>
            )}

            <SectionTitle title={`Ingredients Snapshot (${ingredients.length})`} />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} />
              {ingredients.length === 0 ? (
                <Text style={styles.subText}>No ingredient line items attached to this batch snapshot.</Text>
              ) : (
                ingredients.map((ing, idx) => (
                  <View key={ing.id || `${ing.name}-${idx}`} style={styles.ingRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ingName}>{ing.name}</Text>
                      <Text style={styles.ingMeta}>
                        {ing.quantity} {ing.unit}
                        {ing.supplier ? ` · ${ing.supplier}` : ''}
                      </Text>
                    </View>
                    {Number(ing.lineTotal) > 0 && (
                      <Text style={styles.ingPrice}>{formatINR(Number(ing.lineTotal))}</Text>
                    )}
                  </View>
                ))
              )}
            </View>

            <SectionTitle title="Pre-Production Gates" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} />
              {validations.map((v) => (
                <View key={v.id} style={styles.detailRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ingName}>{v.title}</Text>
                    <Text style={styles.ingMeta}>{v.detail}</Text>
                  </View>
                  <StatusBadge
                    label={v.status}
                    tone={v.status === 'PASS' ? 'green' : 'amber'}
                  />
                </View>
              ))}
            </View>

            <View style={styles.actionsBox}>
              <Button
                title="View All Verified Batches"
                variant="turmeric"
                fullWidth
                onPress={() => router.push('/manufacturer/newVerifiedBatches')}
              />
              <Button
                title="Back to Recipe Cost Simulator"
                variant="secondary"
                fullWidth
                onPress={() => router.replace('/manufacturer/tools/cost-simulator')}
              />
            </View>
          </>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 96,
    gap: 12,
  },
  centerBox: { padding: 36, alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamSoft },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1.5,
    borderColor: '#A7E3B8',
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  confirmedPill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  confirmedText: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#A7E3B8' },
  batchCode: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight, letterSpacing: 0.5 },
  productTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  title: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  subText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 224, 190, 0.12)',
    gap: 12,
  },
  detailLabel: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  detailVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, textAlign: 'right', flexShrink: 1 },
  notesBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  notesLabel: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  notesText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  ingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    gap: 10,
  },
  ingName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  ingMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  ingPrice: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  actionsBox: { marginTop: 6, gap: 10 },
});
