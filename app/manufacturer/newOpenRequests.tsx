import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newOpenRequestService, OpenRequestRecord } from '@/services/newOpenRequestService';
import { useAppStore } from '@/store/useAppStore';

export default function NewOpenRequestsScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const [requests, setRequests] = useState<OpenRequestRecord[]>([]);
  const [filter, setFilter] = useState<string>('All');
  const [loading, setLoading] = useState(true);

  const userId = customerUser?.id || 'mfg-demo-user';

  useEffect(() => {
    newOpenRequestService.getMyRequests(userId).then((data) => {
      setRequests(data);
      setLoading(false);
    });
  }, [userId]);

  const total = requests.length;
  const active = requests.filter((r) => r.status === 'open' || r.status === 'in_discussion').length;
  const responsesReceived = requests.filter((r) => r.status === 'responses_received').length;
  const fulfilled = requests.filter((r) => r.status === 'fulfilled').length;
  const expired = requests.filter((r) => r.status === 'expired').length;

  const filtered = requests.filter((r) => {
    if (filter === 'Active') return r.status === 'open' || r.status === 'in_discussion';
    if (filter === 'Responses') return r.status === 'responses_received';
    if (filter === 'Fulfilled') return r.status === 'fulfilled';
    if (filter === 'Expired') return r.status === 'expired';
    return true;
  });

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Manufacturer Open Requests" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.metricsGrid}>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>TOTAL</Text>
            <Text style={[styles.metricVal, { color: BrandPalette.blue }]}>{total}</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>ACTIVE</Text>
            <Text style={[styles.metricVal, { color: '#D97706' }]}>{active}</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>RESPONSES</Text>
            <Text style={[styles.metricVal, { color: BrandPalette.emeraldDark }]}>{responsesReceived}</Text>
          </View>
          <View style={[styles.metricCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.metricLabel}>FULFILLED</Text>
            <Text style={[styles.metricVal, { color: BrandPalette.purple }]}>{fulfilled}</Text>
          </View>
        </View>

        <View style={styles.createBox}>
          <Button
            title="Create New Open Request"
            onPress={() => router.push('/manufacturer/newCreateOpenRequest')}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {['All', 'Active', 'Responses', 'Fulfilled', 'Expired'].map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.filterChip, filter === f && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>{f}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <SectionTitle title={`Published Requirements (${filtered.length})`} />

        {loading ? (
          <Text style={styles.loadingText}>Loading open requests...</Text>
        ) : filtered.length === 0 ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="cart-outline" size={32} color={BrandPalette.blue} />
            <Text style={styles.emptyTitle}>No open requests found</Text>
            <Text style={styles.emptySub}>Publish a raw material requirement to notify eligible suppliers.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {filtered.map((r) => {
              const tone = r.status === 'fulfilled' ? 'green' : r.status === 'open' ? 'amber' : 'grey';
              return (
                <Pressable
                  key={r.id}
                  onPress={() => router.push(`/manufacturer/newOpenRequestDetails?id=${r.id}` as any)}
                  style={({ pressed }) => [styles.reqCard, WebGlassStyle.card(20), pressed && styles.pressed]}
                >
                  <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                  <View style={styles.rowBetween}>
                    <Text style={styles.catText}>{r.ingredientCategory}</Text>
                    <StatusBadge label={r.status.toUpperCase()} tone={tone} />
                  </View>
                  <Text style={styles.ingName}>{r.ingredientName}</Text>
                  <Text style={styles.qtyText}>
                    Required: {r.requiredQuantity} {r.unit}
                  </Text>
                  <Text style={styles.metaText}>Delivery: {r.deliveryLocation} · By {r.requiredDeliveryDate}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: {
    width: '48.4%',
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  metricLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: BrandPalette.textMuted, letterSpacing: 0.6 },
  metricVal: { fontFamily: Fonts.serif, fontSize: 24, color: BrandPalette.textDark },
  createBox: { marginTop: 4 },
  filterRow: { gap: 8, marginVertical: 4 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  filterChipActive: { backgroundColor: BrandPalette.blue, borderColor: BrandPalette.blue },
  filterChipText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: BrandPalette.textDark },
  filterChipTextActive: { fontFamily: Fonts.sansBold, color: BrandPalette.white },
  loadingText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, textAlign: 'center', padding: 20 },
  emptyCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, textAlign: 'center' },
  list: { gap: 12 },
  reqCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pressed: { opacity: 0.9 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catText: { fontFamily: Fonts.sansBold, fontSize: 10, color: BrandPalette.blue, letterSpacing: 0.8 },
  ingName: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  qtyText: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.emeraldDark },
  metaText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
});
