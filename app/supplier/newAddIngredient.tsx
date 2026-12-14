import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Input } from '@/components/common/Input';
import { FilterChips } from '@/components/common/FilterChips';
import { Button } from '@/components/common/Button';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import {
  applyManualCategorySelection,
  CategorySelectionState,
  getIngredientUnitMeta,
  INGREDIENT_CATEGORIES,
  IngredientImageItem,
  QUALITY_GRADE_OPTIONS,
  resolveCategoryOnIngredientNameChange,
  STOCK_STATUS_OPTIONS,
  suggestIngredientCategory,
  SupplierHubStockStatus,
  validateIngredientInput,
} from '@/services/newSupplierHubRules';
import { newSupplierHubService, SupplierGodownWithStats } from '@/services/newSupplierHubService';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function NewAddIngredientScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ingredientId?: string; godownId?: string }>();
  const editIngredientId = typeof params.ingredientId === 'string' ? params.ingredientId : '';
  const presetGodownId = typeof params.godownId === 'string' ? params.godownId : '';
  const showToast = useAppStore((s) => s.showToast);

  const [godowns, setGodowns] = useState<SupplierGodownWithStats[]>([]);
  const [selectedGodownId, setSelectedGodownId] = useState<string>('');
  const [loadingInit, setLoadingInit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // 15 Required Fields (Physical godown location NEVER auto-filled from supplier business address!)
  const [ingredientName, setIngredientName] = useState('');
  const [categorySelection, setCategorySelection] = useState<CategorySelectionState>({
    category: INGREDIENT_CATEGORIES[0],
    lastSuggestedCategory: null,
    isManualOverride: false,
  });
  const ingredientCategory = categorySelection.category;
  const [availableQuantityKg, setAvailableQuantityKg] = useState('');
  const [qualityGrade, setQualityGrade] = useState<string>(QUALITY_GRADE_OPTIONS[0]);
  const [customQualitySpecs, setCustomQualitySpecs] = useState('');
  const [pricePerKg, setPricePerKg] = useState('');
  const [availableFromDate, setAvailableFromDate] = useState(todayIsoDate());
  const [godownName, setGodownName] = useState('');
  const [godownAddress, setGodownAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrls, setImageUrls] = useState<IngredientImageItem[]>([]);
  const [stockStatus, setStockStatus] = useState<SupplierHubStockStatus>('Available');

  const unitMeta = getIngredientUnitMeta(ingredientCategory);
  const categoryOptions = useMemo(() => {
    const base: string[] = [...INGREDIENT_CATEGORIES];
    if (ingredientCategory && !base.includes(ingredientCategory)) {
      base.push(ingredientCategory);
    }
    return base;
  }, [ingredientCategory]);

  const handleIngredientNameChange = (nextName: string) => {
    setIngredientName(nextName);
    setCategorySelection((prev) => resolveCategoryOnIngredientNameChange(nextName, prev));
  };

  const handleCategorySelect = (selectedCategory: string) => {
    setCategorySelection(applyManualCategorySelection(selectedCategory, ingredientName));
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const gRes = await newSupplierHubService.getGodowns();
      if (active && gRes.ok && gRes.godowns) {
        setGodowns(gRes.godowns);
        if (presetGodownId) {
          const matched = gRes.godowns.find((g) => g.id === presetGodownId);
          if (matched) {
            setSelectedGodownId(matched.id);
            setGodownName(matched.godownName);
            setGodownAddress(matched.address);
            setCity(matched.city);
            setState(matched.state);
            setPostalCode(matched.postalCode);
          }
        }
      }

      if (editIngredientId) {
        const lRes = await newSupplierHubService.getListingById(editIngredientId);
        if (active && lRes.ok && lRes.listing) {
          const item = lRes.listing;
          const loadedCategory = item.ingredientCategory || INGREDIENT_CATEGORIES[0];
          const loadedSuggested = suggestIngredientCategory(item.ingredientName);
          setIngredientName(item.ingredientName);
          setCategorySelection({
            category: loadedCategory,
            lastSuggestedCategory: loadedSuggested,
            isManualOverride: Boolean(loadedSuggested && loadedCategory !== loadedSuggested),
          });
          setAvailableQuantityKg(String(item.availableQuantityKg));
          setQualityGrade(item.qualityGrade);
          setCustomQualitySpecs(item.customQualitySpecs);
          setPricePerKg(item.pricePerKg != null ? String(item.pricePerKg) : '');
          setAvailableFromDate(item.availableFromDate);
          setSelectedGodownId(item.godownId || '');
          setGodownName(item.godownName);
          setGodownAddress(item.godownAddress);
          setCity(item.city);
          setState(item.state);
          setPostalCode(item.postalCode);
          setDescription(item.description);
          setImageUrls(item.imageUrls);
          setStockStatus(item.stockStatus);
        }
      }
      if (active) setLoadingInit(false);
    })();
    return () => {
      active = false;
    };
  }, [editIngredientId, presetGodownId]);

  const handleSelectGodown = (gid: string) => {
    if (gid === selectedGodownId) {
      setSelectedGodownId('');
      setGodownName('');
      setGodownAddress('');
      setCity('');
      setState('');
      setPostalCode('');
      return;
    }
    const found = godowns.find((g) => g.id === gid);
    if (!found) return;
    setSelectedGodownId(found.id);
    setGodownName(found.godownName);
    setGodownAddress(found.address);
    setCity(found.city);
    setState(found.state);
    setPostalCode(found.postalCode);
  };

  const handleUploadImage = async () => {
    setUploadingImage(true);
    const res = await newSupplierHubService.pickAndUploadIngredientImage();
    setUploadingImage(false);
    if (res.cancelled) return;
    if (res.error || !res.image) {
      showToast(res.error || 'Image upload failed.');
      return;
    }
    setImageUrls((prev) => [...prev, res.image!]);
    showToast('Ingredient photo uploaded to Supabase Storage.');
  };

  const handleRemoveImage = (pathOrUrl: string) => {
    setImageUrls((prev) => prev.filter((img) => img.path !== pathOrUrl && img.url !== pathOrUrl));
  };

  const handleSubmit = async () => {
    setFormError(null);
    const check = validateIngredientInput({
      ingredientName,
      ingredientCategory,
      availableQuantityKg: Number(availableQuantityKg),
      qualityGrade,
      customQualitySpecs,
      pricePerKg: pricePerKg.trim() ? Number(pricePerKg) : null,
      availableFromDate,
      godownId: selectedGodownId || undefined,
      godownName,
      godownAddress,
      city,
      state,
      postalCode,
      description,
      imageUrls,
      stockStatus,
    });

    if (!check.ok) {
      setFormError(check.error);
      showToast(check.error);
      return;
    }

    setSaving(true);
    const res = editIngredientId
      ? await newSupplierHubService.updateIngredient(editIngredientId, check.data)
      : await newSupplierHubService.createIngredient(check.data);
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error || 'Unable to save raw ingredient.');
      showToast(res.error || 'Unable to save raw ingredient.');
      return;
    }

    showToast(
      editIngredientId
        ? `${check.data.ingredientName} updated in Supplier Hub.`
        : `${check.data.ingredientName} published to Supplier Hub (${check.data.city}, ${check.data.state}).`
    );
    router.replace('/supplier/newSupplierHubDashboard');
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title={editIngredientId ? 'Edit Raw Ingredient' : 'Publish Raw Ingredient'}
        showBack
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" />
          <Text style={styles.kicker}>SUPPLIER HUB · 15-FIELD RAW MATERIAL FORM</Text>
          <Text style={styles.title}>
            {editIngredientId ? 'Update Harvest / Stock Listing' : 'Add Raw Agricultural Ingredient'}
          </Text>
          <Text style={styles.sub}>
            Specify exact physical warehouse / godown City & State where this stock is stored.
          </Text>
        </View>

        {formError && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        )}

        {loadingInit ? (
          <Text style={styles.loadingText}>Loading listing form...</Text>
        ) : (
          <>
            <SectionTitle title="1. Ingredient & Grade Specifications" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" />
              <Input
                label="Ingredient Name *"
                value={ingredientName}
                onChangeText={handleIngredientNameChange}
                placeholder="e.g. Raw Green Mango (Totapuri), Guntur Teja Chilli"
              />

              <Text style={styles.fieldLabel}>Ingredient Category *</Text>
              <FilterChips
                options={categoryOptions}
                selected={ingredientCategory}
                onSelect={handleCategorySelect}
              />

              <View style={styles.unitHintRow} testID="ingredient-unit-badge">
                <Ionicons
                  name={unitMeta.unit === 'Liters' ? 'water-outline' : 'scale-outline'}
                  size={14}
                  color={Burgundy.goldLight}
                />
                <Text style={styles.unitHintText}>
                  Measurement Unit: {unitMeta.pluralLabel} ({unitMeta.shortUnit})
                </Text>
              </View>

              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Input
                    label={`Available Quantity (${unitMeta.pluralLabel}) *`}
                    value={availableQuantityKg}
                    onChangeText={setAvailableQuantityKg}
                    keyboardType="decimal-pad"
                    placeholder={unitMeta.unit === 'Liters' ? 'e.g. 500 (Liters)' : 'e.g. 2500'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    label={`Price per ${unitMeta.singularLabel} (INR, optional)`}
                    value={pricePerKg}
                    onChangeText={setPricePerKg}
                    keyboardType="decimal-pad"
                    placeholder="Leave blank if Negotiable"
                  />
                </View>
              </View>

              <Text style={styles.fieldLabel}>Quality Grade *</Text>
              <FilterChips
                options={[...QUALITY_GRADE_OPTIONS]}
                selected={qualityGrade}
                onSelect={setQualityGrade}
              />

              <Input
                label={
                  qualityGrade === 'Custom Grade'
                    ? 'Custom Quality Specifications *'
                    : 'Custom Quality Specifications (optional)'
                }
                value={customQualitySpecs}
                onChangeText={setCustomQualitySpecs}
                multiline
                placeholder="e.g. Moisture < 8%, Firm unripe, Zero blemish"
              />

              <Input
                label="Available From Date (YYYY-MM-DD) *"
                value={availableFromDate}
                onChangeText={setAvailableFromDate}
                placeholder="YYYY-MM-DD"
              />

              <Text style={styles.fieldLabel}>Stock Status *</Text>
              <FilterChips
                options={STOCK_STATUS_OPTIONS}
                selected={stockStatus}
                onSelect={(val) => setStockStatus(val as SupplierHubStockStatus)}
              />

              <Input
                label="Detailed Ingredient Description"
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Harvest batch details, origin farm belt, packaging weight, shelf storage method..."
              />
            </View>

            <SectionTitle title="2. Physical Godown / Stock Location (Mandatory City & State)" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" />
              {godowns.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Text style={styles.fieldLabel}>
                    Reuse Existing Supplier Godown (or leave unselected to enter new warehouse):
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {godowns.map((g) => {
                      const active = selectedGodownId === g.id;
                      return (
                        <Pressable
                          key={g.id}
                          onPress={() => handleSelectGodown(g.id)}
                          style={[styles.godownChip, active && styles.godownChipActive]}
                        >
                          <Text style={[styles.godownChipText, active && { color: '#FFFFFF' }]}>
                            {g.godownName} ({g.city}, {g.state})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              <Input
                label="Godown / Warehouse Name *"
                value={godownName}
                onChangeText={(t) => {
                  setSelectedGodownId('');
                  setGodownName(t);
                }}
                placeholder="e.g. Sri Lakshmi Agricultural Warehouse"
              />
              <Input
                label="Godown Location / Full Address *"
                value={godownAddress}
                onChangeText={(t) => {
                  setSelectedGodownId('');
                  setGodownAddress(t);
                }}
                placeholder="e.g. Main Road, Industrial Area"
              />
              <View style={styles.row2}>
                <View style={{ flex: 1 }}>
                  <Input
                    label="City *"
                    value={city}
                    onChangeText={(t) => {
                      setSelectedGodownId('');
                      setCity(t);
                    }}
                    placeholder="e.g. Chittoor"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    label="State *"
                    value={state}
                    onChangeText={(t) => {
                      setSelectedGodownId('');
                      setState(t);
                    }}
                    placeholder="e.g. Andhra Pradesh"
                  />
                </View>
              </View>
              <Input
                label="Postal Code (optional)"
                value={postalCode}
                onChangeText={(t) => {
                  setSelectedGodownId('');
                  setPostalCode(t);
                }}
                placeholder="e.g. 517001"
              />
            </View>

            <SectionTitle title="3. Upload Ingredient Images (Supabase Storage)" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" />
              <Button
                title={uploadingImage ? 'Uploading Photo...' : 'Upload Ingredient Image'}
                variant="secondary"
                compact
                loading={uploadingImage}
                leftIcon={<Ionicons name="cloud-upload-outline" size={16} color={Burgundy.cream} />}
                onPress={handleUploadImage}
              />

              {imageUrls.length === 0 ? (
                <Text style={styles.helperText}>
                  Photos are uploaded directly to Supabase Storage bucket fpo-marketplace-media.
                </Text>
              ) : (
                <View style={styles.imgGrid}>
                  {imageUrls.map((img) => (
                    <View key={img.url} style={styles.imgItem}>
                      <Image source={{ uri: img.url }} style={styles.previewImg} resizeMode="cover" />
                      <Pressable
                        onPress={() => handleRemoveImage(img.path || img.url)}
                        style={styles.removeBadge}
                        accessibilityLabel="Remove uploaded photo"
                      >
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <Button
              title={editIngredientId ? 'Save Updated Raw Ingredient' : 'Publish Raw Ingredient'}
              loading={saving}
              onPress={handleSubmit}
            />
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
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 90,
    gap: 14,
  },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.38)',
  },
  errorText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 24 },
  fieldLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  unitHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  unitHintText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.goldLight,
  },
  row2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  godownChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
  },
  godownChipActive: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.gold,
  },
  godownChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  helperText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  imgGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  imgItem: { position: 'relative', width: 88, height: 88, borderRadius: 12, overflow: 'hidden' },
  previewImg: { width: '100%', height: '100%' },
  removeBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(31, 41, 55, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
