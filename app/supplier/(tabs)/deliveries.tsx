import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <View style={styles.root}>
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
              <View style={styles.routePoint}>
                <View style={[styles.dot, { backgroundColor: Colors.primaryGreen }]} />
                <View style={styles.routeCopy}>
                  <Text style={styles.routeKicker}>ORIGIN</Text>
                  <Text style={styles.routeCity}>{active.origin}</Text>
                </View>
              </View>
              <View style={styles.routeLine} />
              <View style={styles.routePoint}>
                <View style={[styles.dot, { backgroundColor: Colors.turmericYellow }]} />
                <View style={styles.routeCopy}>
                  <Text style={styles.routeKicker}>DESTINATION</Text>
                  <Text style={styles.routeCity}>{active.destination}</Text>
                </View>
              </View>
            </View>

            {/* 6-Step Timeline */}
            <Text style={styles.sectionTitle}>Shipment timeline</Text>
            <View style={styles.timelineCard}>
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
                          <Ionicons name="checkmark" size={12} color={Colors.white} />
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
                            step.current && { color: Colors.primaryGreen },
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
                  leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={Colors.white} />}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  switcherRow: { marginTop: 12, marginBottom: 4 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 6,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.white },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText },
  heroMetaRow: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  heroMeta: { flex: 1, gap: 2 },
  metaLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.goldLight },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.white },
  routeCard: {
    marginTop: 12,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
  },
  routePoint: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  routeCopy: { flex: 1 },
  routeKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted },
  routeCity: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  routeLine: {
    width: 2,
    height: 18,
    backgroundColor: Colors.line,
    marginLeft: 4,
    marginVertical: 3,
  },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink, marginTop: 18, marginBottom: 10 },
  timelineCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 16,
  },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepTrack: { alignItems: 'center', width: 22 },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleDone: { backgroundColor: Colors.primaryGreen, borderColor: Colors.primaryGreen },
  stepCircleCurrent: { borderColor: Colors.turmericYellow, backgroundColor: Colors.primaryGreen },
  stepConnector: { width: 2, flex: 1, minHeight: 24, backgroundColor: Colors.line, marginVertical: 2 },
  stepConnectorDone: { backgroundColor: Colors.primaryGreen },
  stepContent: { flex: 1, paddingBottom: 16, gap: 3 },
  stepHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  stepLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  stepTime: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  stepNote: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.muted,
    backgroundColor: Colors.creamWarm,
    padding: 8,
    borderRadius: Radii.sm,
    marginTop: 4,
  },
  actions: { gap: 10, marginTop: 16 },
});
