import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { FilterChips } from '@/components/common/FilterChips';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

const FILTERS = ['All', 'Available', 'Low stock', 'Unavailable'];

export default function SupplierInventoryScreen() {
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');

  const totalAvail = ingredients.reduce((s, i) => s + i.availableKg, 0);
  const totalReserved = ingredients.reduce((s, i) => s + i.reservedKg, 0);
  const lowCount = ingredients.filter((i) => i.status !== 'Available').length;

  const filtered = useMemo(() => {
    return ingredients.filter((item) => {
      const matchesFilter = filter === 'All' || item.status === filter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.lotId.toLowerCase().includes(q) ||
        item.grade.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [ingredients, filter, query]);

  return (
    <BurgundyCanvas>
      <TopBar title="Raw Inventory" avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Ingredient lots</Text>
            <Text style={styles.sub}>Chittoor grading yard · Live lot ledger</Text>
          </View>
          <Button
            title="Add lot"
            compact
            leftIcon={<Ionicons name="add" size={16} color={Burgundy.creamBtnText} />}
            onPress={() => router.push('/supplier/add-ingredient')}
          />
        </View>

        <View style={styles.statsBar}>
          <FrostedBackdrop />
          <View style={styles.statCell}>
            <Text style={styles.statVal}>{formatWeight(totalAvail)}</Text>
            <Text style={styles.statLbl}>Available</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={styles.statVal}>{formatWeight(totalReserved)}</Text>
            <Text style={styles.statLbl}>Reserved</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={[styles.statVal, lowCount > 0 && { color: Burgundy.redText }]}>
              {lowCount}
            </Text>
            <Text style={styles.statLbl}>Low / Out</Text>
          </View>
        </View>

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search mango, chilli, lot ID..."
        />
        <FilterChips options={FILTERS} selected={filter} onSelect={setFilter} />

        <View style={styles.list}>
          {filtered.length === 0 ? (
            <EmptyState
              icon="cube-outline"
              title="No matching lots"
              description="Try another filter or add a new raw ingredient lot."
              actionLabel="Add ingredient"
              onAction={() => router.push('/supplier/add-ingredient')}
            />
          ) : (
            filtered.map((item) => {
              const tone =
                item.status === 'Available'
                  ? 'green'
                  : item.status === 'Low stock'
                  ? 'amber'
                  : 'red';
              return (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/supplier/ingredient/${item.id}` as any)}
                  style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                >
                  <FrostedBackdrop />
                  <View style={styles.cardTop}>
                    <Image source={{ uri: item.image }} style={styles.thumb} contentFit="cover" />
                    <View style={styles.cardInfo}>
                      <View style={styles.titleRow}>
                        <Text style={styles.cardTitle}>{item.name}</Text>
                        <StatusBadge label={item.status} tone={tone} />
                      </View>
                      <Text style={styles.grade}>{item.grade}</Text>
                      <Text style={styles.lot}>Lot: {item.lotId} · {item.origin}</Text>
                    </View>
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metric}>
                      <Text style={styles.metricLbl}>AVAILABLE</Text>
                      <Text style={styles.metricVal}>{formatWeight(item.availableKg, item.unit)}</Text>
                    </View>
                    <View style={styles.metric}>
                      <Text style={styles.metricLbl}>RESERVED</Text>
                      <Text style={styles.metricVal}>{formatWeight(item.reservedKg, item.unit)}</Text>
                    </View>
                    <View style={styles.metric}>
                      <Text style={styles.metricLbl}>RATE</Text>
                      <Text style={styles.metricVal}>{formatINR(item.pricePerKg)}/{item.unit}</Text>
                    </View>
                  </View>

                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => router.push(`/supplier/stock-update/${item.id}` as any)}
                      style={styles.actionBtn}
                    >
                      <Ionicons name="swap-vertical-outline" size={14} color={Burgundy.goldLight} />
                      <Text style={styles.actionText}>Update stock</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(`/supplier/edit-ingredient/${item.id}` as any)}
                      style={styles.actionBtn}
                    >
                      <Ionicons name="create-outline" size={14} color={Burgundy.goldLight} />
                      <Text style={styles.actionText}>Edit listing</Text>
                    </Pressable>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 12,
  },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, marginTop: 2 },
  statsBar: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    marginBottom: 4,
    ...WebGlassStyle.card(Radii.lg),
  },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statVal: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  statLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  statDivider: { width: 1, backgroundColor: Burgundy.glassBorder },
  list: { gap: 12, marginTop: 10 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 12,
    ...WebGlassStyle.card(Radii.lg),
  },
  pressed: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', gap: 12 },
  thumb: { width: 62, height: 62, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  cardInfo: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream, flex: 1 },
  grade: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.goldLight },
  lot: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    ...WebGlassStyle.input(Radii.md),
  },
  metric: { flex: 1, gap: 2 },
  metricLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.5 },
  metricVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  cardActions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glassDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...WebGlassStyle.input(10),
  },
  actionText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
});
