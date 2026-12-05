import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FilterChips } from '@/components/common/FilterChips';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { createBatchSchema } from '@/services';

const PRODUCTS = ['Avakaya Mango Pickle', 'Classic Lemon Pickle', 'Gongura Pickle', 'Green Chilli Pickle'];
const OPERATORS = ['R. Prasad', 'K. Madhavi', 'M. Srinivas'];

export default function ManufacturerCreateBatchScreen() {
  const router = useRouter();
  const createProductionBatch = useAppStore((s) => s.createProductionBatch);

  const [productName, setProductName] = useState(PRODUCTS[0]);
  const [recipeVersion, setRecipeVersion] = useState('Recipe v3.2');
  const [targetKgStr, setTargetKgStr] = useState('80');
  const [operator, setOperator] = useState(OPERATORS[0]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targetKg = Math.max(0, Number(targetKgStr) || 0);

  const handleCreate = () => {
    const parsed = createBatchSchema.safeParse({
      productName: productName.trim(),
      recipeVersion: recipeVersion.trim(),
      targetKg,
      operator: operator.trim(),
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Check batch parameters');
      return;
    }
    const batch = createProductionBatch(
      parsed.data.productName,
      parsed.data.recipeVersion,
      parsed.data.targetKg,
      parsed.data.operator
    );
    router.replace(`/manufacturer/batch/${batch.id}` as any);
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <TopBar title="Create Production Batch" showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Start new pickle batch</Text>
        <Text style={styles.sub}>
          Links raw material lots from Jeedimetla store and creates QA validation gates.
        </Text>

        {errorMsg && (
          <View style={styles.errBox}>
            <Text style={styles.errText}>{errorMsg}</Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.label}>Select recipe / product</Text>
          <FilterChips options={PRODUCTS} selected={productName} onSelect={setProductName} />

          <Text style={styles.label}>Recipe version</Text>
          <TextInput value={recipeVersion} onChangeText={setRecipeVersion} style={styles.input} />

          <Text style={styles.label}>Target batch yield (kg)</Text>
          <TextInput
            value={targetKgStr}
            onChangeText={setTargetKgStr}
            keyboardType="numeric"
            style={styles.input}
          />

          <Text style={styles.label}>Lead floor operator</Text>
          <FilterChips options={OPERATORS} selected={operator} onSelect={setOperator} />
        </View>

        <View style={styles.estimateCard}>
          <Text style={styles.estHeading}>Estimated raw material allocation</Text>
          <View style={styles.estRow}>
            <Text style={styles.estKey}>Primary base produce (62%)</Text>
            <Text style={styles.estVal}>{Math.round(targetKg * 0.62)} kg</Text>
          </View>
          <View style={styles.estRow}>
            <Text style={styles.estKey}>Cold-pressed oil (16%)</Text>
            <Text style={styles.estVal}>{Math.round(targetKg * 0.16)} L</Text>
          </View>
          <View style={styles.estRow}>
            <Text style={styles.estKey}>Spice & rock salt blend (22%)</Text>
            <Text style={styles.estVal}>{Math.round(targetKg * 0.22)} kg</Text>
          </View>
        </View>

        <Button title="Create & allocate batch" fullWidth onPress={handleCreate} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  title: { fontFamily: Fonts.serif, fontSize: 25, color: Colors.ink, marginTop: 16 },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 4, marginBottom: 14 },
  errBox: {
    backgroundColor: Colors.chiliRedSoft,
    borderRadius: Radii.md,
    padding: 10,
    marginBottom: 12,
  },
  errText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.chiliRedDark },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.muted, marginTop: 6 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Colors.creamWarm,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    color: Colors.ink,
  },
  estimateCard: {
    marginTop: 14,
    marginBottom: 18,
    backgroundColor: Colors.paleGreen,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
  },
  estHeading: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.darkGreen, marginBottom: 2 },
  estRow: { flexDirection: 'row', justifyContent: 'space-between' },
  estKey: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink },
  estVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
});
