import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import {
  FIFO_STATUS_LABELS,
  type PreservationFifoStatus,
} from '@/services/newFifoBatchAllocationRules';
import type { EnrichedPreservationBatch } from '@/services/newFifoBatchAllocationService';
import { NewBatchAllocationHistory } from './newBatchAllocationHistory';

export interface NewPreservationBatchCardProps {
  batch: EnrichedPreservationBatch;
  busy?: boolean;
  onUpdateStatus: (recordId: string, nextStatus: PreservationFifoStatus, reason?: string) => void;
  onProceedToStep7: () => void;
}

function getStatusTone(status: PreservationFifoStatus): 'green' | 'amber' | 'red' | 'blue' {
  switch (status) {
    case 'RELEASED':
      return 'green';
    case 'READY_FOR_RELEASE':
      return 'blue';
    case 'PRESERVING':
    case 'MATURATION_IN_PROGRESS':
      return 'amber';
    case 'EXHAUSTED':
      return 'blue';
    case 'CANCELLED':
    case 'ON_HOLD':
      return 'red';
  }
}

export function NewPreservationBatchCard({
  batch,
  busy = false,
  onUpdateStatus,
  onProceedToStep7,
}: NewPreservationBatchCardProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const { duration } = batch;
  const statusLabel = FIFO_STATUS_LABELS[batch.fifoStatus] || batch.fifoStatus;

  const isEligibleQueue = batch.fifoStatus === 'RELEASED' && batch.availableQuantityKg > 0;
  const canMarkReady =
    batch.fifoStatus === 'PRESERVING' || batch.fifoStatus === 'MATURATION_IN_PROGRESS';
  const canConfirmRelease =
    batch.fifoStatus === 'READY_FOR_RELEASE' ||
    batch.fifoStatus === 'PRESERVING' ||
    batch.fifoStatus === 'MATURATION_IN_PROGRESS';
  const canPutOnHold =
    batch.fifoStatus === 'PRESERVING' ||
    batch.fifoStatus === 'MATURATION_IN_PROGRESS' ||
    batch.fifoStatus === 'READY_FOR_RELEASE' ||
    batch.fifoStatus === 'RELEASED';
  const canCancel =
    batch.fifoStatus !== 'CANCELLED' &&
    batch.fifoStatus !== 'EXHAUSTED' &&
    batch.allocatedQuantityKg <= 0;

  return (
    <View style={[styles.card, WebGlassStyle.card(20)]} testID={`preservation-card-${batch.batchCode}`}>
      <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />

      {/* Top Row: Unique Batch ID + FIFO Queue Rank + Status */}
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.codeRow}>
            <Text style={styles.batchCode}>{batch.batchCode}</Text>
            {batch.fifoQueueRank != null && isEligibleQueue && (
              <View style={[styles.fifoBadge, batch.fifoQueueRank === 1 && styles.fifoBadgeFirst]}>
                <Text
                  style={[
                    styles.fifoBadgeText,
                    batch.fifoQueueRank === 1 && styles.fifoBadgeTextFirst,
                  ]}
                >
                  {batch.fifoQueueRank === 1 ? 'FIFO #1 · NEXT' : `FIFO #${batch.fifoQueueRank}`}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.productName}>{batch.productName}</Text>
          <Text style={styles.subMeta}>
            {batch.productionBatchId ? `Prod #${batch.productionBatchId} · ` : ''}
            v{batch.recipeVersion} · {batch.storageLocation}
          </Text>
        </View>
        <StatusBadge label={statusLabel} tone={getStatusTone(batch.fifoStatus)} />
      </View>

      {/* Preservation Dates Grid */}
      <View style={styles.dateGrid}>
        <View style={styles.dateCell}>
          <Text style={styles.cellLabel}>Preservation Start</Text>
          <Text style={styles.cellVal}>{duration.preservationStartDate}</Text>
        </View>
        <View style={styles.dateCell}>
          <Text style={styles.cellLabel}>Expected Release</Text>
          <Text style={styles.cellVal}>{duration.expectedReleaseDate}</Text>
        </View>
        <View style={styles.dateCell}>
          <Text style={styles.cellLabel}>Actual Release</Text>
          <Text style={[styles.cellVal, !duration.actualReleaseDate && styles.cellMuted]}>
            {duration.actualReleaseDate ?? 'Pending Release'}
          </Text>
        </View>
      </View>

      {/* Preservation Duration Progress */}
      <View style={styles.durationBox}>
        <View style={styles.durationHeader}>
          <Text style={styles.durationTitle}>
            Preservation Duration: {duration.totalPreservationDays} days
          </Text>
          <Text style={styles.durationStat}>
            Completed: {duration.completedDays}d · Remaining: {duration.remainingDays}d
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${duration.progressPercent}%` }]} />
        </View>
        {duration.isOverdueForRelease && (
          <Text style={styles.readyNotice}>
            Maturation window complete — requires explicit Manufacturer/QA confirmation to release for FIFO allocation.
          </Text>
        )}
      </View>

      {/* Stock Quantities Breakdown */}
      <View style={styles.stockRow}>
        <View style={styles.stockCell}>
          <Text style={styles.cellLabel}>Original</Text>
          <Text style={styles.stockVal}>
            {batch.originalQuantityKg} {batch.unitLabel}
          </Text>
        </View>
        <View style={styles.stockCell}>
          <Text style={styles.cellLabel}>Allocated</Text>
          <Text style={[styles.stockVal, styles.stockAllocated]}>
            {batch.allocatedQuantityKg} {batch.unitLabel}
          </Text>
        </View>
        <View style={styles.stockCell}>
          <Text style={styles.cellLabel}>Available</Text>
          <Text style={[styles.stockVal, styles.stockAvailable]}>
            {batch.availableQuantityKg} {batch.unitLabel}
          </Text>
        </View>
      </View>

      {Boolean(batch.remarks) && <Text style={styles.remarks}>Notes: {batch.remarks}</Text>}
      {Boolean(batch.holdOrCancelReason) && (
        <Text style={styles.holdReason}>Reason: {batch.holdOrCancelReason}</Text>
      )}

      {/* Manufacturer Lifecycle Controls */}
      <View style={styles.actionsWrap}>
        {canMarkReady && (
          <Button
            title="Mark Ready for Release"
            compact
            disabled={busy}
            onPress={() => onUpdateStatus(batch.id, 'READY_FOR_RELEASE')}
          />
        )}
        {canConfirmRelease && (
          <Button
            title="Confirm Release (FIFO)"
            compact
            disabled={busy}
            onPress={() => onUpdateStatus(batch.id, 'RELEASED')}
          />
        )}
        {batch.fifoStatus === 'READY_FOR_RELEASE' && (
          <Button title="Step 7 QA →" variant="secondary" compact onPress={onProceedToStep7} />
        )}
        {batch.fifoStatus === 'ON_HOLD' && (
          <Button
            title="Resume Preserving"
            compact
            disabled={busy}
            onPress={() => onUpdateStatus(batch.id, 'PRESERVING')}
          />
        )}
        {canPutOnHold && (
          <Pressable
            disabled={busy}
            onPress={() => onUpdateStatus(batch.id, 'ON_HOLD', 'Quality hold placed by Manufacturer')}
            accessibilityRole="button"
            style={styles.outlineWarnBtn}
          >
            <Text style={styles.outlineWarnText}>Put On Hold</Text>
          </Pressable>
        )}
        {canCancel && (
          <Pressable
            disabled={busy}
            onPress={() => onUpdateStatus(batch.id, 'CANCELLED', 'Batch cancelled before allocation')}
            accessibilityRole="button"
            style={styles.outlineDangerBtn}
          >
            <Text style={styles.outlineDangerText}>Cancel Batch</Text>
          </Pressable>
        )}
      </View>

      {/* Expandable Allocation History */}
      <Pressable
        onPress={() => setHistoryOpen((v) => !v)}
        accessibilityRole="button"
        style={styles.historyToggle}
      >
        <View style={styles.historyToggleLeft}>
          <Ionicons name="git-branch-outline" size={14} color={Burgundy.goldLight} />
          <Text style={styles.historyToggleText}>
            Allocation History ({batch.allocations.length})
          </Text>
        </View>
        <Ionicons
          name={historyOpen ? 'chevron-up' : 'chevron-down'}
          size={15}
          color={Burgundy.goldLight}
        />
      </Pressable>

      {historyOpen && (
        <View style={styles.historyBody}>
          <NewBatchAllocationHistory
            allocations={batch.allocations}
            mode="batch"
            emptyMessage="No customer orders allocated from this batch yet."
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 11,
    overflow: 'hidden',
    position: 'relative',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  batchCode: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: Burgundy.goldLight,
    letterSpacing: 0.4,
  },
  fifoBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(110, 231, 183, 0.45)',
  },
  fifoBadgeFirst: {
    backgroundColor: '#059669',
    borderColor: '#34D399',
  },
  fifoBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    color: '#A7F3D0',
    letterSpacing: 0.4,
  },
  fifoBadgeTextFirst: {
    color: '#FFFFFF',
  },
  productName: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
  },
  subMeta: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: Burgundy.creamMuted,
  },
  dateGrid: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 10,
  },
  dateCell: { flex: 1, gap: 2 },
  cellLabel: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: Burgundy.creamMuted,
  },
  cellVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  cellMuted: {
    color: Burgundy.creamMuted,
    fontFamily: Fonts.sans,
  },
  durationBox: {
    gap: 6,
  },
  durationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  durationTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  durationStat: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: Burgundy.goldLight,
  },
  progressTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  readyNotice: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: '#FDE68A',
    lineHeight: 16,
  },
  stockRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stockCell: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  stockVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: Burgundy.cream,
  },
  stockAllocated: {
    color: '#FBBF24',
  },
  stockAvailable: {
    color: '#34D399',
  },
  remarks: {
    fontFamily: Fonts.sans,
    fontStyle: 'italic',
    fontSize: 11.5,
    color: Burgundy.creamSoft,
  },
  holdReason: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: '#FCA5A5',
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 224, 190, 0.14)',
    alignItems: 'center',
  },
  outlineWarnBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.55)',
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
  },
  outlineWarnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#FDE68A',
  },
  outlineDangerBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.55)',
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
  },
  outlineDangerText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#FCA5A5',
  },
  historyToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  historyToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  historyToggleText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: Burgundy.goldLight,
  },
  historyBody: {
    backgroundColor: BrandPalette.white,
    borderRadius: Radii.md,
    padding: 8,
  },
});
