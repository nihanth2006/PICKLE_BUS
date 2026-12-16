import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Fonts, Radii } from '@/constants/theme';
import type { OrderBatchAllocationSummary } from '@/services/newCustomerOrderRules';

export interface NewBatchAllocationHistoryProps {
  allocations: OrderBatchAllocationSummary[];
  mode?: 'order' | 'batch' | 'global';
  emptyMessage?: string;
}

function statusPillStyle(status: OrderBatchAllocationSummary['allocationStatus']) {
  switch (status) {
    case 'DISPATCHED':
      return { bg: '#DCFCE7', border: '#86EFAC', text: '#166534', label: 'Dispatched' };
    case 'RESTORED':
      return { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E', label: 'Restored' };
    case 'CANCELLED':
      return { bg: '#FEE2E2', border: '#FCA5A5', text: '#991B1B', label: 'Cancelled' };
    default:
      return { bg: '#DBEAFE', border: '#93C5FD', text: '#1E40AF', label: 'Allocated (FIFO)' };
  }
}

function formatAllocationTs(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NewBatchAllocationHistory({
  allocations,
  mode = 'order',
  emptyMessage = 'No FIFO preservation batch allocations recorded yet.',
}: NewBatchAllocationHistoryProps) {
  if (!allocations || allocations.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Ionicons name="layers-outline" size={18} color={BrandPalette.textMuted} />
        <Text style={styles.emptyText}>{emptyMessage}</Text>
      </View>
    );
  }

  const totalAllocatedKg = allocations
    .filter((a) => a.allocationStatus !== 'RESTORED' && a.allocationStatus !== 'CANCELLED')
    .reduce((sum, a) => sum + Number(a.allocatedQuantityKg || 0), 0);

  return (
    <View style={styles.container}>
      {mode === 'order' && (
        <View style={styles.summaryStrip}>
          <Text style={styles.summaryLabel}>
            {allocations.length === 1
              ? '1 Preservation Batch Assigned (FIFO)'
              : `${allocations.length} Preservation Batches Split (FIFO)`}
          </Text>
          <Text style={styles.summaryQty}>{Number(totalAllocatedKg.toFixed(3))} kg</Text>
        </View>
      )}

      {allocations.map((alloc) => {
        const pill = statusPillStyle(alloc.allocationStatus);
        return (
          <View key={alloc.id} style={styles.rowCard} testID={`fifo-alloc-${alloc.batchCode}`}>
            <View style={styles.rowTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.batchCode}>{alloc.batchCode}</Text>
                <Text style={styles.productName}>
                  {alloc.productName}
                  {mode !== 'order' ? ` · Order #${alloc.orderNumber}` : ''}
                </Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: pill.bg, borderColor: pill.border }]}>
                <Text style={[styles.statusBadgeText, { color: pill.text }]}>{pill.label}</Text>
              </View>
            </View>

            <View style={styles.metaGrid}>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>Allocated Qty</Text>
                <Text style={styles.metaVal}>
                  {Number(alloc.allocatedQuantityKg.toFixed(3))} {alloc.unit || 'kg'}
                </Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>Preservation Start</Text>
                <Text style={styles.metaVal}>{alloc.preservationStartDate}</Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>Allocated At</Text>
                <Text style={styles.metaValSmall}>{formatAllocationTs(alloc.allocatedAt)}</Text>
              </View>
            </View>

            {Boolean(alloc.dispatchReference) && (
              <Text style={styles.dispatchRef}>Dispatch Ref: {alloc.dispatchReference}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  emptyText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textMuted,
    lineHeight: 17,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  summaryLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#065F46',
  },
  summaryQty: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: '#047857',
  },
  rowCard: {
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    gap: 8,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  batchCode: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.blueDark,
    letterSpacing: 0.3,
  },
  productName: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: BrandPalette.textDark,
    marginTop: 1,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
  },
  metaGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metaCell: {
    flex: 1,
    gap: 2,
  },
  metaLabel: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: BrandPalette.textMuted,
  },
  metaVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.textDark,
  },
  metaValSmall: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: BrandPalette.textSecondary,
  },
  dispatchRef: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: BrandPalette.blue,
  },
});
