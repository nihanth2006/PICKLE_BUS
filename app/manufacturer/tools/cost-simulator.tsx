import React, { useState, useMemo } from 'react';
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
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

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
  const showToast = useAppStore((s) => s.showToast);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);
  const createProductionBatch = useAppStore((s) => s.createProductionBatch);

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

  // Handle Batch Approval & Generation (Module 7 & 8)
  const handleConfirmAndGenerateBatch = async () => {
    setSubmittingBatch(true);
    try {
      const batchCode = `PP-${productName.slice(0, 3).toUpperCase()}-2026-${Math.floor(100 + Math.random() * 899)}`;
      
      // Create production batch in store / Supabase
      createProductionBatch(
        productName,
        recipeVersion,
        targetKg,
        'R. Prasad (Plant Supervisor)'
      );

      // Update product price in store / Supabase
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

      showToast(`Batch ${batchCode} generated & price updated to ${formatINR(recommendedSellingPricePerJar)}`);
      setSubmittingBatch(false);
      setShowApprovalModal(false);
      router.replace('/manufacturer/purchase-orders' as any);
    } catch (e: any) {
      setSubmittingBatch(false);
      showToast(e?.message ?? 'Failed to generate batch and update price');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title="Production Cost Simulator" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        
        {/* HERO SUMMARY */}
        <View style={styles.heroCard}>
          <Text style={styles.heroKicker}>LIVE BATCH UNIT ECONOMICS & PRICING</Text>
          <View style={styles.heroGrid}>
            <View style={styles.heroMetric}>
              <Text style={styles.heroVal}>{formatINR(totalProductionCost)}</Text>
              <Text style={styles.heroLbl}>Total production cost</Text>
            </View>
            <View style={styles.heroMetric}>
              <Text style={styles.heroVal}>{formatINR(costPerJar)}</Text>
              <Text style={styles.heroLbl}>Cost per jar ({packageGrams}g)</Text>
            </View>
          </View>

          <View style={styles.heroDivider} />

          <View style={styles.heroGrid}>
            <View style={styles.heroMetric}>
              <Text style={[styles.heroVal, { color: Colors.goldLight }]}>
                {formatINR(recommendedSellingPricePerJar)}
              </Text>
              <Text style={styles.heroLbl}>Suggested Price / Jar ({selectedMarginPct}% margin)</Text>
            </View>
            <View style={styles.heroMetric}>
              <Text style={[styles.heroVal, { color: Colors.goldLight }]}>
                {formatINR(totalExpectedGrossProfit)}
              </Text>
              <Text style={styles.heroLbl}>Projected Gross Profit</Text>
            </View>
          </View>
        </View>

        {/* MODULE 1: PRODUCT & BATCH INPUT */}
        <View style={styles.card}>
          <SectionTitle title="1. Product & Batch Parameters" />
          
          <Text style={styles.label}>Select Pickle Product</Text>
          <FilterChips
            options={DEFAULT_PRODUCTS.map((p) => p.name)}
            selected={productName}
            onSelect={(name) => {
              const p = DEFAULT_PRODUCTS.find((item) => item.name === name);
              if (p) handleSelectProduct(p.id);
            }}
          />

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Recipe Version</Text>
              <TextInput value={recipeVersion} onChangeText={setRecipeVersion} style={styles.input} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Target Quantity (kg)</Text>
              <TextInput
                value={targetQuantityKgStr}
                onChangeText={setTargetQuantityKgStr}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
          </View>

          <Text style={styles.label}>Jar / Package Size</Text>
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
          <View style={styles.cardHeaderRow}>
            <SectionTitle title={`2. Raw Material Cost (${formatINR(totalRawCost)})`} />
            <Button
              title="Add Ingredient"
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
                  <Ionicons name="trash-outline" size={16} color={Colors.chiliRed} />
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* MODULE 3: ADDITIONAL MANUFACTURING EXPENSES */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <SectionTitle title={`3. Manufacturing Expenses (${formatINR(totalExpenseCost)})`} />
            <Button
              title="Add Expense"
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
                <Ionicons name="trash-outline" size={16} color={Colors.chiliRed} />
              </Pressable>
            </View>
          ))}
        </View>

        {/* MODULE 4 & 5: GROSS MARGIN SIMULATOR & SCENARIOS */}
        <View style={styles.card}>
          <SectionTitle title="4 & 5. Gross Margin & Pricing Simulator" />
          
          <Text style={styles.label}>Select Desired Gross Margin %</Text>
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
              <Text style={styles.sumLbl}>Total Production Cost</Text>
              <Text style={styles.sumVal}>{formatINR(totalProductionCost)}</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>Cost Per Kg</Text>
              <Text style={styles.sumVal}>{formatINR(costPerKg)} / kg</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>Cost Per Jar ({packageGrams}g)</Text>
              <Text style={styles.sumVal}>{formatINR(costPerJar)} / jar</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>Recommended Selling Price</Text>
              <Text style={[styles.sumVal, { color: Colors.primaryGreen }]}>
                {formatINR(recommendedSellingPricePerJar)} / jar
              </Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>Projected Gross Profit</Text>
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
          <View style={{ gap: 4 }}>
            <Text style={styles.actTitle}>Ready to approve & generate batch?</Text>
            <Text style={styles.actSub}>
              Current Catalog Price: {formatINR(currentProductPrice)} → New Price: {formatINR(recommendedSellingPricePerJar)} ({priceChangePct >= 0 ? '+' : ''}{priceChangePct.toFixed(1)}%)
            </Text>
          </View>
          <Button
            title="Review & Approve Price Update"
            variant="turmeric"
            fullWidth
            onPress={() => setShowApprovalModal(true)}
            style={{ marginTop: 12 }}
          />
        </View>
      </ScrollView>

      {/* ADD INGREDIENT MODAL */}
      <Modal visible={showAddIngredientModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowAddIngredientModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Add Raw Material Ingredient</Text>
            
            <Text style={styles.label}>Ingredient Name</Text>
            <TextInput value={newIngName} onChangeText={setNewIngName} placeholder="e.g. Turmeric Powder" style={styles.input} />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Quantity</Text>
                <TextInput value={newIngQty} onChangeText={setNewIngQty} keyboardType="numeric" placeholder="10" style={styles.input} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Unit Rate (₹)</Text>
                <TextInput value={newIngCost} onChangeText={setNewIngCost} keyboardType="numeric" placeholder="150" style={styles.input} />
              </View>
            </View>

            <Text style={styles.label}>Supplier / FPO Source</Text>
            <TextInput value={newIngSupplier} onChangeText={setNewIngSupplier} placeholder="e.g. Rythu Seva FPO" style={styles.input} />

            <Button title="Add to Recipe Cost" fullWidth onPress={handleAddIngredient} style={{ marginTop: 10 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* ADD EXPENSE MODAL */}
      <Modal visible={showAddExpenseModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowAddExpenseModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Add Manufacturing Expense</Text>
            
            <Text style={styles.label}>Expense Description</Text>
            <TextInput value={newExpName} onChangeText={setNewExpName} placeholder="e.g. Custom Packaging Surcharge" style={styles.input} />

            <Text style={styles.label}>Total Amount (₹)</Text>
            <TextInput value={newExpAmount} onChangeText={setNewExpAmount} keyboardType="numeric" placeholder="1200" style={styles.input} />

            <Button title="Add Expense Item" fullWidth onPress={handleAddExpense} style={{ marginTop: 10 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* APPROVAL & BATCH GENERATION MODAL */}
      <Modal visible={showApprovalModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowApprovalModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Approve Price & Generate Batch</Text>
            <Text style={styles.modalSub}>
              Confirming this cost simulation will generate a new production batch record and update the selling price in the manufacturer and customer catalogs.
            </Text>

            <View style={styles.approvalInfoBox}>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>Product:</Text>
                <Text style={styles.appVal}>{productName}</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>Target Batch Yield:</Text>
                <Text style={styles.appVal}>{targetKg} kg ({finishedJars} jars of {packageGrams}g)</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>Total Cost:</Text>
                <Text style={styles.appVal}>{formatINR(totalProductionCost)} ({formatINR(costPerJar)}/jar)</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>Gross Margin:</Text>
                <Text style={styles.appVal}>{selectedMarginPct}%</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>Approved Selling Price:</Text>
                <Text style={[styles.appVal, { color: Colors.primaryGreen, fontFamily: Fonts.sansBold }]}>{formatINR(recommendedSellingPricePerJar)} / jar</Text>
              </View>
            </View>

            <Text style={styles.label}>Approval Notes & Sign-off</Text>
            <TextInput
              value={approvalNotes}
              onChangeText={setApprovalNotes}
              placeholder="e.g. Approved by plant manager following cost audit."
              multiline
              style={[styles.input, { height: 72, textAlignVertical: 'top', paddingTop: 10 }]}
            />

            <Button
              title={submittingBatch ? 'Generating Batch & Updating Catalog...' : 'Confirm & Generate Batch'}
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
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 40 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  heroGrid: { flexDirection: 'row', gap: 14 },
  heroMetric: { flex: 1, gap: 2 },
  heroVal: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.white, fontVariant: ['tabular-nums'] },
  heroLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.mintText, lineHeight: 15 },
  heroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: 2 },
  card: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 16,
    gap: 10,
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row2: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 4, marginBottom: 2 },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Colors.ink,
  },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  unitBtnActive: { backgroundColor: Colors.primaryGreen, borderColor: Colors.primaryGreen },
  unitText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  unitTextActive: { color: Colors.white },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.md,
    padding: 10,
    gap: 10,
  },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  itemVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.darkGreen, fontVariant: ['tabular-nums'] },
  deleteBtn: { padding: 4 },
  chipsRow: { gap: 8, paddingVertical: 4 },
  marginChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
  },
  marginChipActive: { backgroundColor: Colors.darkGreen, borderColor: Colors.darkGreen },
  marginChipText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  marginChipTextActive: { color: Colors.white },
  summaryBox: {
    backgroundColor: Colors.paleGreen,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
    marginTop: 10,
  },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLbl: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.darkGreen },
  sumVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.darkGreen, fontVariant: ['tabular-nums'] },
  scenarioGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  scenarioCard: {
    flex: 1,
    backgroundColor: Colors.creamWarm,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    padding: 10,
    alignItems: 'center',
    gap: 3,
  },
  scenarioCardActive: { borderColor: Colors.primaryGreen, backgroundColor: Colors.paleGreen, borderWidth: 1.5 },
  scenTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.darkGreen },
  scenPrice: { fontFamily: Fonts.serif, fontSize: 15, color: Colors.ink, fontVariant: ['tabular-nums'] },
  scenSub: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted },
  actionCard: {
    marginTop: 16,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.primaryGreen,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
  },
  actTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.ink },
  actSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  backdrop: { flex: 1, backgroundColor: 'rgba(23,62,41,0.48)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    maxHeight: '90%',
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, lineHeight: 16 },
  approvalInfoBox: {
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.md,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  approvalLine: { flexDirection: 'row', justifyContent: 'space-between' },
  appLbl: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.muted },
  appVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
});
