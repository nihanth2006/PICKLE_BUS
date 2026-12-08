import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import {
  calculatePackagedKgFromLines,
  computeBatchReconciliation,
} from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';

export default function BatchReconciliationScreen() {
  const { batchId } = useLocalSearchParams<{ batchId: string }>();
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const saveBatchReconciliation = useAppStore((s) => s.saveBatchReconciliation);

  const batch = batches.find((b) => b.id === batchId);

  const [preparedStr, setPreparedStr] = useState(
    String(batch?.reconciliation?.preparedKg ?? batch?.preparedKg ?? batch?.targetKg ?? 0)
  );
  const [finishedStr, setFinishedStr] = useState(
    String(batch?.reconciliation?.finishedKg ?? (batch?.actualKg && batch.actualKg > 0 ? batch.actualKg : batch?.targetKg ?? 0))
  );
  const [samplesStr, setSamplesStr] = useState(
    String(batch?.reconciliation?.samplesKg ?? batch?.samplesKg ?? 0.5)
  );
  const [processWastageStr, setProcessWastageStr] = useState(
    String(batch?.reconciliation?.processWastageKg ?? batch?.wastageKg ?? 1.5)
  );
  const [packagingLossStr, setPackagingLossStr] = useState(
    String(batch?.reconciliation?.packagingLossKg ?? 0.4)
  );
  const [rejectedStr, setRejectedStr] = useState(
    String(batch?.reconciliation?.rejectedKg ?? batch?.rejectedKg ?? 0.5)
  );
  const [explanation, setExplanation] = useState(
    batch?.reconciliation?.varianceExplanation ?? ''
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const liveRecon = useMemo(() => {
    if (!batch) return null;
    return computeBatchReconciliation({
      targetKg: batch.targetKg,
      preparedKg: Math.max(0, Number(preparedStr) || 0),
      finishedKg: Math.max(0, Number(finishedStr) || 0),
      samplesKg: Math.max(0, Number(samplesStr) || 0),
      processWastageKg: Math.max(0, Number(processWastageStr) || 0),
      packagingLossKg: Math.max(0, Number(packagingLossStr) || 0),
      rejectedKg: Math.max(0, Number(rejectedStr) || 0),
      packagingLines: batch.packagingLines ?? [],
      varianceExplanation: explanation,
    });
  }, [
    batch,
    preparedStr,
    finishedStr,
    samplesStr,
    processWastageStr,
    packagingLossStr,
    rejectedStr,
    explanation,
  ]);

  if (!batch || !liveRecon) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Batch Reconciliation" showBack avatarText="SL" />
        <EmptyState
          icon="calculator-outline"
          title="Batch not found"
          description="Unable to locate this production batch for mass balance reconciliation."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </BurgundyCanvas>
    );
  }

  const packagedKgFromLines = calculatePackagedKgFromLines(batch.packagingLines ?? []);
  const overPackaged = liveRecon.packagedKg > liveRecon.acceptedKg + 0.05;

  const handleSave = () => {
    const values = [
      Number(preparedStr),
      Number(finishedStr),
      Number(samplesStr),
      Number(processWastageStr),
      Number(packagingLossStr),
      Number(rejectedStr),
    ];
    if (values.some((v) => Number.isNaN(v) || v < 0)) {
      setErrorMsg('Negative or invalid quantities are not permitted.');
      return;
    }
    const res = saveBatchReconciliation(batch.id, {
      preparedKg: values[0],
      finishedKg: values[1],
      samplesKg: values[2],
      processWastageKg: values[3],
      packagingLossKg: values[4],
      rejectedKg: values[5],
      varianceExplanation: explanation.trim(),
    });
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not save reconciliation.');
      setSavedBanner(false);
      return;
    }
    setErrorMsg(null);
    setSavedBanner(true);
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={`Reconcile · ${batch.id}`} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <View style={styles.rowBetween}>
            <Text style={styles.heroKicker}>MASS BALANCE & YIELD RECONCILIATION</Text>
            <StatusBadge
              label={overPackaged ? 'OVER-PACKAGED' : liveRecon.requiresExplanation ? 'VARIANCE > 5%' : 'BALANCED'}
              tone={overPackaged ? 'red' : liveRecon.requiresExplanation ? 'amber' : 'green'}
            />
          </View>
          <Text style={styles.heroTitle}>{batch.productName}</Text>
          <Text style={styles.heroSub}>
            Target {liveRecon.targetKg} kg · Accepted {liveRecon.acceptedKg} kg · Packaged {packagedKgFromLines} kg · Unpackaged {liveRecon.remainingUnpackagedKg} kg
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Yield & Loss Breakdown (kg)</Text>
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.gridRow}>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLbl}>Prepared Weight (kg)</Text>
              <TextInput value={preparedStr} onChangeText={setPreparedStr} keyboardType="numeric" style={styles.input} />
            </View>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLbl}>Finished Bulk (kg)</Text>
              <TextInput value={finishedStr} onChangeText={setFinishedStr} keyboardType="numeric" style={styles.input} />
            </View>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLbl}>QC Samples (kg)</Text>
              <TextInput value={samplesStr} onChangeText={setSamplesStr} keyboardType="numeric" style={styles.input} />
            </View>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLbl}>Rejected Material (kg)</Text>
              <TextInput value={rejectedStr} onChangeText={setRejectedStr} keyboardType="numeric" style={styles.input} />
            </View>
          </View>

          <View style={styles.gridRow}>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLbl}>Process Wastage (kg)</Text>
              <TextInput value={processWastageStr} onChangeText={setProcessWastageStr} keyboardType="numeric" style={styles.input} />
            </View>
            <View style={styles.fieldCol}>
              <Text style={styles.fieldLbl}>Packaging Loss (kg)</Text>
              <TextInput value={packagingLossStr} onChangeText={setPackagingLossStr} keyboardType="numeric" style={styles.input} />
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Reconciliation Summary</Text>
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Target Batch Yield</Text>
            <Text style={styles.sumVal}>{liveRecon.targetKg} kg</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Accepted Bulk Yield (Finished − Rejected − Samples)</Text>
            <Text style={styles.sumVal}>{liveRecon.acceptedKg} kg</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Total Packaged Weight (From Packaging Lines)</Text>
            <Text style={[styles.sumVal, overPackaged && styles.errText]}>
              {liveRecon.packagedKg} kg
            </Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Remaining Unpackaged Balance</Text>
            <Text style={styles.sumVal}>{liveRecon.remainingUnpackagedKg} kg</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumLbl}>Yield Variance vs Target</Text>
            <Text style={[styles.sumVal, liveRecon.requiresExplanation && styles.warnText]}>
              {liveRecon.varianceKg > 0 ? `+${liveRecon.varianceKg}` : liveRecon.varianceKg} kg ({liveRecon.variancePct}%)
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>
          Variance Explanation {liveRecon.requiresExplanation ? '(Required)' : '(Optional)'}
        </Text>
        <View style={styles.card}>
          <FrostedBackdrop />
          <TextInput
            value={explanation}
            onChangeText={setExplanation}
            placeholder="Explain yield variance, moisture evaporation, cutting trim, or jar breakage..."
            multiline
            style={styles.textArea}
          />
          {errorMsg && <Text style={styles.errBanner}>{errorMsg}</Text>}
          {savedBanner && (
            <View style={styles.okBanner}>
              <Ionicons name="checkmark-circle" size={16} color={Burgundy.mintText} />
              <Text style={styles.okText}>Reconciliation saved to batch audit trail.</Text>
            </View>
          )}
          <View style={{ gap: 10, marginTop: 6 }}>
            <Button title="Save Mass Balance Reconciliation" fullWidth onPress={handleSave} />
            <Button
              title="Proceed to Final QA Release Gate"
              variant="secondary"
              fullWidth
              onPress={() =>
                router.push(`/manufacturer/production/batches/${batch.id}/release` as never)
              }
            />
          </View>
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 36 },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    ...Shadows.card,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.7, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.mintText },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream, marginTop: 16, marginBottom: 8 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 10,
    ...WebGlassStyle.card(Radii.lg),
  },
  gridRow: { flexDirection: 'row', gap: 10 },
  fieldCol: { flex: 1, gap: 4 },
  fieldLbl: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamMuted },
  input: {
    height: 40,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 10,
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(Radii.md),
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  sumLbl: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, flex: 1 },
  sumVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  errText: { color: Burgundy.redText },
  warnText: { color: Burgundy.goldLight },
  textArea: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    padding: 10,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.cream,
    textAlignVertical: 'top',
    ...WebGlassStyle.input(Radii.md),
  },
  errBanner: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.redText,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    padding: 10,
    borderRadius: Radii.md,
  },
  okBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.35)',
    padding: 10,
    borderRadius: Radii.md,
  },
  okText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.mintText },
});
