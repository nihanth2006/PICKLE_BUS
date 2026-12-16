import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { newBatchService } from '@/services/newBatchService';
import { useAppStore } from '@/store/useAppStore';

export default function NewBatchRecipeVerificationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ productId?: string }>();
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const allRecipes = newRecipeService.getAllRecipes();

  const [selectedProductId, setSelectedProductId] = useState<string>(
    params.productId || allRecipes[0]?.productId || 'prod-avakaya'
  );
  const [showPickerModal, setShowPickerModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (params.productId && allRecipes.some((r) => r.productId === params.productId)) {
      setSelectedProductId(params.productId);
      setCheckedItems({});
      setCreatedBatchSnapshot(null);
    }
  }, [params.productId]);

  const recipeRecord = newRecipeService.getRecipeByProductId(selectedProductId) ?? allRecipes[0];
  const currentVer = recipeRecord?.versions[0];

  // Verification checklist state
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [createdBatchSnapshot, setCreatedBatchSnapshot] = useState<{
    batchId: string;
    pickleName: string;
    recipeId: string;
    version: string;
    verifiedDate: string;
  } | null>(null);

  const toggleCheck = (ingId: string) => {
    setCheckedItems((prev) => ({ ...prev, [ingId]: !prev[ingId] }));
  };

  const allChecked = currentVer?.ingredients.every((ing) => checkedItems[ing.id]);

  const handleStartProduction = async () => {
    if (!allChecked) {
      showToast('You must verify all mandatory ingredients before starting production.');
      return;
    }
    const shortCode = recipeRecord.pickleName.substring(0, 3).toUpperCase();
    const batchId = `BATCH-${shortCode}-${Math.floor(1000 + Math.random() * 9000)}`;
    const verifiedBy = customerUser?.fullName || customerUser?.email || 'Manufacturer Master Chef';

    const record = {
      batchId,
      productId: recipeRecord.productId,
      pickleName: recipeRecord.pickleName,
      recipeId: recipeRecord.recipeId,
      recipeVersion: currentVer?.versionNumber ?? '1.0',
      ingredientSnapshot: currentVer?.ingredients ?? [],
      verifiedBy,
    };

    const res = await newBatchService.saveBatchSnapshot(record);
    if (!res.ok) {
      showToast(res.error || 'Failed to save production batch snapshot to Supabase');
      return;
    }

    const snapshot = {
      batchId,
      pickleName: recipeRecord.pickleName,
      recipeId: recipeRecord.recipeId,
      version: currentVer?.versionNumber ?? '1.0',
      verifiedDate: new Date().toLocaleString(),
    };
    setCreatedBatchSnapshot(snapshot);
    showToast(`Batch ${batchId} saved to Supabase and verified successfully!`);
  };

  const filteredPickles = allRecipes.filter((r) =>
    r.pickleName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.recipeId.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Pre-Production Recipe Verification" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.cardTitle}>Mandatory Production Gate & Supabase Sync</Text>
          <Text style={styles.cardSub}>
            Select any of the 56 pickle products, verify all required ingredients, and store the permanent production batch snapshot securely in Supabase.
          </Text>
        </View>

        {createdBatchSnapshot ? (
          <View style={[styles.successCard, WebGlassStyle.elevated(24)]}>
            <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.28} />
            <View style={styles.successHead}>
              <Ionicons name="checkmark-circle" size={26} color={BrandPalette.emerald} />
              <Text style={styles.successTitle}>Production Batch Saved to Supabase!</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Batch ID:</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.batchId}</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Pickle Product:</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.pickleName}</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Recipe & Version:</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.recipeId} (Ver {createdBatchSnapshot.version})</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Date & Time Created:</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.verifiedDate}</Text>
            </View>
            <View style={{ gap: 8 }}>
              <Button
                title="Proceed to Step 5: Production →"
                onPress={() =>
                  router.push(
                    `/manufacturer/newProductionManagement?productId=${recipeRecord.productId}` as any
                  )
                }
              />
              <Button
                title="Back to Step 4: Recipes"
                variant="secondary"
                onPress={() => router.push('/manufacturer/newRecipeManagement')}
              />
            </View>
          </View>
        ) : (
          <>
            {/* 1. Select Pickle & Approved Recipe */}
            <SectionTitle title="1. Select Pickle Product & Recipe" />
            <Pressable
              onPress={() => setShowPickerModal(!showPickerModal)}
              style={({ pressed }) => [styles.card, WebGlassStyle.card(20), pressed && styles.pressed]}
            >
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.label}>Active Pickle Product (56 Pickles):</Text>
                  <Text style={styles.valText}>{recipeRecord.pickleName}</Text>
                  <Text style={styles.catText}>Category: {recipeRecord.category}</Text>
                </View>
                <Ionicons name={showPickerModal ? 'chevron-up' : 'chevron-down'} size={20} color={BrandPalette.blue} />
              </View>

              <View style={styles.divider} />

              <View style={styles.rowBetween}>
                <View style={{ gap: 2 }}>
                  <Text style={styles.label}>Selected Recipe & Version:</Text>
                  <Text style={styles.recipeNameText}>{currentVer?.recipeName} (Ver {currentVer?.versionNumber})</Text>
                </View>
                <StatusBadge label={currentVer?.status ?? 'Approved'} tone="green" />
              </View>
            </Pressable>

            {/* Searchable Picker Modal for all 56 pickles */}
            {showPickerModal && (
              <View style={[styles.pickerBox, WebGlassStyle.card(22)]}>
                <FrostedBackdrop intensity={26} variant="default" highlightOpacity={0.24} />
                <Text style={styles.pickerTitle}>Search & Select from all 56 Pickles:</Text>
                
                <View style={styles.pickerSearchBox}>
                  <Ionicons name="search" size={16} color={BrandPalette.blue} />
                  <TextInput
                    style={styles.pickerSearchInput}
                    placeholder="Type pickle name (e.g. Chicken, Lemon, Gongura)..."
                    placeholderTextColor={BrandPalette.textMuted}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                  />
                  {searchQuery.length > 0 && (
                    <Pressable onPress={() => setSearchQuery('')}>
                      <Ionicons name="close-circle" size={16} color={BrandPalette.textMuted} />
                    </Pressable>
                  )}
                </View>

                <ScrollView style={styles.pickerListScroll} nestedScrollEnabled>
                  {filteredPickles.length === 0 ? (
                    <Text style={styles.noMatchText}>No matching pickles found for "{searchQuery}".</Text>
                  ) : (
                    filteredPickles.map((item) => (
                      <Pressable
                        key={item.productId}
                        onPress={() => {
                          setSelectedProductId(item.productId);
                          setShowPickerModal(false);
                          setCheckedItems({});
                          setSearchQuery('');
                        }}
                        style={[styles.pickerItem, item.productId === selectedProductId && styles.pickerItemActive]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.pickerItemText, item.productId === selectedProductId && styles.pickerItemTextActive]}>
                            {item.pickleName}
                          </Text>
                          <Text style={styles.pickerItemSub}>{item.category} · {item.recipeId}</Text>
                        </View>
                        {item.productId === selectedProductId && <Ionicons name="checkmark-circle" size={18} color={BrandPalette.blue} />}
                      </Pressable>
                    ))
                  )}
                </ScrollView>
                <Text style={styles.pickerFoot}>Showing {filteredPickles.length} of 56 pickles</Text>
              </View>
            )}

            {/* 2. Ingredient Verification Checklist */}
            <SectionTitle title="2. Ingredient Verification Checklist" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <Text style={styles.checkInstruction}>
                Verify each required ingredient and oil specification for {recipeRecord.pickleName}:
              </Text>

              {currentVer?.ingredients.map((ing) => {
                const isChecked = Boolean(checkedItems[ing.id]);
                return (
                  <Pressable
                    key={ing.id}
                    onPress={() => toggleCheck(ing.id)}
                    style={[styles.checkRow, isChecked && styles.checkRowActive]}
                  >
                    <Ionicons
                      name={isChecked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={isChecked ? BrandPalette.emerald : BrandPalette.textMuted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.checkName, isChecked && styles.checkNameActive]}>
                        {ing.name}
                      </Text>
                      <Text style={styles.checkMeta}>
                        Required: {ing.quantity} {ing.unit} · Grade: {ing.qualityGrade} {ing.oilType ? `· Oil: ${ing.oilType}` : ''}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.footerBox}>
              <Button
                title="VERIFY RECIPE & START PRODUCTION"
                fullWidth
                onPress={handleStartProduction}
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
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  card: {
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
  pressed: { opacity: 0.9 },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 17 },
  label: { fontFamily: Fonts.sansBold, fontSize: 10, color: BrandPalette.blue, letterSpacing: 0.6 },
  valText: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.textDark, marginTop: 2 },
  catText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  recipeNameText: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  divider: { height: 1, backgroundColor: BrandPalette.border, marginVertical: 8 },
  pickerBox: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1.5,
    borderColor: BrandPalette.blue,
    borderRadius: Radii.xl,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pickerTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.blue },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pickerSearchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textDark },
  pickerListScroll: { maxHeight: 220 },
  noMatchText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, textAlign: 'center', padding: 16 },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    marginBottom: 4,
  },
  pickerItemActive: {
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.blue,
  },
  pickerItemText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark },
  pickerItemTextActive: { color: BrandPalette.blue },
  pickerItemSub: { fontFamily: Fonts.sans, fontSize: 10, color: BrandPalette.textSecondary },
  pickerFoot: { fontFamily: Fonts.sans, fontSize: 10, color: BrandPalette.textMuted, textAlign: 'center', marginTop: 2 },
  checkInstruction: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, marginBottom: 8 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    marginBottom: 6,
  },
  checkRowActive: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: BrandPalette.emerald,
  },
  checkName: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  checkNameActive: { color: BrandPalette.emeraldDark },
  checkMeta: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  footerBox: { marginTop: 10 },
  successCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1.5,
    borderColor: BrandPalette.emerald,
    borderRadius: Radii.xl,
    padding: 20,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  successHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  successTitle: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.emeraldDark },
  snapshotBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: BrandPalette.border,
  },
  snapLabel: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  snapVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
});
