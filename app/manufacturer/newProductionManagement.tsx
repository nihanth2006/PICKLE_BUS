import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';
import { useAppStore } from '@/store/useAppStore';
import { newPhase1ProductionService } from '@/services/newPhase1ProductionService';
import { newBatchService } from '@/services/newBatchService';
import { evaluateRecipeStockReadiness } from '@/services/newProcurementChainRules';
import { ManufacturerInventoryLot, PickleRecipe, ProductionBatch } from '@/types';

export default function NewProductionManagementScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ productId?: string }>();
  const showToast = useAppStore((s) => s.showToast);

  const [recipes, setRecipes] = useState<PickleRecipe[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [inventoryLots, setInventoryLots] = useState<ManufacturerInventoryLot[]>([]);
  const [verifiedBatches, setVerifiedBatches] = useState<any[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [targetKg, setTargetKg] = useState<string>('50');
  const [operator, setOperator] = useState<string>('K. Narayana (Plant Supervisor)');
  const [notes, setNotes] = useState<string>('Traditional sun-dried batch');
  const [creating, setCreating] = useState<string | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);
  const [workflowTick, setWorkflowTick] = useState(0);

  const loadData = useCallback(async () => {
    const [recs, lots, verified] = await Promise.all([
      newPhase1ProductionService.getApprovedRecipes(),
      newPhase1ProductionService.getInventoryLots(),
      newBatchService.fetchAllBatches(),
    ]);
    setRecipes(recs);
    setInventoryLots(lots);
    setVerifiedBatches(verified);

    if (recs.length > 0) {
      if (params.productId) {
        const matched = recs.find((r: PickleRecipe) => r.productId === params.productId);
        if (matched) {
          setSelectedRecipeId(matched.id);
        } else if (!selectedRecipeId) {
          setSelectedRecipeId(recs[0].id);
        }
      } else if (!selectedRecipeId) {
        setSelectedRecipeId(recs[0].id);
      }
    }

    const { supabase } = await import('@/lib/supabase');
    if (supabase) {
      const { data: userRes } = await supabase.auth.getUser();
      const userId = userRes.user?.id;
      if (!userId) {
        setBatches([]);
        return;
      }
      const { data } = await supabase
        .from('production_batches')
        .select('*')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false });
      if (data) {
        setBatches(
          data.map((r: any) => ({
            id: r.id,
            productName: r.product_name,
            recipeVersion: r.recipe_version,
            targetKg: Number(r.target_kg),
            actualKg: Number(r.actual_kg ?? 0),
            operator: r.operator,
            startedAt: r.started_at,
            status: r.status,
            validations: Array.isArray(r.validations) ? r.validations : [],
            lotsUsed: Array.isArray(r.lots_used) ? r.lots_used : [],
            allocations: Array.isArray(r.allocations) ? r.allocations : [],
          }))
        );
      }
    }
  }, [params.productId, selectedRecipeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const activeRecipe = recipes.find((r) => r.id === selectedRecipeId);

  const dependencyCheck = useMemo(() => {
    if (!activeRecipe) {
      return {
        isRecipeApproved: false,
        isRecipeVerified: false,
        stockReady: false,
        readiness: null as ReturnType<typeof evaluateRecipeStockReadiness> | null,
        allPassed: false,
        blockerMessage: 'Select an approved pickle recipe to check production readiness.',
      };
    }

    const kg = Number(targetKg);
    const scaleFactor =
      activeRecipe.baseYieldKg > 0 && Number.isFinite(kg) && kg > 0
        ? kg / activeRecipe.baseYieldKg
        : 1;

    const readiness = evaluateRecipeStockReadiness(
      activeRecipe.ingredients.map((ing) => ({
        name: ing.ingredientName,
        quantity: ing.quantity,
        unit: ing.unit,
      })),
      inventoryLots.map((lot) => ({
        id: lot.id,
        materialName: lot.materialName,
        availableQty: lot.availableQty,
        unit: lot.unit,
      })),
      scaleFactor
    );

    const isRecipeApproved =
      String(activeRecipe.approvalStatus || '').toLowerCase() === 'approved';
    const isRecipeVerified = verifiedBatches.some(
      (b) =>
        b.product_id === activeRecipe.productId ||
        String(b.recipe_id || '') === String(activeRecipe.id)
    );

    const stockReady = readiness.ready;
    let blockerMessage: string | null = null;
    if (!isRecipeApproved) {
      blockerMessage = 'Selected recipe is not approved for production.';
    } else if (!isRecipeVerified) {
      blockerMessage = `Complete Batch Recipe Verification for ${activeRecipe.productName} before starting production.`;
    } else if (!stockReady) {
      blockerMessage = `Insufficient raw material stock for ${readiness.shortages.length} ingredient(s). Receive stock in Steps 1–3 first.`;
    }

    return {
      isRecipeApproved,
      isRecipeVerified,
      stockReady,
      readiness,
      allPassed: isRecipeApproved && isRecipeVerified && stockReady,
      blockerMessage,
    };
  }, [activeRecipe, inventoryLots, targetKg, verifiedBatches]);

  const handleCreateBatch = async () => {
    setGateError(null);
    if (!activeRecipe) {
      showToast('Please select an approved recipe.');
      return;
    }
    const kg = Number(targetKg);
    if (Number.isNaN(kg) || kg <= 0) {
      setGateError('Enter a valid target production quantity greater than 0 kg.');
      showToast('Enter valid target production quantity in KG.');
      return;
    }
    if (!dependencyCheck.allPassed) {
      const msg =
        dependencyCheck.blockerMessage ||
        'Complete recipe verification and raw material stock checks before starting production.';
      setGateError(msg);
      showToast(msg);
      return;
    }

    setCreating(activeRecipe.id);
    const res = await newPhase1ProductionService.verifyAndCreateBatch({
      productId: activeRecipe.productId,
      productName: activeRecipe.productName,
      recipeId: activeRecipe.id,
      recipeVersion: activeRecipe.version,
      targetKg: kg,
      operator,
      productionNotes: notes,
    });
    setCreating(null);

    if (res.ok) {
      setGateError(null);
      showToast(`Batch #${res.batchId} created successfully with material reservations!`);
      setWorkflowTick((t) => t + 1);
      loadData();
    } else {
      setGateError(res.error || 'Pre-production verification failed.');
      showToast(res.error || 'Pre-production verification failed.');
    }
  };

  const handleCompleteBatch = async (batchId: string, plannedKg: number) => {
    const actualOut = Number.isFinite(plannedKg) && plannedKg > 0 ? plannedKg : 50;
    const res = await newPhase1ProductionService.completeProductionBatch(
      batchId,
      actualOut,
      0,
      'Completed production & verification'
    );
    if (res.ok) {
      showToast(`Batch #${batchId} marked as Production Completed!`);
      setWorkflowTick((t) => t + 1);
      loadData();
    } else {
      showToast(res.error || 'Failed to complete batch.');
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="5. Production & Verification" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <NewWorkflowStepTopBanner stepNumber={5} refreshKey={workflowTick} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>PRODUCTION CONTROL · STEP 5</Text>
          <Text style={styles.heroTitle}>Recipe Verification & Batches</Text>
          <Text style={styles.heroSub}>
            Production batches require an approved recipe, completed Batch Recipe Verification, and sufficient raw material inventory.
          </Text>
        </View>

        <SectionTitle title="Create New Production Batch" />
        <View style={[styles.card, WebGlassStyle.card(22)]}>
          <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
          <Text style={styles.inputLabel}>Select Approved Recipe</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recipeScroll}>
            {recipes.map((rec) => {
              const active = rec.id === selectedRecipeId;
              return (
                <Pressable
                  key={rec.id}
                  onPress={() => setSelectedRecipeId(rec.id)}
                  style={[styles.recipeTab, active && styles.recipeTabActive]}
                >
                  <Text style={[styles.recipeTabText, active && styles.recipeTabTextActive]} numberOfLines={1}>
                    {rec.productName}
                  </Text>
                  <Text style={styles.recipeTabSub}>v{rec.version} · {rec.baseYieldKg}kg base</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {activeRecipe && (
            <View style={{ gap: 8 }}>
              <Text style={styles.reqHeader}>Mandatory Recipe Ingredients:</Text>
              {activeRecipe.ingredients.map((ing) => (
                <View key={ing.id} style={styles.ingRow}>
                  <Text style={styles.ingName}>• {ing.ingredientName}</Text>
                  <Text style={styles.ingQty}>{ing.quantity} {ing.unit} (Base)</Text>
                </View>
              ))}
            </View>
          )}

          <Text style={styles.inputLabel}>Planned Production Quantity (KG)</Text>
          <TextInput
            style={styles.input}
            value={targetKg}
            onChangeText={setTargetKg}
            keyboardType="numeric"
            placeholderTextColor={Burgundy.creamMuted}
          />

          <Text style={styles.inputLabel}>Plant Supervisor / Operator</Text>
          <TextInput
            style={styles.input}
            value={operator}
            onChangeText={setOperator}
            placeholderTextColor={Burgundy.creamMuted}
          />

          <Text style={styles.inputLabel}>Production Notes</Text>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholderTextColor={Burgundy.creamMuted}
          />

          {/* Live Pre-Production Dependency Gate Card */}
          {activeRecipe && (
            <View style={styles.gateBox} testID="production-dependency-gate">
              <Text style={styles.gateHeading}>PRE-PRODUCTION DEPENDENCY CHECKS</Text>

              <View style={styles.gateCheckRow}>
                <Ionicons
                  name={dependencyCheck.isRecipeApproved ? 'checkmark-circle' : 'close-circle'}
                  size={16}
                  color={dependencyCheck.isRecipeApproved ? '#0E6626' : '#DC2626'}
                />
                <Text style={styles.gateCheckLabel}>
                  Approved Recipe: {activeRecipe.productName} (v{activeRecipe.version})
                </Text>
              </View>

              <View style={styles.gateCheckRow}>
                <Ionicons
                  name={dependencyCheck.isRecipeVerified ? 'checkmark-circle' : 'alert-circle'}
                  size={16}
                  color={dependencyCheck.isRecipeVerified ? '#0E6626' : '#D97706'}
                />
                <Text style={styles.gateCheckLabel}>
                  Batch Recipe Verification:{' '}
                  {dependencyCheck.isRecipeVerified
                    ? 'Verified & Logged'
                    : 'Verification Required (Step 4)'}
                </Text>
                {!dependencyCheck.isRecipeVerified && (
                  <Pressable
                    onPress={() =>
                      router.push(
                        `/manufacturer/newBatchRecipeVerification?productId=${activeRecipe.productId}` as any
                      )
                    }
                    style={styles.gateLinkBtn}
                  >
                    <Text style={styles.gateLinkText}>Verify Now →</Text>
                  </Pressable>
                )}
              </View>

              <View style={styles.gateCheckRow}>
                <Ionicons
                  name={dependencyCheck.stockReady ? 'checkmark-circle' : 'close-circle'}
                  size={16}
                  color={dependencyCheck.stockReady ? '#0E6626' : '#DC2626'}
                />
                <Text style={styles.gateCheckLabel}>
                  Raw Material Availability:{' '}
                  {dependencyCheck.readiness
                    ? dependencyCheck.stockReady
                      ? `All ${dependencyCheck.readiness.totalRequiredCount} ingredients in stock`
                      : `${dependencyCheck.readiness.shortages.length} shortage(s) detected`
                    : 'Checking lots...'}
                </Text>
                {!dependencyCheck.stockReady && (
                  <Pressable
                    onPress={() => router.push('/manufacturer/newSupplierHub')}
                    style={styles.gateLinkBtn}
                  >
                    <Text style={styles.gateLinkText}>Order Stock →</Text>
                  </Pressable>
                )}
              </View>

              {dependencyCheck.readiness &&
                dependencyCheck.readiness.shortages.length > 0 && (
                  <View style={styles.shortageList}>
                    {dependencyCheck.readiness.shortages.slice(0, 4).map((sh) => (
                      <Text key={sh.ingredientName} style={styles.shortageText}>
                        • {sh.ingredientName}: need {sh.requiredQty} kg, available {sh.availableQty} kg (short {sh.shortageQty} kg)
                      </Text>
                    ))}
                  </View>
                )}

              {gateError ? <Text style={styles.gateErrorText}>{gateError}</Text> : null}
            </View>
          )}

          <View style={{ marginTop: 8 }}>
            <Button
              title={
                creating
                  ? 'Running Pre-Production Verification...'
                  : dependencyCheck.allPassed
                  ? 'Verify Ingredients & Start Batch'
                  : 'Complete Dependencies Above to Start'
              }
              loading={Boolean(creating)}
              disabled={!dependencyCheck.allPassed && Boolean(activeRecipe)}
              fullWidth
              onPress={handleCreateBatch}
            />
          </View>
        </View>

        <SectionTitle title="Active & Completed Batches" />
        <View style={styles.list}>
          {batches.map((b) => (
            <View key={b.id} style={[styles.batchCard, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
              <View style={styles.batchTop}>
                <Text style={styles.batchId}>#{b.id}</Text>
                <StatusBadge label={b.status} tone={String(b.status) === 'Production Completed' ? 'green' : 'amber'} />
              </View>
              <Text style={styles.batchTitle}>{b.productName}</Text>
              <Text style={styles.batchMeta}>Target: {b.targetKg} kg · Operator: {b.operator}</Text>
              {String(b.status) !== 'Production Completed' && (
                <View style={{ marginTop: 6 }}>
                  <Button
                    title="Complete Production Batch"
                    compact
                    variant="secondary"
                    onPress={() => handleCompleteBatch(b.id, b.targetKg)}
                  />
                </View>
              )}
            </View>
          ))}
        </View>
        <NewWorkflowStepFooter
          stepNumber={5}
          continueLabel="Next: Preservation & Maturation"
          blockedNext={batches.length === 0}
          blockedReason={
            batches.length === 0
              ? 'Start and complete at least one verified production batch before entering Step 6 Preservation.'
              : null
          }
        />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 16,
  },
  recipeScroll: { gap: 10, marginBottom: 8 },
  recipeTab: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: Radii.lg,
    padding: 12,
    minWidth: 140,
    gap: 3,
  },
  recipeTabActive: {
    backgroundColor: '#059669',
    borderColor: '#047857',
  },
  recipeTabText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  recipeTabTextActive: { color: '#FFFFFF' },
  recipeTabSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  reqHeader: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 4 },
  ingRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  ingName: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  ingQty: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  inputLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 4 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: Radii.md,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  list: { gap: 10 },
  batchCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  batchTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  batchTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  batchMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  gateBox: {
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  gateHeading: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.8,
    color: ManufacturerDesignTokens.forestGreen,
  },
  gateCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  gateCheckLabel: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  gateLinkBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  gateLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#FFFFFF',
  },
  shortageList: {
    padding: 8,
    borderRadius: Radii.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    gap: 3,
  },
  shortageText: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: '#991B1B',
  },
  gateErrorText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#991B1B',
  },
});
