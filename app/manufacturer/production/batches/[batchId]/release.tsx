import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
  DEFAULT_MANUFACTURER_TIMEZONE,
  deriveBatchDatesFromPackaging,
  evaluateBatchReleaseReadiness,
  formatDisplayDate,
  getRemainingJarsInLot,
  isAuthorizedQaApprover,
} from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { FinishedInventoryLotStatus } from '@/types';

export default function BatchReleaseScreen() {
  const { batchId } = useLocalSearchParams<{ batchId: string }>();
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const pickleRecipes = useAppStore((s) => s.pickleRecipes);
  const plantEmployees = useAppStore((s) => s.plantEmployees);
  const activePlantStaffId = useAppStore((s) => s.activePlantStaffId);
  const role = useAppStore((s) => s.role);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const releaseLocks = useAppStore((s) => s.releaseLocks);

  const setActivePlantStaff = useAppStore((s) => s.setActivePlantStaff);
  const executeFinalBatchRelease = useAppStore((s) => s.executeFinalBatchRelease);
  const publishBatchToCustomerShop = useAppStore((s) => s.publishBatchToCustomerShop);
  const updateReleasedBatchLotStatus = useAppStore((s) => s.updateReleasedBatchLotStatus);

  const batch = batches.find((b) => b.id === batchId);
  const recipe = useMemo(
    () =>
      batch
        ? pickleRecipes.find((r) => r.id === batch.recipeId || r.productId === batch.productId)
        : undefined,
    [batch, pickleRecipes]
  );

  const activeEmployees = useMemo(
    () => plantEmployees.filter((e) => e.isActive),
    [plantEmployees]
  );
  const activeStaff =
    activeEmployees.find((e) => e.id === activePlantStaffId) ?? activeEmployees[0];
  const qaAuth = isAuthorizedQaApprover(activeStaff?.role, role);

  const [reason, setReason] = useState('All curing, sensory, packaging, and reconciliation checks verified.');
  const [lotActionReason, setLotActionReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const batchLots = useMemo(
    () => finishedInventoryLots.filter((l) => l.batchId === batchId),
    [finishedInventoryLots, batchId]
  );

  if (!batch) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Final Batch Release" showBack avatarText="SL" />
        <EmptyState
          icon="shield-checkmark-outline"
          title="Batch not found"
          description="Unable to locate this production batch record."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </BurgundyCanvas>
    );
  }

  const timezone = batch.timezone ?? DEFAULT_MANUFACTURER_TIMEZONE;
  const readiness = evaluateBatchReleaseReadiness(batch, recipe, activeStaff?.role);
  const derivedDates = deriveBatchDatesFromPackaging(batch, recipe);
  const isBusy = submitting || Boolean(releaseLocks[batch.id]);
  const anyUnpublishedReleased = batchLots.some((l) => l.status === 'Released' && !l.publishedToShop);
  const anyPublished = batchLots.some((l) => l.publishedToShop && l.status === 'Published');

  const handleDecision = async (decision: 'Approve & Release' | 'Place on Hold' | 'Reject Batch') => {
    if (isBusy) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await executeFinalBatchRelease(batch.id, decision, reason);
      if (!res.ok) {
        setErrorMsg(res.error || 'Action failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublish = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await publishBatchToCustomerShop(batch.id);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to publish batch to Customer Shop.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLotStatus = async (status: FinishedInventoryLotStatus) => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const msg = lotActionReason.trim() || `Status updated to ${status} by ${activeStaff?.fullName ?? 'QA'}`;
      const res = await updateReleasedBatchLotStatus(batch.id, status, msg);
      if (!res.ok) setErrorMsg(res.error || 'Status update failed.');
      else setLotActionReason('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={`Release · ${batch.id}`} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <View style={styles.rowBetween}>
            <Text style={styles.heroKicker}>FINAL QA RELEASE & SHOP SYNC</Text>
            <StatusBadge
              label={batch.releasedAt ? 'RELEASED' : batch.status}
              tone={
                batch.releasedAt || batch.status === 'COMPLETED'
                  ? 'green'
                  : batch.status === 'REJECTED' || batch.status === 'BLOCKED'
                  ? 'red'
                  : 'amber'
              }
            />
          </View>
          <Text style={styles.heroTitle}>{batch.productName}</Text>
          <Text style={styles.heroSub}>
            {batch.id} · {batch.recipeVersion} · Target {batch.targetKg} kg
          </Text>
          {derivedDates.manufacturingDate && derivedDates.expiryDate && (
            <Text style={styles.heroDates}>
              Mfg Date: {formatDisplayDate(derivedDates.manufacturingDate)} · Expiry:{' '}
              {formatDisplayDate(derivedDates.expiryDate)} ({recipe?.shelfLifeLabel || 'Recipe rule'})
            </Text>
          )}
        </View>

        {/* QA Sign-in Role Switcher */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.cardTitle}>Authorised Approver Check</Text>
              <Text style={styles.subMeta}>
                {activeStaff ? `${activeStaff.fullName} · ${activeStaff.role}` : 'No staff selected'}
              </Text>
            </View>
            <StatusBadge
              label={qaAuth.authorized ? 'AUTHORISED' : 'RESTRICTED'}
              tone={qaAuth.authorized ? 'green' : 'red'}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.staffStrip}>
            {activeEmployees.map((emp) => {
              const selected = emp.id === activeStaff?.id;
              return (
                <Pressable
                  key={emp.id}
                  onPress={() => setActivePlantStaff(emp.id)}
                  style={[styles.staffChip, selected && styles.staffChipActive]}
                >
                  <Text style={[styles.staffChipName, selected && styles.staffChipNameActive]}>
                    {emp.fullName}
                  </Text>
                  <Text style={styles.staffChipRole}>{emp.role}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* 7-Rule Validation Checklist */}
        <Text style={styles.sectionTitle}>
          Batch Release Readiness ({readiness.checksPassed}/{readiness.checksTotal})
        </Text>
        <View style={styles.card}>
          <FrostedBackdrop />
          {batch.releasedAt ? (
            <View style={styles.valRow}>
              <Ionicons name="checkmark-done-circle" size={20} color={Burgundy.mintText} />
              <View style={{ flex: 1 }}>
                <Text style={styles.valTitle}>
                  Released by {batch.releasedBy}
                </Text>
                <Text style={styles.subMeta}>
                  {formatDisplayDate(batch.releasedAt, timezone)} · Duplicate release protection active.
                </Text>
              </View>
            </View>
          ) : readiness.canRelease ? (
            <View style={styles.valRow}>
              <Ionicons name="checkmark-circle" size={20} color={Burgundy.mintText} />
              <View style={{ flex: 1 }}>
                <Text style={styles.valTitle}>All release criteria passed</Text>
                <Text style={styles.subMeta}>
                  Stages, raw materials, curing QA, quality checklist, multi-size packaging, dates, reconciliation, and QA credentials verified.
                </Text>
              </View>
            </View>
          ) : (
            readiness.blockers.map((blk, idx) => (
              <View
                key={blk.code}
                style={[styles.valRow, idx === readiness.blockers.length - 1 && styles.rowLast]}
              >
                <Ionicons name="close-circle" size={18} color={Burgundy.redText} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.valTitle}>{blk.title}</Text>
                  <Text style={styles.subMeta}>{blk.detail}</Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Packaging & Reconciliation Summary */}
        <Text style={styles.sectionTitle}>Packaged Output & Traceability Summary</Text>
        <View style={styles.card}>
          <FrostedBackdrop />
          {batch.packagingLines && batch.packagingLines.length > 0 ? (
            batch.packagingLines.map((line, idx) => (
              <View
                key={line.id}
                style={[styles.valRow, idx === batch.packagingLines!.length - 1 && styles.rowLast]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.valTitle}>
                    {line.jarSize} · {line.acceptedJars} accepted jars (Batch {line.batchCode})
                  </Text>
                  <Text style={styles.subMeta}>
                    Label {line.labelVersion} · Material Lot {line.materialLot} · Completion{' '}
                    {line.packagingCompletionDate || 'Pending'}
                  </Text>
                </View>
                <StatusBadge
                  label={line.finalInspectionPassed ? 'INSPECTED' : 'PENDING'}
                  tone={line.finalInspectionPassed ? 'green' : 'amber'}
                />
              </View>
            ))
          ) : (
            <Text style={styles.subMeta}>
              No packaging lines completed yet. Return to Batch Details → Quality & Pkg.
            </Text>
          )}
          {batch.reconciliation && (
            <Text style={styles.kvLine}>
              Mass Balance: Finished {batch.reconciliation.finishedKg} kg · Accepted{' '}
              {batch.reconciliation.acceptedKg} kg · Packaged {batch.reconciliation.packagedKg} kg
            </Text>
          )}
        </View>

        {errorMsg && <Text style={styles.errBanner}>{errorMsg}</Text>}

        {/* Pre-Release Decision Actions */}
        {!batch.releasedAt && (
          <View style={styles.card}>
            <FrostedBackdrop />
            <Text style={styles.cardTitle}>Final Batch Release Decision</Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Enter formal QA decision reason..."
              multiline
              style={styles.textArea}
            />
            <Button
              title="Approve & Release Batch"
              fullWidth
              loading={isBusy}
              disabled={!readiness.canRelease || isBusy}
              onPress={() => handleDecision('Approve & Release')}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Place on Hold"
                variant="secondary"
                compact
                style={{ flex: 1 }}
                disabled={isBusy}
                onPress={() => handleDecision('Place on Hold')}
              />
              <Button
                title="Reject Batch"
                variant="danger"
                compact
                style={{ flex: 1 }}
                disabled={isBusy}
                onPress={() => handleDecision('Reject Batch')}
              />
            </View>
          </View>
        )}

        {/* Post-Release Finished Inventory & Customer Shop Publication Controls */}
        {batchLots.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Finished Batch Inventory & Customer Shop</Text>
            <View style={styles.card}>
              <FrostedBackdrop />
              {batchLots.map((lot, idx) => {
                const rem = getRemainingJarsInLot(lot);
                const lotTone =
                  lot.status === 'Published'
                    ? 'green'
                    : lot.status === 'Released'
                    ? 'blue'
                    : lot.status === 'Recalled' || lot.status === 'Blocked' || lot.status === 'Expired'
                    ? 'red'
                    : 'amber';
                return (
                  <View
                    key={lot.id}
                    style={[styles.valRow, idx === batchLots.length - 1 && styles.rowLast]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.valTitle}>
                          {lot.jarSize} · {rem} / {lot.acceptedJars} jars available
                        </Text>
                        <StatusBadge label={lot.status.toUpperCase()} tone={lotTone} />
                      </View>
                      <Text style={styles.subMeta}>
                        Price {formatINR(lot.sellingPrice)} · Sold {lot.soldJars} · Batch {lot.batchCode}
                      </Text>
                      <Text style={styles.subMeta}>
                        Mfg {lot.manufacturingDate} · Exp {lot.expiryDate} ({lot.shelfLifeLabel})
                      </Text>
                      {lot.statusReason ? (
                        <Text style={styles.subMeta}>Note: {lot.statusReason}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}

              {anyUnpublishedReleased && (
                <Button
                  title="Make Available in Customer Shop"
                  fullWidth
                  loading={isBusy}
                  onPress={handlePublish}
                />
              )}

              {(anyPublished || batchLots.some((l) => l.status === 'On Hold')) && (
                <View style={{ gap: 8, marginTop: 6 }}>
                  <TextInput
                    value={lotActionReason}
                    onChangeText={setLotActionReason}
                    placeholder="Reason for hold, recall, block, or withdrawal..."
                    style={styles.singleInput}
                  />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {anyPublished && (
                      <Button
                        title="Hold Stock"
                        variant="secondary"
                        compact
                        onPress={() => handleLotStatus('On Hold')}
                      />
                    )}
                    {batchLots.some((l) => l.status === 'On Hold') && (
                      <Button
                        title="Re-Publish to Shop"
                        compact
                        onPress={handlePublish}
                      />
                    )}
                    <Button
                      title="Block"
                      variant="danger"
                      compact
                      onPress={() => handleLotStatus('Blocked')}
                    />
                    <Button
                      title="Recall"
                      variant="danger"
                      compact
                      onPress={() => handleLotStatus('Recalled')}
                    />
                    <Button
                      title="Withdraw"
                      variant="secondary"
                      compact
                      onPress={() => handleLotStatus('Withdrawn')}
                    />
                  </View>
                </View>
              )}

              <Button
                title="View Product in Customer Shop"
                variant="secondary"
                fullWidth
                onPress={() => router.push(`/customer/product/${batchLots[0].productId}` as never)}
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
  scroll: { paddingHorizontal: 18, paddingBottom: 36, gap: 10 },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 5,
    ...Shadows.card,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.7, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.mintText },
  heroDates: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream, marginTop: 8 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  staffStrip: { gap: 8 },
  staffChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  staffChipActive: { borderColor: Burgundy.glassBorderStrong, backgroundColor: Burgundy.chilliRed },
  staffChipName: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  staffChipNameActive: { color: Burgundy.cream },
  staffChipRole: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  valRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0 },
  valTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  subMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  kvLine: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight, marginTop: 4 },
  textArea: {
    minHeight: 70,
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
  singleInput: {
    height: 40,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 10,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    color: Burgundy.cream,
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
});
