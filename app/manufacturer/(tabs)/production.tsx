import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerProductionScreen() {
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const [tab, setTab] = useState('ACTIVE');

  const counts = useMemo(
    () => ({
      ACTIVE: batches.filter(
        (b) => b.status === 'IN PROGRESS' || b.status === 'QUALITY REVIEW' || b.status === 'AWAITING APPROVAL'
      ).length,
      PLANNED: batches.filter((b) => b.status === 'PLANNED').length,
      COMPLETED: batches.filter((b) => b.status === 'COMPLETED').length,
      BLOCKED: batches.filter((b) => b.status === 'BLOCKED').length,
    }),
    [batches]
  );

  const visible = useMemo(() => {
    if (tab === 'ACTIVE') {
      return batches.filter(
        (b) => b.status === 'IN PROGRESS' || b.status === 'QUALITY REVIEW' || b.status === 'AWAITING APPROVAL'
      );
    }
    return batches.filter((b) => b.status === tab);
  }, [batches, tab]);

  return (
    <View style={styles.root}>
      <TopBar title="Production Batches" avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Batch floor</Text>
            <Text style={styles.sub}>Jeedimetla Plant · Lot traceability enabled</Text>
          </View>
          <Button
            title="Create batch"
            compact
            leftIcon={<Ionicons name="add" size={16} color={Colors.white} />}
            onPress={() => router.push('/manufacturer/create-batch')}
          />
        </View>

        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'ACTIVE', label: 'Active', badge: counts.ACTIVE },
            { key: 'PLANNED', label: 'Planned', badge: counts.PLANNED },
            { key: 'COMPLETED', label: 'Completed', badge: counts.COMPLETED },
            { key: 'BLOCKED', label: 'Blocked', badge: counts.BLOCKED },
          ]}
        />

        {visible.length === 0 ? (
          <EmptyState
            icon="flask-outline"
            title="No batches in this stage"
            description="Create a new production batch or review active batches on the floor."
            actionLabel="Create batch"
            onAction={() => router.push('/manufacturer/create-batch')}
          />
        ) : (
          visible.map((b) => {
            const pct = Math.min(100, Math.round((b.actualKg / Math.max(b.targetKg, 1)) * 100));
            const failedChecks = b.validations.filter((v) => v.status === 'FAIL').length;
            const tone =
              b.status === 'COMPLETED'
                ? 'green'
                : b.status === 'QUALITY REVIEW' || b.status === 'BLOCKED'
                ? 'red'
                : b.status === 'AWAITING APPROVAL'
                ? 'amber'
                : 'blue';

            return (
              <Pressable
                key={b.id}
                onPress={() => router.push(`/manufacturer/batch/${b.id}` as any)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.topRow}>
                  <Text style={styles.batchId}>{b.id}</Text>
                  <StatusBadge label={b.status} tone={tone} />
                </View>

                <Text style={styles.name}>{b.productName}</Text>
                <Text style={styles.meta}>
                  {b.recipeVersion} · {b.operator} · {b.startedAt}
                </Text>

                <View style={styles.progressWrap}>
                  <View style={styles.progressHead}>
                    <Text style={styles.progLbl}>Yield progress</Text>
                    <Text style={styles.progVal}>
                      {b.actualKg} / {b.targetKg} kg ({pct}%)
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${pct}%` }]} />
                  </View>
                </View>

                <View style={styles.footer}>
                  <Text style={styles.lotsText}>{b.lotsUsed.length} raw lots linked</Text>
                  {failedChecks > 0 ? (
                    <Text style={styles.failText}>{failedChecks} tolerance check failed</Text>
                  ) : (
                    <Text style={styles.passText}>Checks documented →</Text>
                  )}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 10,
  },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 2 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 6,
  },
  pressed: { opacity: 0.9 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  name: { fontFamily: Fonts.sansBold, fontSize: 16, color: Colors.ink },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  progressWrap: { marginTop: 6, gap: 4 },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between' },
  progLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  progVal: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.darkGreen },
  track: { height: 7, borderRadius: 4, backgroundColor: Colors.creamDark, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryGreen, borderRadius: 4 },
  footer: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lotsText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.muted },
  failText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.chiliRed },
  passText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
});
