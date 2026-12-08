import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';

type AdjType = 'received' | 'dispatched' | 'spoilage' | 'correction';

const ADJUSTMENT_TYPES: { key: AdjType; label: string; desc: string }[] = [
  { key: 'received', label: 'Harvest received (+)', desc: 'Add freshly graded stock into lot' },
  { key: 'dispatched', label: 'Dispatched (-)', desc: 'Deduct fulfilled or sample dispatch' },
  { key: 'spoilage', label: 'Sorting / spoilage (-)', desc: 'Write off damaged or moisture-rejected units' },
  { key: 'correction', label: 'Manual physical count (=)', desc: 'Set exact verified weighbridge total' },
];

export default function SupplierStockUpdateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);
  const adjustIngredientStock = useAppStore((s) => s.adjustIngredientStock);
  const item = ingredients.find((i) => i.id === id);

  const [type, setType] = useState<AdjType>('received');
  const [qtyText, setQtyText] = useState('250');
  const [note, setNote] = useState('');

  if (!item) {
    return (
      <BurgundyCanvas>
        <View style={styles.root}>
          <TopBar title="Stock Update" showBack avatarText="GS" />
          <EmptyState
            icon="cube-outline"
            title="Ingredient not found"
            description="Unable to locate this raw ingredient lot."
            actionLabel="Go back"
            onAction={() => router.back()}
          />
        </View>
      </BurgundyCanvas>
    );
  }

  const parsedQty = Math.max(0, Number(qtyText) || 0);
  const previewStock =
    type === 'received'
      ? item.availableKg + parsedQty
      : type === 'dispatched' || type === 'spoilage'
      ? Math.max(0, item.availableKg - parsedQty)
      : parsedQty;

  const previewStatus =
    previewStock === 0 ? 'Unavailable' : previewStock < 500 ? 'Low stock' : 'Available';

  const handleConfirm = () => {
    adjustIngredientStock(item.id, type, parsedQty);
    router.back();
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title="Update Stock" showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryCard}>
          <FrostedBackdrop variant="elevated" intensity={26} />
          <Text style={styles.itemTitle}>{item.name}</Text>
          <Text style={styles.itemMeta}>
            {item.lotId} · Current available: {formatWeight(item.availableKg, item.unit)}
          </Text>
        </View>

        <Text style={styles.sectionLabel}>Adjustment type</Text>
        <View style={styles.typeList}>
          {ADJUSTMENT_TYPES.map((opt) => {
            const active = opt.key === type;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setType(opt.key)}
                style={[styles.typeCard, active && styles.typeCardActive]}
              >
                <FrostedBackdrop variant={active ? 'elevated' : 'default'} intensity={active ? 26 : 20} />
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <View style={styles.radioDot} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.typeTitle}>{opt.label}</Text>
                  <Text style={styles.typeDesc}>{opt.desc}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Quantity ({item.unit})</Text>
        <TextInput
          value={qtyText}
          onChangeText={setQtyText}
          keyboardType="numeric"
          placeholder={`Enter quantity in ${item.unit}`}
          placeholderTextColor={Burgundy.creamMuted}
          style={styles.input}
        />

        <Text style={styles.sectionLabel}>Weighbridge / yard note (optional)</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Chittoor morning harvest batch #4"
          placeholderTextColor={Burgundy.creamMuted}
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top', paddingTop: 12 }]}
          multiline
        />

        <View style={styles.previewCard}>
          <FrostedBackdrop intensity={24} />
          <View style={styles.previewRow}>
            <Text style={styles.previewLabel}>New available balance</Text>
            <StatusBadge
              label={previewStatus}
              tone={
                previewStatus === 'Available'
                  ? 'green'
                  : previewStatus === 'Low stock'
                  ? 'amber'
                  : 'red'
              }
            />
          </View>
          <Text style={styles.previewValue}>{formatWeight(previewStock, item.unit)}</Text>
          <Text style={styles.previewSub}>
            Reserved stock remains unchanged at {formatWeight(item.reservedKg, item.unit)}.
          </Text>
        </View>

        <Button title="Confirm stock update" fullWidth onPress={handleConfirm} />
        </ScrollView>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  summaryCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 4,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  itemTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  itemMeta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  sectionLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
    marginTop: 18,
    marginBottom: 8,
  },
  typeList: { gap: 8 },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  typeCardActive: { borderColor: Burgundy.gold, backgroundColor: Burgundy.glassElevated },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: Burgundy.creamMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: Burgundy.gold },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Burgundy.gold },
  typeTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  typeDesc: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 1 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 13,
    fontFamily: Fonts.sansMedium,
    fontSize: 14,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  previewCard: {
    marginTop: 18,
    marginBottom: 18,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 4,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(20),
  },
  previewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  previewLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft },
  previewValue: { fontFamily: Fonts.serif, fontSize: 28, color: Burgundy.goldLight },
  previewSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
