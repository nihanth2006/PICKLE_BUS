import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { ManufacturerInventoryLot } from '@/types';

interface LedgerItem {
  id: string;
  ingredientName: string;
  transactionType: string;
  quantity: number;
  unit: string;
  referenceId?: string;
  previousBalance: number;
  newBalance: number;
  createdAt: string;
}

export default function NewRawMaterialInventoryScreen() {
  const router = useRouter();
  const [lots, setLots] = useState<ManufacturerInventoryLot[]>([]);
  const [ledger, setLedger] = useState<LedgerItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const { lots: fetchedLots, ledger: fetchedLedger } =
      await newPhase1InventoryService.getManufacturerInventory();
    setLots(fetchedLots);
    setLedger(
      (fetchedLedger ?? []).map((r: any) => ({
        id: String(r.id),
        ingredientName: String(r.ingredient_name ?? ''),
        transactionType: String(r.transaction_type ?? ''),
        quantity: Number(r.quantity ?? 0),
        unit: String(r.unit ?? 'kg'),
        referenceId: r.reference_id ? String(r.reference_id) : undefined,
        previousBalance: Number(r.previous_balance ?? 0),
        newBalance: Number(r.new_balance ?? 0),
        createdAt: r.created_at ? String(r.created_at).replace('T', ' ').slice(0, 16) : '',
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const totalItems = lots.length;
  const totalAvailable = lots.reduce((s, l) => s + l.availableQty, 0);
  const totalReserved = lots.reduce((s, l) => s + l.reservedQty, 0);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="3. Raw Material Stock" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <NewWorkflowStepTopBanner stepNumber={3} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>INVENTORY & LEDGER · PHASE 1</Text>
          <Text style={styles.heroTitle}>Raw Material Stock Control</Text>
          <Text style={styles.heroSub}>
            Every stock inflow, reservation, and production consumption is permanently recorded in Supabase.
          </Text>
        </View>

        <View style={styles.metricsGrid}>
          <View style={[styles.metricCard, WebGlassStyle.card(18)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
            <Text style={styles.metricLabel}>Total Items</Text>
            <Text style={styles.metricVal}>{totalItems}</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(18)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
            <Text style={styles.metricLabel}>Available Stock</Text>
            <Text style={styles.metricVal}>{totalAvailable.toFixed(1)} kg</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(18)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
            <Text style={styles.metricLabel}>Reserved Stock</Text>
            <Text style={styles.metricVal}>{totalReserved.toFixed(1)} kg</Text>
          </View>
        </View>

        <SectionTitle title="Inventory Stock Lots" />
        <View style={styles.list}>
          {lots.map((lot) => (
            <View key={lot.id} style={[styles.lotCard, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
              <View style={styles.lotTop}>
                <Text style={styles.lotName}>{lot.materialName}</Text>
                <StatusBadge label={lot.qualityStatus} tone="green" />
              </View>
              <Text style={styles.lotMeta}>Supplier: {lot.supplierName} · Lot: {lot.lotId}</Text>
              <Text style={styles.lotLocation}>Storage: {lot.storageLocation}</Text>
              <View style={styles.lotStockRow}>
                <View>
                  <Text style={styles.stockLabel}>Available</Text>
                  <Text style={styles.stockVal}>{lot.availableQty} {lot.unit}</Text>
                </View>
                <View>
                  <Text style={styles.stockLabel}>Reserved</Text>
                  <Text style={styles.stockValRes}>{lot.reservedQty} {lot.unit}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>

        <SectionTitle title="Stock Transaction Ledger" />
        <View style={styles.list}>
          {ledger.map((item) => (
            <View key={item.id} style={[styles.ledgerCard, WebGlassStyle.card(16)]}>
              <FrostedBackdrop intensity={20} variant="default" highlightOpacity={0.16} />
              <View style={styles.ledgerTop}>
                <Text style={styles.ledgerTitle}>{item.ingredientName}</Text>
                <StatusBadge label={item.transactionType} tone="amber" />
              </View>
              <Text style={styles.ledgerDetails}>
                Qty: {item.quantity} {item.unit} · {item.previousBalance} → {item.newBalance} {item.unit}
              </Text>
              <Text style={styles.ledgerTime}>{item.createdAt}</Text>
            </View>
          ))}
        </View>
        <NewWorkflowStepFooter stepNumber={3} continueLabel="Next: Select Pickle Recipe" />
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
  metricsGrid: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  metricCard: {
    flex: 1,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  metricLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  metricVal: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.goldLight },
  list: { gap: 10, marginBottom: 16 },
  lotCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 14,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  lotTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lotName: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  lotMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  lotLocation: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight },
  lotStockRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 8,
    marginTop: 4,
  },
  stockLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  stockVal: { fontFamily: Fonts.sansBold, fontSize: 14, color: '#059669' },
  stockValRes: { fontFamily: Fonts.sansBold, fontSize: 14, color: '#2563EB' },
  ledgerCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  ledgerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ledgerTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  ledgerDetails: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  ledgerTime: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
});
