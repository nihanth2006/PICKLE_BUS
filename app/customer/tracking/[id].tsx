import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
      <View style={styles.root}>
        <TopBar title="Track order" showBack />
        <EmptyState
          icon="car-outline"
          title="Tracking unavailable"
          description="No matching order was found for this tracking reference."
          actionLabel="View my orders"
          onAction={() => router.replace('/customer/(tabs)/orders')}
        />
      </View>
    );
  }

  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = order.status === 'CANCELLED';

  return (
    <View style={styles.root}>
      <TopBar title="Track order" showBack />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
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
                      <Ionicons name="checkmark" size={11} color={Colors.white} />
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
          <Ionicons name="warning-outline" size={20} color={Colors.turmericText} />
          <View style={styles.issueCopy}>
            <Text style={styles.issueTitle}>Need help with this order?</Text>
            <Text style={styles.issueSub}>
              Return, replacement, complaint or delivery issue
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={Colors.turmericText} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 32 },
  heroCard: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    marginBottom: 20,
    gap: 8,
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Colors.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 27, color: Colors.white },
  heroNote: { fontFamily: Fonts.sans, fontSize: 11, color: '#CBD5CE', marginTop: 2 },
  timeline: { marginBottom: 18 },
  stepRow: { flexDirection: 'row', gap: 12, minHeight: 62 },
  railCol: { alignItems: 'center', width: 24 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#D7D9D4',
    backgroundColor: Colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: Colors.primaryGreen,
    borderColor: Colors.primaryGreen,
  },
  dotCurrent: {
    borderWidth: 3,
    borderColor: Colors.paleGreen,
  },
  line: {
    flex: 1,
    width: 1.5,
    backgroundColor: Colors.line,
    marginVertical: 2,
  },
  lineDone: {
    backgroundColor: Colors.primaryGreen,
  },
  stepCopy: { flex: 1, paddingBottom: 14, gap: 2 },
  stepLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  stepTime: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  noteBox: {
    marginTop: 6,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: 9,
    padding: 9,
  },
  noteText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  demoStepWrap: { marginBottom: 14 },
  issueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.turmericSoft,
    borderRadius: Radii.md,
    padding: 13,
  },
  issueCopy: { flex: 1, gap: 2 },
  issueTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.turmericText },
  issueSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.turmericText },
});
