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
import { newRecipeService, RecipeVersion } from '@/services/newRecipeService';

export default function NewRecipeVersionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const productId = (params.productId as string) || 'prod-avakaya';

  const recipeRecord = newRecipeService.getRecipeByProductId(productId);
  const [showCreateModal, setShowCreateModal] = useState(false);

  if (!recipeRecord) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Recipe Version History" showBack />
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>Recipe record not found.</Text>
          <Button title="Back" onPress={() => router.back()} />
        </View>
      </BurgundyCanvas>
    );
  }

  const handleCreateNewVersion = () => {
    const nextVerNum = (parseFloat(recipeRecord.currentVersion) + 0.1).toFixed(1);
    const latest = recipeRecord.versions[0];
    const newVer: RecipeVersion = {
      ...latest,
      versionNumber: nextVerNum,
      recipeName: `${recipeRecord.pickleName} Master Revision ${nextVerNum}`,
      status: 'Pending Approval',
      createdBy: 'Manufacturer Master Chef',
      createdDate: new Date().toISOString().split('T')[0],
      modificationReason: 'Routine refinement of ingredient ratios and oil specifications.',
    };
    newRecipeService.saveRecipeVersion(productId, newVer);
    setShowCreateModal(false);
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={`Versions · ${recipeRecord.pickleName}`} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.cardTitle}>Mandatory Version Traceability</Text>
          <Text style={styles.cardSub}>
            Previous approved versions remain archived for historical batch traceability. Editing an approved recipe automatically creates a new version draft pending QA approval.
          </Text>
          <Button
            title="Create New Version Revision"
            onPress={handleCreateNewVersion}
          />
        </View>

        <SectionTitle title={`Version History (${recipeRecord.versions.length} versions)`} />
        <View style={styles.list}>
          {recipeRecord.versions.map((ver, idx) => {
            const tone =
              ver.status === 'Approved' || ver.status === 'Active'
                ? 'green'
                : ver.status === 'Pending Approval'
                ? 'amber'
                : 'grey';

            return (
              <View key={ver.versionNumber} style={[styles.verCard, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                <View style={styles.rowBetween}>
                  <Text style={styles.verNum}>Version {ver.versionNumber}</Text>
                  <StatusBadge label={ver.status} tone={tone} />
                </View>
                <Text style={styles.verName}>{ver.recipeName}</Text>
                <Text style={styles.modReason}>Reason: {ver.modificationReason}</Text>

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>By: {ver.createdBy}</Text>
                  <Text style={styles.metaText}>·</Text>
                  <Text style={styles.metaText}>{ver.createdDate}</Text>
                  <Text style={styles.metaText}>·</Text>
                  <Text style={styles.metaText}>{ver.ingredients.length} ingredients</Text>
                </View>

                {ver.approvedBy && (
                  <Text style={styles.approvedByText}>
                    Approved by {ver.approvedBy} on {ver.approvalDate}
                  </Text>
                )}
              </View>
            );
          })}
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
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 17, marginBottom: 4 },
  list: { gap: 12 },
  verCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  verNum: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue },
  verName: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  modReason: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  metaRow: { flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 2 },
  metaText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textMuted },
  approvedByText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.emeraldDark, marginTop: 4 },
});
