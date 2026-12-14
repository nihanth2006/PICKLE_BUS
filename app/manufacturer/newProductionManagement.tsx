import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { newPhase1ProductionService } from '@/services/newPhase1ProductionService';
import { PickleRecipe, ProductionBatch } from '@/types';

export default function NewProductionManagementScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [recipes, setRecipes] = useState<PickleRecipe[]>([]);
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [targetKg, setTargetKg] = useState<string>('50');
  const [operator, setOperator] = useState<string>('K. Narayana (Plant Supervisor)');
  const [notes, setNotes] = useState<string>('Traditional sun-dried batch');
  const [creating, setCreating] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const recs = await newPhase1ProductionService.getApprovedRecipes();
    setRecipes(recs);
    if (recs.length > 0 && !selectedRecipeId) {
      setSelectedRecipeId(recs[0].id);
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
  }, [selectedRecipeId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const activeRecipe = recipes.find((r) => r.id === selectedRecipeId);

  const handleCreateBatch = async () => {
    if (!activeRecipe) {
      showToast('Please select an approved recipe.');
      return;
    }
    const kg = Number(targetKg);
    if (Number.isNaN(kg) || kg <= 0) {
      showToast('Enter valid target production quantity in KG.');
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
      showToast(`Batch #${res.batchId} created successfully with material reservations!`);
      loadData();
    } else {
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
      loadData();
    } else {
      showToast(res.error || 'Failed to complete batch.');
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Production Management & Batch Gate" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>PRODUCTION CONTROL · PHASE 1</Text>
          <Text style={styles.heroTitle}>Recipe Verification & Batches</Text>
          <Text style={styles.heroSub}>
            Select an approved recipe, verify ingredient stock availability, reserve materials, and manage production execution.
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

          <View style={{ marginTop: 8 }}>
            <Button
              title={creating ? 'Running Pre-Production Verification...' : 'Verify Ingredients & Start Batch'}
              loading={Boolean(creating)}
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
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 12,
    minWidth: 140,
    gap: 3,
  },
  recipeTabActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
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
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.md,
    backgroundColor: '#F8FAFC',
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
});
