import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import {
  DELIVERY_STAGES,
  DeliveryShipmentRecord,
  DeliveryStage,
  DeliveryStatusHistoryRecord,
  formatDeliveryTimestamp,
  getNextDeliveryStage,
  getStageDefinition,
  getStageIndex,
  getStageProgressPct,
  isStageCompleted,
  isStageCurrent,
} from '@/services/newDeliveryTrackingRules';

export function getDeliveryStageTone(
  stage: DeliveryStage
): 'green' | 'blue' | 'amber' | 'red' {
  switch (stage) {
    case 'DELIVERED':
      return 'green';
    case 'IN_TRANSIT':
      return 'blue';
    case 'READY_FOR_DISPATCH':
    case 'PREPARING':
    case 'ORDER_CONFIRMED':
    default:
      return 'amber';
  }
}

interface SummaryCardProps {
  shipment: DeliveryShipmentRecord;
  viewerRole: 'supplier' | 'manufacturer';
  onPress: () => void;
}

export function NewDeliverySummaryCard({
  shipment,
  viewerRole,
  onPress,
}: SummaryCardProps) {
  const stageDef = getStageDefinition(shipment.currentStatus);
  const progressPct = getStageProgressPct(shipment.currentStatus);
  const stepNumber = stageDef.stepNumber;
  const counterpartyLabel =
    viewerRole === 'supplier' ? 'Manufacturer' : 'Supplier';
  const counterpartyName =
    viewerRole === 'supplier'
      ? shipment.manufacturerBusinessName
      : shipment.supplierBusinessName;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.summaryCard, pressed && styles.cardPressed]}
    >
      <FrostedBackdrop variant="elevated" intensity={24} />

      <View style={styles.summaryTopRow}>
        <View style={styles.idRow}>
          <Ionicons name="cube-outline" size={14} color={Burgundy.goldLight} />
          <Text style={styles.shipmentIdText}>{shipment.id}</Text>
        </View>
        <StatusBadge
          label={stageDef.label}
          tone={getDeliveryStageTone(shipment.currentStatus)}
        />
      </View>

      <Text style={styles.counterpartyName} numberOfLines={1}>
        {counterpartyLabel}: {counterpartyName}
      </Text>

      <View style={styles.productRow}>
        <Text style={styles.productText} numberOfLines={1}>
          {shipment.productName}
        </Text>
        <View style={styles.qtyChip}>
          <Text style={styles.qtyChipText}>
            {shipment.orderedQuantity.toLocaleString('en-IN')} {shipment.unit}
          </Text>
        </View>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>PO NUMBER</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {shipment.purchaseOrderId}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>ORDER DATE</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {shipment.orderDate || shipment.createdAt.slice(0, 10)}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>VEHICLE</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {shipment.vehicleDetails || 'Not assigned'}
          </Text>
        </View>
      </View>

      {!!shipment.deliveryAddress && (
        <View style={styles.addressRow}>
          <Ionicons name="location-outline" size={13} color={Burgundy.goldLight} />
          <Text style={styles.addressText} numberOfLines={1}>
            {shipment.deliveryAddress}
          </Text>
        </View>
      )}

      {/* 5-Stage Progress Indicator */}
      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressCaption}>
            Stage {stepNumber} of 5 · {stageDef.label}
          </Text>
          <Text style={styles.progressPct}>{progressPct}%</Text>
        </View>
        <View style={styles.progressTrack}>
          {DELIVERY_STAGES.map((st, idx) => {
            const active = idx <= getStageIndex(shipment.currentStatus);
            const done = shipment.currentStatus === 'DELIVERED' || idx < getStageIndex(shipment.currentStatus);
            return (
              <View
                key={st.code}
                style={[
                  styles.progressSegment,
                  done
                    ? styles.progressSegmentDone
                    : active
                    ? styles.progressSegmentCurrent
                    : styles.progressSegmentPending,
                ]}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.updatedFootText}>
          Updated {formatDeliveryTimestamp(shipment.updatedAt)}
        </Text>
        <View style={styles.openCtaRow}>
          <Text style={styles.openCtaText}>
            {viewerRole === 'supplier' ? 'Manage Delivery' : 'Track Live'}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={Burgundy.goldLight} />
        </View>
      </View>
    </Pressable>
  );
}

interface TimelineCardProps {
  shipment: DeliveryShipmentRecord;
  mode: 'supplier' | 'manufacturer';
  advancing?: boolean;
  onAdvancePress?: (nextStage: DeliveryStage) => void;
  onGoToReceiving?: () => void;
}

export function NewDeliveryTimelineCard({
  shipment,
  mode,
  advancing = false,
  onAdvancePress,
  onGoToReceiving,
}: TimelineCardProps) {
  const nextStage = getNextDeliveryStage(shipment.currentStatus);
  const currentDef = getStageDefinition(shipment.currentStatus);

  return (
    <View style={styles.timelineCard}>
      <FrostedBackdrop />

      <View style={styles.timelineHeaderRow}>
        <View>
          <Text style={styles.timelineHeading}>5-Step Delivery Progress</Text>
          <Text style={styles.timelineSub}>
            {mode === 'supplier'
              ? 'Sequential milestones — completed stages are locked.'
              : 'Live read-only timeline updated directly by your supplier.'}
          </Text>
        </View>
        <View style={styles.pctBadge}>
          <Text style={styles.pctBadgeText}>
            {getStageProgressPct(shipment.currentStatus)}%
          </Text>
        </View>
      </View>

      <View style={styles.stepsWrapper}>
        {DELIVERY_STAGES.map((stage, idx) => {
          const isLast = idx === DELIVERY_STAGES.length - 1;
          const completed = isStageCompleted(shipment.currentStatus, stage.code);
          const current = isStageCurrent(shipment.currentStatus, stage.code);
          const tsValue = shipment[stage.timestampField];
          const isDeliveredComplete =
            shipment.currentStatus === 'DELIVERED' && stage.code === 'DELIVERED';

          return (
            <View key={stage.code} style={styles.stepRow}>
              <View style={styles.stepTrack}>
                <View
                  style={[
                    styles.stepCircle,
                    completed && styles.stepCircleGreen,
                    current && !isDeliveredComplete && styles.stepCircleCurrent,
                    isDeliveredComplete && styles.stepCircleGreen,
                  ]}
                >
                  {completed || isDeliveredComplete ? (
                    <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                  ) : current ? (
                    <View style={styles.currentInnerDot} />
                  ) : (
                    <Text style={styles.stepNumPending}>{stage.stepNumber}</Text>
                  )}
                </View>
                {!isLast && (
                  <View
                    style={[
                      styles.stepConnector,
                      completed && styles.stepConnectorGreen,
                    ]}
                  />
                )}
              </View>

              <View
                style={[
                  styles.stepContent,
                  current && !isDeliveredComplete && styles.stepContentHighlighted,
                ]}
              >
                <View style={styles.stepHead}>
                  <View style={styles.stepTitleGroup}>
                    <Text
                      style={[
                        styles.stepLabel,
                        (completed || isDeliveredComplete) && styles.stepLabelCompleted,
                        current && !isDeliveredComplete && styles.stepLabelCurrent,
                      ]}
                    >
                      {stage.stepNumber}. {stage.label}
                    </Text>
                    {current && !isDeliveredComplete && (
                      <View style={styles.currentPill}>
                        <Text style={styles.currentPillText}>ACTIVE</Text>
                      </View>
                    )}
                    {(completed || isDeliveredComplete) && (
                      <View style={styles.donePill}>
                        <Ionicons name="lock-closed" size={9} color="#15803D" />
                        <Text style={styles.donePillText}>DONE</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.stepTime}>
                    {tsValue ? formatDeliveryTimestamp(tsValue) : 'Pending'}
                  </Text>
                </View>

                <Text style={styles.stepDesc}>{stage.description}</Text>

                {stage.code === 'IN_TRANSIT' &&
                  (completed || current) &&
                  (shipment.vehicleDetails || shipment.transporterName) && (
                    <View style={styles.vehicleInlineChip}>
                      <Ionicons name="car-outline" size={13} color="#0E6626" />
                      <Text style={styles.vehicleInlineText}>
                        {[shipment.vehicleDetails, shipment.transporterName, shipment.driverContact]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  )}
              </View>
            </View>
          );
        })}
      </View>

      {/* Supplier Sequential Progression Action */}
      {mode === 'supplier' && (
        <View style={styles.actionFooter}>
          {nextStage ? (
            <Button
              title={
                advancing
                  ? 'Updating status...'
                  : currentDef.nextActionLabel || 'Next Step'
              }
              fullWidth
              disabled={advancing}
              leftIcon={
                <Ionicons
                  name={
                    nextStage === 'DELIVERED'
                      ? 'checkmark-done-circle-outline'
                      : 'arrow-forward-circle-outline'
                  }
                  size={18}
                  color={Burgundy.creamBtnText}
                />
              }
              onPress={() => onAdvancePress?.(nextStage)}
            />
          ) : (
            <View style={styles.completedBanner}>
              <Ionicons name="checkmark-circle" size={20} color="#15803D" />
              <Text style={styles.completedBannerText}>
                Completed — Delivery marked as Delivered on{' '}
                {formatDeliveryTimestamp(shipment.deliveredAt || shipment.updatedAt)}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Manufacturer Read-Only Footer + Material Receiving Shortcut */}
      {mode === 'manufacturer' && (
        <View style={styles.actionFooter}>
          {shipment.currentStatus === 'DELIVERED' && onGoToReceiving ? (
            <Button
              title="Proceed to Material Receiving (Step 2)"
              fullWidth
              leftIcon={
                <Ionicons
                  name="clipboard-outline"
                  size={18}
                  color={Burgundy.creamBtnText}
                />
              }
              onPress={onGoToReceiving}
            />
          ) : (
            <View style={styles.readOnlyBanner}>
              <Ionicons name="radio-outline" size={16} color="#0E6626" />
              <Text style={styles.readOnlyBannerText}>
                Live Sync Active — Supplier updates will appear here automatically.
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export function NewDeliveryAuditHistoryCard({
  history,
}: {
  history: DeliveryStatusHistoryRecord[];
}) {
  return (
    <View style={styles.historyCard}>
      <FrostedBackdrop />
      <View style={styles.historyHeader}>
        <Ionicons name="time-outline" size={16} color={Burgundy.goldLight} />
        <Text style={styles.historyTitle}>Status Update Audit Log</Text>
      </View>

      {history.length === 0 ? (
        <Text style={styles.emptyHistoryText}>
          No status updates logged yet.
        </Text>
      ) : (
        history.map((item, idx) => {
          const newDef = getStageDefinition(item.newStatus);
          const prevDef = item.previousStatus
            ? getStageDefinition(item.previousStatus)
            : null;
          return (
            <View
              key={item.id}
              style={[
                styles.historyRow,
                idx < history.length - 1 && styles.historyRowBorder,
              ]}
            >
              <View style={styles.historyRowTop}>
                <Text style={styles.historyTransition}>
                  {prevDef ? `${prevDef.label} → ${newDef.label}` : newDef.label}
                </Text>
                <Text style={styles.historyTimestamp}>
                  {formatDeliveryTimestamp(item.updatedAt)}
                </Text>
              </View>
              {!!item.updatedByName && (
                <Text style={styles.historyActor}>
                  Updated by: {item.updatedByName}
                </Text>
              )}
              {!!item.vehicleDetails && (
                <Text style={styles.historyMeta}>
                  Vehicle: {item.vehicleDetails}
                </Text>
              )}
              {!!item.notes && (
                <Text style={styles.historyNotes}>{item.notes}</Text>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.992 }] },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shipmentIdText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.goldLight,
    letterSpacing: 0.4,
  },
  counterpartyName: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  productText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: Burgundy.cream,
  },
  qtyChip: {
    backgroundColor: 'rgba(14, 102, 38, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(14, 102, 38, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  qtyChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#0E6626',
  },
  metaGrid: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  metaItem: { flex: 1, gap: 2 },
  metaLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    color: Burgundy.goldLight,
    letterSpacing: 0.5,
  },
  metaValue: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11.5,
    color: Burgundy.cream,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addressText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: Burgundy.creamSoft,
  },
  progressSection: { gap: 5, marginTop: 2 },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressCaption: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11,
    color: Burgundy.creamSoft,
  },
  progressPct: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#0E6626',
  },
  progressTrack: { flexDirection: 'row', gap: 5 },
  progressSegment: { flex: 1, height: 6, borderRadius: 3 },
  progressSegmentDone: { backgroundColor: '#15803D' },
  progressSegmentCurrent: { backgroundColor: '#D4AF37' },
  progressSegmentPending: { backgroundColor: 'rgba(148, 163, 184, 0.32)' },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  updatedFootText: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.creamMuted,
  },
  openCtaRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  openCtaText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.goldLight,
  },
  // Timeline Card
  timelineCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 16,
    ...WebGlassStyle.card(Radii.xl),
  },
  timelineHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 14,
  },
  timelineHeading: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Burgundy.cream,
  },
  timelineSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: Burgundy.creamMuted,
    marginTop: 2,
  },
  pctBadge: {
    backgroundColor: '#0E6626',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#D4AF37',
  },
  pctBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  stepsWrapper: { gap: 2 },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepTrack: { alignItems: 'center', width: 26 },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glassDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleGreen: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  stepCircleCurrent: {
    borderColor: '#D4AF37',
    backgroundColor: '#0E6626',
  },
  currentInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFF8E7',
  },
  stepNumPending: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.creamMuted,
  },
  stepConnector: {
    width: 2,
    flex: 1,
    minHeight: 28,
    backgroundColor: Burgundy.glassBorder,
    marginVertical: 2,
  },
  stepConnectorGreen: { backgroundColor: '#15803D' },
  stepContent: {
    flex: 1,
    paddingBottom: 16,
    paddingHorizontal: 8,
    paddingTop: 2,
    borderRadius: Radii.md,
    gap: 3,
  },
  stepContentHighlighted: {
    backgroundColor: 'rgba(14, 102, 38, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 55, 0.55)',
    paddingVertical: 8,
    marginBottom: 10,
  },
  stepHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  stepTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  stepLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: Burgundy.cream,
  },
  stepLabelCompleted: { color: '#15803D' },
  stepLabelCurrent: { color: '#0E6626' },
  currentPill: {
    backgroundColor: '#D4AF37',
    borderRadius: Radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  currentPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    color: '#1A120B',
  },
  donePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(21, 128, 61, 0.12)',
    borderRadius: Radii.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  donePillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    color: '#15803D',
  },
  stepTime: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: Burgundy.creamMuted,
  },
  stepDesc: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    lineHeight: 17,
  },
  vehicleInlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    backgroundColor: 'rgba(14, 102, 38, 0.10)',
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  vehicleInlineText: {
    flex: 1,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11.5,
    color: '#0E6626',
  },
  actionFooter: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  completedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(21, 128, 61, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(21, 128, 61, 0.35)',
    borderRadius: Radii.lg,
    padding: 12,
  },
  completedBannerText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: '#15803D',
  },
  readOnlyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(14, 102, 38, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(14, 102, 38, 0.25)',
    borderRadius: Radii.lg,
    padding: 10,
  },
  readOnlyBannerText: {
    flex: 1,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11.5,
    color: '#0E6626',
  },
  // Audit History Card
  historyCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    ...WebGlassStyle.card(Radii.xl),
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: Burgundy.cream,
  },
  emptyHistoryText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamMuted,
  },
  historyRow: { paddingBottom: 10, gap: 3 },
  historyRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  historyRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  historyTransition: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: Burgundy.cream,
  },
  historyTimestamp: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: Burgundy.creamMuted,
  },
  historyActor: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11.5,
    color: Burgundy.goldLight,
  },
  historyMeta: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11.5,
    color: '#0E6626',
  },
  historyNotes: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: Burgundy.creamSoft,
  },
});
