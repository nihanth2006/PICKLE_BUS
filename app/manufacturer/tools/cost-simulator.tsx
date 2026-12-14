import React, { useState, useMemo, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { FilterChips } from '@/components/common/FilterChips';
import { newBatchService } from '@/services/newBatchService';
import {
  SingleFlightBatchGuard,
  buildBatchDetailsRoute,
  buildConfirmedSimulatorBatchPayload,
  validateSimulatorBatchConfirmation,
  type ConfirmedSimulatorBatchPayload,
} from '@/services/newCostSimulatorBatch';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';

interface CostItem {
  id: string;
  name: string;
  quantity: number;
  unit: 'kg' | 'grams' | 'litres' | 'ml' | 'pieces';
  costPerUnit: number;
  supplier: string;
}

interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
}

const PACKAGE_SIZES = [
  { label: '100g', grams: 100 },
  { label: '250g', grams: 250 },
  { label: '500g', grams: 500 },
  { label: '1kg', grams: 1000 },
];

const DEFAULT_PRODUCTS = [
  { id: 'prod-avakaya', name: 'Andhra Avakaya Mango Pickle', category: 'Fruit & vegetables', currentPrice: 249 },
  { id: 'prod-lemon', name: 'Classic Lemon Pickle', category: 'Fruit & vegetables', currentPrice: 199 },
  { id: 'prod-gongura', name: 'Gongura Pickle', category: 'Salt & herbs', currentPrice: 229 },
  { id: 'prod-chilli', name: 'Green Chilli Pickle', category: 'Spices', currentPrice: 219 },
];

const QUICK_MARGINS = [10, 20, 25, 30, 35, 40, 45, 50];

