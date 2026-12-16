import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newRecipeService } from '@/services/newRecipeService';

export default function NewRecipeDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const productId = (params.productId as string) || 'prod-avakaya';

  const recipeRecord = newRecipeService.getRecipeByProductId(productId);
  const currentVer = recipeRecord?.versions[0];

  if (!recipeRecord || !currentVer) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Recipe Details" showBack />
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>Recipe not found for this product.</Text>
          <Button title="Back to library" onPress={() => router.back()} />
        </View>
      </BurgundyCanvas>
    );
  }

  const tone =
    currentVer.status === 'Approved' || currentVer.status === 'Active'
      ? 'green'
      : currentVer.status === 'Pending Approval'
      ? 'amber'
      : 'grey';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={recipeRecord.pickleName} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header Overview Card */}
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.rowBetween}>
            <Text style={styles.recipeId}>{recipeRecord.recipeId}</Text>
            <StatusBadge label={currentVer.status} tone={tone} />
          </View>
          <Text style={styles.recipeTitle}>{currentVer.recipeName}</Text>
          <Text style={styles.subText}>{recipeRecord.pickleName} · Category: {recipeRecord.category}</Text>

          <View style={styles.divider} />

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Version</Text>
              <Text style={styles.metaVal}>{currentVer.versionNumber}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Expected Yield</Text>
              <Text style={styles.metaVal}>{currentVer.expectedYieldKg} kg</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Batch Size</Text>
              <Text style={styles.metaVal}>{currentVer.batchSizeKg} kg</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Prep Duration</Text>
              <Text style={styles.metaVal}>{currentVer.preparationDurationHours} hrs</Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="Verify Recipe for Batch"
                onPress={() =>
                  router.push(
                    `/manufacturer/newBatchRecipeVerification?productId=${productId}` as any
                  )
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Version History"
                variant="secondary"
                onPress={() => router.push(`/manufacturer/newRecipeVersion?productId=${productId}` as any)}
              />
            </View>
          </View>
        </View>

        {/* Structured Ingredient Table */}
        <SectionTitle title={`Mandatory Ingredients (${currentVer.ingredients.length})`} />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          {currentVer.ingredients.map((ing, idx) => (
            <View key={ing.id} style={[styles.ingRow, idx > 0 && styles.ingBorder]}>
              <View style={styles.ingTop}>
                <Text style={styles.ingName}>{ing.name}</Text>
                <Text style={styles.ingQty}>
                  {ing.quantity} {ing.unit}
                </Text>
              </View>
              <View style={styles.badgeRow}>
                <StatusBadge label={ing.category} tone="grey" />
                {ing.oilType && <StatusBadge label={ing.oilType} tone="amber" />}
                <StatusBadge label={ing.qualityGrade} tone="green" />
                {ing.mandatory && <StatusBadge label="Mandatory" tone="red" />}
              </View>
              <Text style={styles.specText}>Spec: {ing.specification}</Text>
              <Text style={styles.allergenText}>Allergen: {ing.allergenInfo}</Text>
            </View>
          ))}
        </View>

        {/* Preparation Instructions */}
        <SectionTitle title="Preparation Instructions" />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          {currentVer.preparationInstructions.map((step, idx) => (
            <Text key={idx} style={styles.stepText}>{step}</Text>
          ))}
        </View>

        {/* Preservation Requirements */}
        <SectionTitle title="Preservation & Shelf-Life" />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Preservation Method:</Text>
            <Text style={styles.presVal}>{currentVer.preservationRequirements.method}</Text>
          </View>
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Maturation Duration:</Text>
            <Text style={styles.presVal}>{currentVer.preservationRequirements.durationDays} days</Text>
          </View>
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Storage Conditions:</Text>
            <Text style={styles.presVal}>{currentVer.preservationRequirements.storageConditions}</Text>
          </View>
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Certified Shelf-Life:</Text>
            <Text style={styles.presVal}>{currentVer.preservationRequirements.shelfLifeMonths} months</Text>
          </View>
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorText: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark, marginBottom: 12 },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recipeId: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blue },
  recipeTitle: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.textDark, marginTop: 2 },
  subText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  divider: { height: 1, backgroundColor: BrandPalette.border, marginVertical: 4 },
  metaGrid: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 },
  metaItem: { alignItems: 'center', gap: 2 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 10, color: BrandPalette.textMuted },
  metaVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  ingRow: { paddingVertical: 10, gap: 6 },
  ingBorder: { borderTopWidth: 1, borderTopColor: BrandPalette.border },
  ingTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ingName: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark },
  ingQty: { fontFamily: Fonts.serif, fontSize: 16, color: BrandPalette.emeraldDark },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  specText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  allergenText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.purple },
  stepText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textDark, lineHeight: 18, marginBottom: 8 },
  presRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  presLabel: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  presVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, textAlign: 'right', flex: 1, marginLeft: 12 },
});
