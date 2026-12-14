import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function SupplierDeliveriesScreen() {
  const shipments = useAppStore((s) => s.shipments);
  const advanceShipmentStep = useAppStore((s) => s.advanceShipmentStep);
  const showToast = useAppStore((s) => s.showToast);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [issueDialog, setIssueDialog] = useState(false);

  const active = shipments[selectedIndex] ?? shipments[0];

  return (
    <BurgundyCanvas>
      <TopBar title="Deliveries" avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {!active ? (
          <EmptyState
            icon="car-outline"
            title="No active dispatches"
            description="Dispatched purchase orders will appear here with live route milestones."
          />
        ) : (
          <>
            {shipments.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.switcherRow}>
                {shipments.map((s, idx) => (
                  <Button
                    key={s.id}
                    title={s.id}
                    compact
                    variant={idx === selectedIndex ? 'primary' : 'secondary'}
                    onPress={() => setSelectedIndex(idx)}
                    style={{ marginRight: 8 }}
                  />
                ))}
              </ScrollView>
            )}

            {/* Hero Card */}
            <View style={styles.heroCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.heroTop}>
                <Text style={styles.heroId}>{active.id}</Text>
                <StatusBadge
                  label={active.status}
                  tone={active.status === 'DELIVERED' ? 'green' : 'blue'}
                />
              </View>
              <Text style={styles.heroTitle}>{active.buyerName}</Text>
              <Text style={styles.heroSub}>
                {active.ingredientSummary} · {active.packages} · Order {active.orderId}
              </Text>
              <View style={styles.heroMetaRow}>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>VEHICLE</Text>
                  <Text style={styles.metaVal}>{active.vehicleRef}</Text>
                </View>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>DISPATCHED</Text>
                  <Text style={styles.metaVal}>{active.dispatchedDate}</Text>
                </View>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>EXPECTED</Text>
                  <Text style={styles.metaVal}>{active.expectedDate}</Text>
                </View>
              </View>
            </View>

            {/* Route Card */}
            <View style={styles.routeCard}>
              <FrostedBackdrop />
              <View style={styles.routePoint}>
                <View style={[styles.dot, { backgroundColor: Burgundy.mintText }]} />
                <View style={styles.routeCopy}>
                  <Text style={styles.routeKicker}>ORIGIN</Text>
                  <Text style={styles.routeCity}>{active.origin}</Text>
                </View>
              </View>
              <View style={styles.routeLine} />
              <View style={styles.routePoint}>
                <View style={[styles.dot, { backgroundColor: Burgundy.gold }]} />
                <View style={styles.routeCopy}>
                  <Text style={styles.routeKicker}>DESTINATION</Text>
                  <Text style={styles.routeCity}>{active.destination}</Text>
                </View>
              </View>
            </View>

            {/* 6-Step Timeline */}
            <Text style={styles.sectionTitle}>Shipment timeline</Text>
            <View style={styles.timelineCard}>
              <FrostedBackdrop />
              {active.steps.map((step, idx) => {
                const isLast = idx === active.steps.length - 1;
                return (
                  <View key={step.label} style={styles.stepRow}>
                    <View style={styles.stepTrack}>
                      <View
                        style={[
                          styles.stepCircle,
                          step.completed && styles.stepCircleDone,
                          step.current && styles.stepCircleCurrent,
                        ]}
                      >
                        {step.completed && (
                          <Ionicons name="checkmark" size={12} color={Burgundy.cream} />
                        )}
                      </View>
                      {!isLast && (
                        <View
                          style={[
                            styles.stepConnector,
                            step.completed && styles.stepConnectorDone,
                          ]}
                        />
                      )}
                    </View>
                    <View style={styles.stepContent}>
                      <View style={styles.stepHead}>
                        <Text
                          style={[
                            styles.stepLabel,
                            step.current && { color: Burgundy.goldLight },
                          ]}
                        >
                          {step.label}
                        </Text>
                        <Text style={styles.stepTime}>{step.timestamp}</Text>
                      </View>
                      {step.note && <Text style={styles.stepNote}>{step.note}</Text>}
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.actions}>
              {active.status !== 'DELIVERED' && (
                <Button
                  title="Confirm delivery receipt"
                  fullWidth
                  leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={Burgundy.creamBtnText} />}
                  onPress={() => advanceShipmentStep(active.id)}
                />
              )}
              <Button
                title="Report transit delay / issue"
                variant="secondary"
                fullWidth
                onPress={() => setIssueDialog(true)}
              />
            </View>
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={issueDialog}
        title="Report transit delay"
        message={`Notify ${active?.buyerName ?? 'buyer'} and PicklePro logistics log about a delay on ${active?.id ?? ''}?`}
        confirmLabel="Log notice"
        onConfirm={() => {
          setIssueDialog(false);
          showToast('Transit delay notice shared with buyer');
        }}
        onCancel={() => setIssueDialog(false)}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 116,
  },
  switcherRow: { marginTop: 12, marginBottom: 4 },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 6,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  heroMetaRow: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  heroMeta: { flex: 1, gap: 2 },
  metaLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.goldLight },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  routeCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 12,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    ...WebGlassStyle.card(Radii.lg),
  },
  routePoint: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  routeCopy: { flex: 1 },
  routeKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted },
  routeCity: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  routeLine: {
    width: 2,
    height: 18,
    backgroundColor: Burgundy.glassBorderStrong,
    marginLeft: 4,
    marginVertical: 3,
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: Burgundy.cream,
    marginTop: 18,
    marginBottom: 10,
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(184, 138, 86, 0.28)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    overflow: 'hidden',
  },
  timelineCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 16,
    ...WebGlassStyle.card(Radii.lg),
  },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepTrack: { alignItems: 'center', width: 22 },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glassDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleDone: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  stepCircleCurrent: { borderColor: Burgundy.gold, backgroundColor: Burgundy.chilliRed },
  stepConnector: { width: 2, flex: 1, minHeight: 24, backgroundColor: Burgundy.glassBorder, marginVertical: 2 },
  stepConnectorDone: { backgroundColor: Burgundy.gold },
  stepContent: { flex: 1, paddingBottom: 16, gap: 3 },
  stepHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  stepLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  stepTime: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  stepNote: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 8,
    borderRadius: Radii.sm,
    marginTop: 4,
  },
  actions: { gap: 10, marginTop: 16 },
});