export default function CostSimulatorScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);
  const createProductionBatch = useAppStore((s) => s.createProductionBatch);
  const batchGuardRef = useRef(
    new SingleFlightBatchGuard<{ payload: ConfirmedSimulatorBatchPayload; batchId: string; persistedToSupabase: boolean }>()
  );
  const submitLockRef = useRef(false);

  // Module 1: Product & Batch Input State
  const [selectedProductId, setSelectedProductId] = useState(DEFAULT_PRODUCTS[0].id);
  const [productName, setProductName] = useState(DEFAULT_PRODUCTS[0].name);
  const [category, setCategory] = useState(DEFAULT_PRODUCTS[0].category);
  const [recipeVersion, setRecipeVersion] = useState('Recipe v3.2');
  const [targetQuantityKgStr, setTargetQuantityKgStr] = useState('80');
  const [packageSizeIndex, setPackageSizeIndex] = useState(2); // 500g default
  const [customPackageGramsStr, setCustomPackageGramsStr] = useState('500');
  const [isCustomSize, setIsCustomSize] = useState(false);
  const [customJarsOverride, setCustomJarsOverride] = useState<string | null>(null);
  const [manufacturingLocation, setManufacturingLocation] = useState('Jeedimetla Plant, Hyderabad, Telangana');

  // Module 2: Raw Material Cost Table State
  const [ingredients, setIngredients] = useState<CostItem[]>([
    { id: 'ing-1', name: 'Raw Totapuri Mango', quantity: 50, unit: 'kg', costPerUnit: 42, supplier: 'RYTHU SEVA (FPO)' },
    { id: 'ing-2', name: 'Cold-pressed Sesame Oil', quantity: 15, unit: 'litres', costPerUnit: 180, supplier: 'GreenHarvest FPO' },
    { id: 'ing-3', name: 'Guntur Red Chilli Powder', quantity: 8, unit: 'kg', costPerUnit: 210, supplier: 'Panchayathi FPO' },
    { id: 'ing-4', name: 'Pure Rock Salt', quantity: 7, unit: 'kg', costPerUnit: 25, supplier: 'Coastal Salts Ltd.' },
    { id: 'ing-5', name: 'Fenugreek & Mustard Seeds', quantity: 3, unit: 'kg', costPerUnit: 95, supplier: 'Krishi Producer Co.' },
  ]);

  // New Ingredient Form State
  const [newIngName, setNewIngName] = useState('');
  const [newIngQty, setNewIngQty] = useState('');
  const [newIngUnit, setNewIngUnit] = useState<CostItem['unit']>('kg');
  const [newIngCost, setNewIngCost] = useState('');
  const [newIngSupplier, setNewIngSupplier] = useState('');
  const [showAddIngredientModal, setShowAddIngredientModal] = useState(false);

  // Module 3: Additional Manufacturing Expenses State
  const [expenses, setExpenses] = useState<ExpenseItem[]>([
    { id: 'exp-1', name: 'Floor & Kitchen Labour Charges', amount: 2800 },
    { id: 'exp-2', name: 'Glass Jars (500g)', amount: 3200 },
    { id: 'exp-3', name: 'Metal Caps & Tamper Seals', amount: 800 },
    { id: 'exp-4', name: 'Water-resistant Labels & Printing', amount: 650 },
    { id: 'exp-5', name: 'Electricity & Steam Curing', amount: 950 },
    { id: 'exp-6', name: 'Water & Plant Utilities', amount: 400 },
    { id: 'exp-7', name: 'Inbound & Outbound Logistics', amount: 1600 },
    { id: 'exp-8', name: 'Cold-room Storage Allocation', amount: 700 },
    { id: 'exp-9', name: 'Machinery Curing & Maintenance', amount: 500 },
    { id: 'exp-10', name: 'Plant Overhead & QA Testing', amount: 1200 },
  ]);

  const [newExpName, setNewExpName] = useState('');
  const [newExpAmount, setNewExpAmount] = useState('');
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);

  // Module 5: Gross Margin Simulator State
  const [selectedMarginPct, setSelectedMarginPct] = useState<number>(40);
  const [customMarginStr, setCustomMarginStr] = useState('40');

  // Module 6: Price Approval & Confirmation State
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [submittingBatch, setSubmittingBatch] = useState(false);

  // Calculations
  const targetKg = Math.max(0, Number(targetQuantityKgStr) || 0);
  const packageGrams = isCustomSize
    ? Math.max(1, Number(customPackageGramsStr) || 500)
    : PACKAGE_SIZES[packageSizeIndex].grams;

  const calculatedJars = targetKg > 0 ? Math.floor((targetKg * 1000) / packageGrams) : 1;
  const finishedJars = customJarsOverride !== null ? Math.max(1, Number(customJarsOverride) || calculatedJars) : calculatedJars;

  const totalRawCost = useMemo(
    () => ingredients.reduce((sum, item) => sum + item.quantity * item.costPerUnit, 0),
    [ingredients]
  );

  const totalExpenseCost = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses]
  );

  const totalProductionCost = totalRawCost + totalExpenseCost;
  const costPerKg = targetKg > 0 ? totalProductionCost / targetKg : 0;
  const costPerJar = finishedJars > 0 ? totalProductionCost / finishedJars : 0;

  // Gross Margin Formula: Selling Price = Unit Cost / (1 - Gross Margin %)
  const marginDecimal = Math.min(0.95, Math.max(0.01, selectedMarginPct / 100));
  const recommendedSellingPricePerJar = costPerJar / (1 - marginDecimal);
  const recommendedSellingPricePerKg = packageGrams > 0 ? recommendedSellingPricePerJar * (1000 / packageGrams) : costPerKg / (1 - marginDecimal);

  const totalExpectedRevenue = finishedJars * recommendedSellingPricePerJar;
  const totalExpectedGrossProfit = totalExpectedRevenue - totalProductionCost;
  const projectedGrossMarginPct = totalExpectedRevenue > 0 ? (totalExpectedGrossProfit / totalExpectedRevenue) * 100 : 0;

  const currentProductPrice = useMemo(() => {
    const found = DEFAULT_PRODUCTS.find((p) => p.id === selectedProductId);
    const mfgFound = manufacturerProducts.find((p) => p.id === selectedProductId);
    return mfgFound?.sellingPrice ?? found?.currentPrice ?? 249;
  }, [selectedProductId, manufacturerProducts]);

  const priceDiff = recommendedSellingPricePerJar - currentProductPrice;
  const priceChangePct = currentProductPrice > 0 ? (priceDiff / currentProductPrice) * 100 : 0;

  // Handlers for adding ingredients
  const handleAddIngredient = () => {
    if (!newIngName.trim() || !newIngQty || !newIngCost) {
      showToast('Please enter ingredient name, quantity and unit cost.');
      return;
    }
    const newItem: CostItem = {
      id: `ing-${Date.now()}`,
      name: newIngName.trim(),
      quantity: Number(newIngQty) || 0,
      unit: newIngUnit,
      costPerUnit: Number(newIngCost) || 0,
      supplier: newIngSupplier.trim() || 'Direct Supplier',
    };
    setIngredients([...ingredients, newItem]);
    setNewIngName('');
    setNewIngQty('');
    setNewIngCost('');
    setNewIngSupplier('');
    setShowAddIngredientModal(false);
    showToast('Ingredient added to cost simulation');
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients(ingredients.filter((i) => i.id !== id));
  };

  // Handlers for adding expenses
  const handleAddExpense = () => {
    if (!newExpName.trim() || !newExpAmount) {
      showToast('Please enter expense name and amount.');
      return;
    }
    const newExp: ExpenseItem = {
      id: `exp-${Date.now()}`,
      name: newExpName.trim(),
      amount: Number(newExpAmount) || 0,
    };
    setExpenses([...expenses, newExp]);
    setNewExpName('');
    setNewExpAmount('');
    setShowAddExpenseModal(false);
    showToast('Manufacturing expense added');
  };

  const handleRemoveExpense = (id: string) => {
    setExpenses(expenses.filter((e) => e.id !== id));
  };

  // Handle Product Selection change
  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    const found = DEFAULT_PRODUCTS.find((p) => p.id === id);
    if (found) {
      setProductName(found.name);
      setCategory(found.category);
    }
  };

  const handleOpenApprovalModal = () => {
    if (submitLockRef.current || submittingBatch) return;
    batchGuardRef.current.reset();
    setShowApprovalModal(true);
  };

  // Handle Batch Approval & Generation (Module 7 & 8)
  const handleConfirmAndGenerateBatch = async () => {
    if (submitLockRef.current) return;

    const verifiedBy =
      manufacturerProfile?.companyName ||
      customerUser?.fullName ||
      customerUser?.email ||
      'R. Prasad (Plant Supervisor)';

    const validationInput = {
      productId: selectedProductId,
      productName,
      category,
      recipeVersion,
      targetKg,
      packageGrams,
      finishedJars,
      manufacturingLocation,
      ingredients,
      expenses,
      totalRawCost,
      totalExpenseCost,
      totalProductionCost,
      costPerKg,
      costPerJar,
      selectedMarginPct,
      recommendedSellingPricePerJar,
      approvalNotes,
      verifiedBy,
    };

    const validation = validateSimulatorBatchConfirmation(validationInput);
    if (!validation.valid) {
      showToast(validation.error || 'Please check batch inputs before confirming.');
      return;
    }

    submitLockRef.current = true;
    setSubmittingBatch(true);

    try {
      const guardResult = await batchGuardRef.current.runOnce(async () => {
        const payload = buildConfirmedSimulatorBatchPayload(validationInput);

        // 1. Create production batch in store & sync to production_batches
        createProductionBatch(
          payload.productName,
          payload.recipeVersion,
          payload.targetKg,
          payload.verifiedBy,
          {
            id: payload.batchId,
            productId: payload.productId,
            recipeId: payload.recipeId,
            productionLocation: payload.manufacturingLocation,
            productionNotes: payload.approvalNotes,
            lotsUsed: payload.ingredientSnapshot.map((ing, idx) => ({
              ingredient: ing.name,
              lotId: `COST-LOT-${idx + 1}`,
              quantityLabel: `${ing.quantity} ${ing.unit}`,
            })),
            packagingPlan: {
              packagingType: 'Glass Jar',
              jarMaterial: 'Food-grade Amber/Clear Glass',
              jarSize: `${payload.packageGrams} g`,
              plannedJars: payload.finishedJars,
              packagingMaterialLot: 'PKG-SIM-01',
              labelVersion: payload.recipeVersion,
              batchCode: payload.batchId,
              storageInstructions: 'Cool dry ambient storage',
              plannedDate: new Date().toISOString().slice(0, 10),
            },
          }
        );

        // 2. Save immutable verified snapshot to Supabase new_production_batches
        const batchSaveRes = await newBatchService.saveBatchSnapshot({
          batchId: payload.batchId,
          productId: payload.productId,
          pickleName: payload.productName,
          recipeId: payload.recipeId,
          recipeVersion: payload.recipeVersion,
          ingredientSnapshot: payload.ingredientSnapshot,
          verifiedBy: payload.verifiedBy,
          targetKg: payload.targetKg,
          packageGrams: payload.packageGrams,
          finishedJars: payload.finishedJars,
          manufacturingLocation: payload.manufacturingLocation,
          totalProductionCost: payload.totalProductionCost,
          costPerJar: payload.costPerJar,
          selectedMarginPct: payload.selectedMarginPct,
          recommendedSellingPricePerJar: payload.recommendedSellingPricePerJar,
          approvalNotes: payload.approvalNotes,
          expenses: payload.expenses,
        });

        // 3. Update product selling price in store / Supabase
        const mfgProduct = manufacturerProducts.find((p) => p.id === selectedProductId);
        if (mfgProduct) {
          await useAppStore.getState().upsertManufacturerProduct({
            id: mfgProduct.id,
            name: mfgProduct.name,
            category: mfgProduct.category,
            packagingSizes: mfgProduct.packagingSizes,
            shelfLife: mfgProduct.shelfLife,
            sellingPrice: Math.round(recommendedSellingPricePerJar),
            isActive: mfgProduct.isActive,
            imageUrl: mfgProduct.imageUrl,
          });
        }

        return {
          payload,
          batchId: payload.batchId,
          persistedToSupabase: Boolean(batchSaveRes.persistedToSupabase),
        };
      });

      if (guardResult.status === 'skipped_in_flight' || !guardResult.result) {
        return;
      }

      const { payload, persistedToSupabase } = guardResult.result;
      showToast(
        `Batch ${payload.batchId} created & price updated to ${formatINR(recommendedSellingPricePerJar)}`
      );
      setShowApprovalModal(false);
      router.push(buildBatchDetailsRoute(payload, persistedToSupabase) as any);
    } catch (e: any) {
      showToast(e?.message ?? 'Failed to generate batch and update price');
    } finally {
      submitLockRef.current = false;
      setSubmittingBatch(false);
    }
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title={t('manufacturer.screens.costSimulator')} showBack avatarText="SL" />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          
          {/* HERO SUMMARY */}
          <View style={styles.heroCard}>
            <FrostedBackdrop variant="elevated" intensity={30} />
            <Text style={styles.heroKicker}>{t('manufacturer.tools.costSimTitle')}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroMetric}>
                <Text style={styles.heroVal}>{formatINR(totalProductionCost)}</Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.totalBatchCost')}</Text>
              </View>
              <View style={styles.heroMetric}>
                <Text style={styles.heroVal}>{formatINR(costPerJar)}</Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.costPerJar')} ({packageGrams}g)</Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroGrid}>
              <View style={styles.heroMetric}>
                <Text style={[styles.heroVal, { color: Burgundy.goldLight }]}>
                  {formatINR(recommendedSellingPricePerJar)}
                </Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.sellingPrice')} ({selectedMarginPct}%)</Text>
              </View>
              <View style={styles.heroMetric}>
                <Text style={[styles.heroVal, { color: Burgundy.goldLight }]}>
                  {formatINR(totalExpectedGrossProfit)}
                </Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.grossMargin')}</Text>
              </View>
            </View>
          </View>

        {/* MODULE 1: PRODUCT & BATCH INPUT */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <SectionTitle title={t('manufacturer.tools.selectRecipe')} />
          
          <Text style={styles.label}>{t('manufacturer.createBatch.selectPickleProduct')}</Text>
          <FilterChips
            options={DEFAULT_PRODUCTS.map((p) => p.name)}
            selected={productName}
            getLabel={(name) => name}
            onSelect={(name) => {
              const p = DEFAULT_PRODUCTS.find((item) => item.name === name);
              if (p) handleSelectProduct(p.id);
            }}
          />

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('manufacturer.createBatch.reviewSectionRecipe')}</Text>
              <TextInput value={recipeVersion} onChangeText={setRecipeVersion} style={styles.input} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('manufacturer.tools.targetKg')}</Text>
              <TextInput
                value={targetQuantityKgStr}
                onChangeText={setTargetQuantityKgStr}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
          </View>

          <Text style={styles.label}>{t('manufacturer.tools.jarSize')}</Text>
          <View style={styles.unitRow}>
            {PACKAGE_SIZES.map((sz, idx) => {
              const active = !isCustomSize && packageSizeIndex === idx;
              return (
                <Pressable
                  key={sz.label}
                  onPress={() => {
                    setIsCustomSize(false);
                    setPackageSizeIndex(idx);
                    setCustomJarsOverride(null);
                  }}
                  style={[styles.unitBtn, active && styles.unitBtnActive]}
                >
                  <Text style={[styles.unitText, active && styles.unitTextActive]}>{sz.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Expected Finished Jars</Text>
              <TextInput
                value={customJarsOverride !== null ? customJarsOverride : String(finishedJars)}
                onChangeText={setCustomJarsOverride}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Manufacturing Location</Text>
              <TextInput value={manufacturingLocation} onChangeText={setManufacturingLocation} style={styles.input} />
            </View>
          </View>
        </View>

        {/* MODULE 2: RAW MATERIAL COST TABLE */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHeaderRow}>
            <SectionTitle title={`${t('manufacturer.createBatch.reviewSectionLots', { count: ingredients.length })} (${formatINR(totalRawCost)})`} />
            <Button
              title={t('actions.add')}
              compact
              variant="secondary"
              onPress={() => setShowAddIngredientModal(true)}
            />
          </View>

          {ingredients.map((item) => {
            const lineTotal = item.quantity * item.costPerUnit;
            return (
              <View key={item.id} style={styles.itemRow}>
                <View style={{ flex: 2 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSub}>{item.supplier} · {item.quantity} {item.unit}</Text>
                </View>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={styles.itemVal}>{formatINR(lineTotal)}</Text>
                  <Text style={styles.itemSub}>₹{item.costPerUnit}/{item.unit}</Text>
                </View>
                <Pressable onPress={() => handleRemoveIngredient(item.id)} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* MODULE 3: ADDITIONAL MANUFACTURING EXPENSES */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHeaderRow}>
            <SectionTitle title={`${t('manufacturer.tools.totalBatchCost')} (${formatINR(totalExpenseCost)})`} />
            <Button
              title={t('actions.add')}
              compact
              variant="secondary"
              onPress={() => setShowAddExpenseModal(true)}
            />
          </View>

          {expenses.map((exp) => (
            <View key={exp.id} style={styles.itemRow}>
              <Text style={[styles.itemName, { flex: 2 }]}>{exp.name}</Text>
              <Text style={[styles.itemVal, { flex: 1, textAlign: 'right' }]}>{formatINR(exp.amount)}</Text>
              <Pressable onPress={() => handleRemoveExpense(exp.id)} style={styles.deleteBtn}>
                <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
              </Pressable>
            </View>
          ))}
        </View>

        {/* MODULE 4 & 5: GROSS MARGIN SIMULATOR & SCENARIOS */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <SectionTitle title={t('manufacturer.tools.grossMargin')} />
          
          <Text style={styles.label}>{t('manufacturer.tools.grossMargin')} %</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {QUICK_MARGINS.map((m) => {
              const active = selectedMarginPct === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => {
                    setSelectedMarginPct(m);
                    setCustomMarginStr(String(m));
                  }}
                  style={[styles.marginChip, active && styles.marginChipActive]}
                >
                  <Text style={[styles.marginChipText, active && styles.marginChipTextActive]}>{m}%</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.summaryBox}>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.totalBatchCost')}</Text>
              <Text style={styles.sumVal}>{formatINR(totalProductionCost)}</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.costPerJar')} (kg)</Text>
              <Text style={styles.sumVal}>{formatINR(costPerKg)} / kg</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.costPerJar')} ({packageGrams}g)</Text>
              <Text style={styles.sumVal}>{formatINR(costPerJar)}</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.sellingPrice')}</Text>
              <Text style={[styles.sumVal, { color: Burgundy.goldLight }]}>
                {formatINR(recommendedSellingPricePerJar)}
              </Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.grossMargin')}</Text>
              <Text style={styles.sumVal}>{formatINR(totalExpectedGrossProfit)}</Text>
            </View>
          </View>

          {/* Scenario Comparison (30%, 40%, 50%) */}
          <Text style={[styles.label, { marginTop: 12 }]}>Side-by-Side Margin Scenarios</Text>
          <View style={styles.scenarioGrid}>
            {[30, 40, 50].map((scenMargin) => {
              const scenDec = scenMargin / 100;
              const scenPrice = costPerJar / (1 - scenDec);
              const scenProfit = finishedJars * scenPrice - totalProductionCost;
              return (
                <Pressable
                  key={scenMargin}
                  onPress={() => setSelectedMarginPct(scenMargin)}
                  style={[styles.scenarioCard, selectedMarginPct === scenMargin && styles.scenarioCardActive]}
                >
                  <Text style={styles.scenTitle}>{scenMargin}% Margin</Text>
                  <Text style={styles.scenPrice}>{formatINR(scenPrice)}</Text>
                  <Text style={styles.scenSub}>Profit: {formatINR(scenProfit)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* MODULE 6 & 7: PRICE SIMULATION & BATCH GENERATION BUTTON */}
        <View style={styles.actionCard}>
          <FrostedBackdrop variant="elevated" intensity={26} />
          <View style={{ gap: 4 }}>
            <Text style={styles.actTitle}>{t('manufacturer.createBatch.confirmStartBtn')}</Text>
            <Text style={styles.actSub}>
              {formatINR(currentProductPrice)} → {formatINR(recommendedSellingPricePerJar)} ({priceChangePct >= 0 ? '+' : ''}{priceChangePct.toFixed(1)}%)
            </Text>
          </View>
          <Button
            title={t('manufacturer.createBatch.reviewSectionRecipe')}
            variant="turmeric"
            fullWidth
            onPress={handleOpenApprovalModal}
            style={{ marginTop: 12 }}
          />
        </View>
      </ScrollView>

      {/* ADD INGREDIENT MODAL */}
      <Modal visible={showAddIngredientModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowAddIngredientModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>Add Raw Material Ingredient</Text>
            
            <Text style={styles.label}>Ingredient Name</Text>
            <TextInput
              value={newIngName}
              onChangeText={setNewIngName}
              placeholder="e.g. Turmeric Powder"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Quantity</Text>
                <TextInput
                  value={newIngQty}
                  onChangeText={setNewIngQty}
                  keyboardType="numeric"
                  placeholder="10"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Unit Rate (₹)</Text>
                <TextInput
                  value={newIngCost}
                  onChangeText={setNewIngCost}
                  keyboardType="numeric"
                  placeholder="150"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.label}>Supplier / FPO Source</Text>
            <TextInput
              value={newIngSupplier}
              onChangeText={setNewIngSupplier}
              placeholder="e.g. Rythu Seva FPO"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Button title={t('actions.add')} fullWidth onPress={handleAddIngredient} style={{ marginTop: 10 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* ADD EXPENSE MODAL */}
      <Modal visible={showAddExpenseModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowAddExpenseModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>{t('actions.add')}</Text>
            
            <Text style={styles.label}>{t('manufacturer.notebookOcr.product')}</Text>
            <TextInput
              value={newExpName}
              onChangeText={setNewExpName}
              placeholder="..."
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>{t('manufacturer.notebookOcr.totalAmount')}</Text>
            <TextInput
              value={newExpAmount}
              onChangeText={setNewExpAmount}
              keyboardType="numeric"
              placeholder="1200"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Button title={t('actions.add')} fullWidth onPress={handleAddExpense} style={{ marginTop: 10 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* APPROVAL & BATCH GENERATION MODAL */}
      <Modal visible={showApprovalModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowApprovalModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>{t('manufacturer.createBatch.confirmStartBtn')}</Text>
            <Text style={styles.modalSub}>{t('manufacturer.tools.costSimSub')}</Text>

            <View style={styles.approvalInfoBox}>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.notebookOcr.product')}:</Text>
                <Text style={styles.appVal}>{productName}</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.targetKg')}:</Text>
                <Text style={styles.appVal}>{targetKg} kg ({finishedJars})</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.totalBatchCost')}:</Text>
                <Text style={styles.appVal}>{formatINR(totalProductionCost)} ({formatINR(costPerJar)})</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.grossMargin')}:</Text>
                <Text style={styles.appVal}>{selectedMarginPct}%</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.sellingPrice')}:</Text>
                <Text style={[styles.appVal, { color: Burgundy.goldLight, fontFamily: Fonts.sansBold }]}>{formatINR(recommendedSellingPricePerJar)}</Text>
              </View>
            </View>

            <Text style={styles.label}>{t('manufacturer.createBatch.notesLabel')}</Text>
            <TextInput
              value={approvalNotes}
              onChangeText={setApprovalNotes}
              placeholder="..."
              placeholderTextColor={Burgundy.creamMuted}
              multiline
              style={[styles.input, { height: 72, textAlignVertical: 'top', paddingTop: 10 }]}
            />

            <Button
              title={submittingBatch ? t('manufacturer.createBatch.creatingBtn') : t('manufacturer.createBatch.confirmStartBtn')}
              loading={submittingBatch}
              disabled={submittingBatch}
              fullWidth
              onPress={handleConfirmAndGenerateBatch}
              style={{ marginTop: 12 }}
            />
          </Pressable>
        </Pressable>
      </Modal>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 40,
  },
  heroCard: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
    ...WebGlassStyle.elevated(24),
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroGrid: { flexDirection: 'row', gap: 14 },
  heroMetric: { flex: 1, gap: 2 },
  heroVal: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  heroLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 15 },
  heroDivider: { height: 1, backgroundColor: Burgundy.glassBorder, marginVertical: 2 },
  card: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 16,
    gap: 10,
    ...WebGlassStyle.card(20),
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row2: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 4, marginBottom: 2 },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Burgundy.glassDark,
  },
  unitBtnActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  unitText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  unitTextActive: { color: Burgundy.cream },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 10,
  },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  itemVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight, fontVariant: ['tabular-nums'] },
  deleteBtn: { padding: 4 },
  chipsRow: { gap: 8, paddingVertical: 4 },
  marginChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  marginChipActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  marginChipText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  marginChipTextActive: { color: Burgundy.cream },
  summaryBox: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
    marginTop: 10,
  },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLbl: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  sumVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  scenarioGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  scenarioCard: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    alignItems: 'center',
    gap: 3,
  },
  scenarioCardActive: { borderColor: Burgundy.gold, backgroundColor: Burgundy.glassElevated, borderWidth: 1.5 },
  scenTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  scenPrice: { fontFamily: Fonts.serif, fontSize: 15, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  scenSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  actionCard: {
    marginTop: 16,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    ...WebGlassStyle.elevated(24),
  },
  actTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  actSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 2,
    borderColor: '#2563EB',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    maxHeight: '90%',
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, lineHeight: 16 },
  approvalInfoBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  approvalLine: { flexDirection: 'row', justifyContent: 'space-between' },
  appLbl: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamMuted },
  appVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
});
