import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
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
import { newRecipeService } from '@/services/newRecipeService';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { evaluateRecipeStockReadiness } from '@/services/newProcurementChainRules';
import { ManufacturerInventoryLot } from '@/types';

export default function NewRecipeManagementScreen() {
  const router = useRouter();
  const allRecipes = newRecipeService.getAllRecipes();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [inventoryLots, setInventoryLots] = useState<ManufacturerInventoryLot[]>([]);

  const loadInventory = useCallback(async () => {
    const { lots } = await newPhase1InventoryService.getManufacturerInventory();
    setInventoryLots(lots);
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  useFocusEffect(
    useCallback(() => {
      loadInventory();
    }, [loadInventory])
  );

  const categories = ['All', 'Mango', 'Lemon', 'Tomato', 'Gongura', 'Meat & Seafood', 'Garlic & Ginger', 'Mixed & Special'];

  const filtered = allRecipes.filter((r) => {
    const matchesSearch = r.pickleName.toLowerCase().includes(search.toLowerCase()) || r.recipeId.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || r.category.toLowerCase().includes(selectedCategory.toLowerCase());
    const currentVer = r.versions[0];
    const matchesStatus = selectedStatus === 'All' || currentVer?.status === selectedStatus;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalRecipes = allRecipes.length;
  const approvedCount = allRecipes.filter((r) => r.versions[0]?.status === 'Approved' || r.versions[0]?.status === 'Active').length;
  const draftCount = allRecipes.filter((r) => r.versions[0]?.status === 'Draft').length;
  const pendingCount = allRecipes.filter((r) => r.versions[0]?.status === 'Pending Approval').length;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="4. Select Pickle Recipe" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <NewWorkflowStepTopBanner stepNumber={4} />
        {/* Summary Metric Cards */}
        <View style={styles.metricsGrid}>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>TOTAL PRODUCTS</Text>
            <Text style={[styles.metricVal, { color: BrandPalette.blue }]}>{totalRecipes}</Text>
            <Text style={styles.metricSub}>All 56 mapped</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>APPROVED</Text>
            <Text style={[styles.metricVal, { color: BrandPalette.emeraldDark }]}>{approvedCount}</Text>
            <Text style={styles.metricSub}>Ready for production</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>PENDING APPROVAL</Text>
            <Text style={[styles.metricVal, { color: '#D97706' }]}>{pendingCount}</Text>
            <Text style={styles.metricSub}>Awaiting QA sign-off</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>DRAFTS</Text>
            <Text style={[styles.metricVal, { color: BrandPalette.purple }]}>{draftCount}</Text>
            <Text style={styles.metricSub}>In preparation</Text>
          </View>
        </View>

        {/* Pre-Production Mandatory Check Notice */}
        <View style={[styles.noticeCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.24} />
          <Ionicons name="shield-checkmark-outline" size={20} color={BrandPalette.emerald} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.noticeTitle}>Mandatory Batch Verification</Text>
            <Text style={styles.noticeSub}>
              Before starting every production run, manufacturers must verify approved recipe ingredients and quantities. Unapproved or draft recipes cannot start production.
            </Text>
          </View>
          <Button
            title="Verify Batch Recipe"
            compact
            onPress={() => router.push('/manufacturer/newBatchRecipeVerification')}
          />
        </View>

        {/* Search & Filter Bar */}
        <View style={[styles.searchBox, WebGlassStyle.card(18)]}>
          <FrostedBackdrop intensity={20} />
          <Ionicons name="search" size={18} color={BrandPalette.blue} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by pickle name or recipe ID..."
            placeholderTextColor={BrandPalette.textMuted}
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {categories.map((cat) => (
            <Pressable
              key={cat}
              onPress={() => setSelectedCategory(cat)}
              style={[styles.filterChip, selectedCategory === cat && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, selectedCategory === cat && styles.filterChipTextActive]}>
                {cat}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <SectionTitle title={`Recipe Library (${filtered.length} matching)`} />

        {/* 56 Pickles Recipe Library Cards */}
        <View style={styles.libraryGrid}>
          {filtered.map((item) => {
            const currentVer = item.versions[0];
            const tone =
              currentVer?.status === 'Approved' || currentVer?.status === 'Active'
                ? 'green'
                : currentVer?.status === 'Pending Approval'
                ? 'amber'
                : 'grey';

            const stockReadiness =
              inventoryLots.length > 0 && currentVer?.ingredients?.length
                ? evaluateRecipeStockReadiness(
                    currentVer.ingredients.map((ing) => ({
                      name: ing.name,
                      quantity: ing.quantity,
                      unit: ing.unit,
                    })),
                    inventoryLots.map((lot) => ({
                      id: lot.id,
                      materialName: lot.materialName,
                      availableQty: lot.availableQty,
                    }))
                  )
                : null;

            return (
              <Pressable
                key={item.productId}
                onPress={() => router.push(`/manufacturer/newRecipeDetails?productId=${item.productId}` as any)}
                style={({ pressed }) => [styles.pickleCard, WebGlassStyle.card(20), pressed && styles.pressed]}
              >
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                <View style={styles.cardHeader}>
                  <Text style={styles.recipeIdText}>{item.recipeId}</Text>
                  <StatusBadge label={currentVer?.status ?? 'Draft'} tone={tone} />
                </View>
                <Text style={styles.pickleName}>{item.pickleName}</Text>
                <Text style={styles.pickleCategory}>{item.category}</Text>

                <View style={styles.cardMeta}>
                  <Text style={styles.metaText}>Ver: {item.currentVersion}</Text>
                  <Text style={styles.metaText}>·</Text>
                  <Text style={styles.metaText}>{currentVer?.ingredients.length ?? 0} ingredients</Text>
                  <Text style={styles.metaText}>·</Text>
                  <Text style={styles.metaText}>{currentVer?.expectedYieldKg ?? 15} kg yield</Text>
                </View>

                {stockReadiness && (
                  <Text
                    style={[
                      styles.metaText,
                      {
                        fontFamily: Fonts.sansBold,
                        color: stockReadiness.ready ? BrandPalette.emeraldDark : '#B45309',
                      },
                    ]}
                  >
                    {stockReadiness.ready
                      ? 'Raw Material Stock: Ready for base batch'
                      : `Raw Material Stock: ${stockReadiness.shortages.length} ingredient(s) below base batch requirement`}
                  </Text>
                )}

                <View style={styles.cardFooter}>
                  <Pressable
                    onPress={() => router.push(`/manufacturer/newRecipeDetails?productId=${item.productId}` as any)}
                    style={styles.actionLink}
                  >
                    <Text style={styles.actionText}>View Recipe</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => router.push(`/manufacturer/newRecipeVersion?productId=${item.productId}` as any)}
                    style={styles.actionLink}
                  >
                    <Text style={styles.actionText}>Versions ({item.versions.length})</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          })}
        </View>
        <NewWorkflowStepFooter stepNumber={4} continueLabel="Next: Production & Verification" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  metricCard: {
    width: '48.4%',
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  metricLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: BrandPalette.textMuted, letterSpacing: 0.6 },
  metricVal: { fontFamily: Fonts.serif, fontSize: 24, color: BrandPalette.textDark },
  metricSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.emerald,
    borderRadius: Radii.xl,
    padding: 16,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  noticeTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.emeraldDark },
  noticeSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary, lineHeight: 16 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  searchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textDark },
  filterRow: { gap: 8, marginBottom: 16 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  filterChipActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  filterChipText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: BrandPalette.textDark },
  filterChipTextActive: { fontFamily: Fonts.sansBold, color: BrandPalette.white },
  libraryGrid: { gap: 12 },
  pickleCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pressed: { opacity: 0.9 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recipeIdText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue },
  pickleName: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  pickleCategory: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  cardMeta: { flexDirection: 'row', gap: 6, alignItems: 'center', marginVertical: 2 },
  metaText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: BrandPalette.border, paddingTop: 10, marginTop: 4 },
  actionLink: {},
  actionText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue },
});
