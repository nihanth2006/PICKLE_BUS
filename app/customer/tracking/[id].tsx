import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function CustomerOrderTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orders = useAppStore((s) => s.customerOrders);
  const advanceCustomerOrderStep = useAppStore((s) => s.advanceCustomerOrderStep);
  const order = id ? orders.find((o) => o.id === id) : orders[0];

  if (!order) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Track order" showBack />
        <EmptyState
          icon="car-outline"
          title="Tracking unavailable"
          description="No matching order was found for this tracking reference."
          actionLabel="View my orders"
          onAction={() => router.replace('/customer/(tabs)/orders')}
        />
      </BurgundyCanvas>
    );
  }

  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = order.status === 'CANCELLED';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Track order" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <Text style={styles.kicker}>ORDER #{order.id} · DEMO TRACKING</Text>
          <Text style={styles.heroTitle}>
            {isDelivered
              ? `Delivered ${order.expectedDate}`
              : isCancelled
              ? 'Order cancelled'
              : `Arriving ${order.expectedDate}`}
          </Text>
          <StatusBadge
            label={order.status}
            tone={isDelivered ? 'green' : isCancelled ? 'red' : 'blue'}
          />
          <Text style={styles.heroNote}>
            Latest recorded fulfilment update · No live GPS
          </Text>
        </View>

        <View style={styles.timeline}>
          {order.timeline.map((step, idx) => {
            const isLast = idx === order.timeline.length - 1;
            return (
              <View key={`${step.label}-${idx}`} style={styles.stepRow}>
                <View style={styles.railCol}>
                  <View
                    style={[
                      styles.dot,
                      step.completed && styles.dotDone,
                      step.current && styles.dotCurrent,
                    ]}
                  >
                    {step.completed && (
                      <Ionicons name="checkmark" size={11} color={Burgundy.cream} />
                    )}
                  </View>
                  {!isLast && (
                    <View
                      style={[styles.line, step.completed && styles.lineDone]}
                    />
                  )}
                </View>
                <View style={styles.stepCopy}>
                  <Text style={styles.stepLabel}>{step.label}</Text>
                  <Text style={styles.stepTime}>{step.timestamp}</Text>
                  {step.note && (
                    <View style={styles.noteBox}>
                      <Text style={styles.noteText}>{step.note}</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {!isDelivered && !isCancelled && (
          <View style={styles.demoStepWrap}>
            <Button
              title="Simulate next delivery update (demo)"
              variant="secondary"
              fullWidth
              onPress={() => advanceCustomerOrderStep(order.id)}
            />
          </View>
        )}

        <Pressable
          onPress={() => router.push('/customer/support')}
          style={styles.issueBtn}
        >
          <FrostedBackdrop />
          <Ionicons name="warning-outline" size={20} color={Burgundy.goldLight} />
          <View style={styles.issueCopy}>
            <Text style={styles.issueTitle}>Need help with this order?</Text>
            <Text style={styles.issueSub}>
              Return, replacement, complaint or delivery issue
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
        </Pressable>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 32 },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    marginBottom: 20,
    gap: 8,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 27, color: Burgundy.cream },
  heroNote: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, marginTop: 2 },
  timeline: { marginBottom: 18 },
  stepRow: { flexDirection: 'row', gap: 12, minHeight: 62 },
  railCol: { alignItems: 'center', width: 24 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.wineDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.goldLight,
  },
  dotCurrent: {
    borderWidth: 3,
    borderColor: Burgundy.gold,
  },
  line: {
    flex: 1,
    width: 1.5,
    backgroundColor: Burgundy.glassBorder,
    marginVertical: 2,
  },
  lineDone: {
    backgroundColor: Burgundy.chilliRed,
  },
  stepCopy: { flex: 1, paddingBottom: 14, gap: 2 },
  stepLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  stepTime: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  noteBox: {
    marginTop: 6,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 10,
    padding: 9,
    ...WebGlassStyle.card(10),
  },
  noteText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  demoStepWrap: { marginBottom: 14 },
  issueBtn: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 13,
    ...WebGlassStyle.card(Radii.md),
  },
  issueCopy: { flex: 1, gap: 2 },
  issueTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  issueSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
