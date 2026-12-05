import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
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
    <View style={styles.root}>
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
            leftIcon={<Ionicons name="add" size={16} color={Colors.white} />}
            onPress={() => router.push('/supplier/add-ingredient')}
          />
        </View>

        <View style={styles.statsBar}>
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
            <Text style={[styles.statVal, lowCount > 0 && { color: Colors.chiliRed }]}>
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
                      <Ionicons name="swap-vertical-outline" size={14} color={Colors.primaryGreen} />
                      <Text style={styles.actionText}>Update stock</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(`/supplier/edit-ingredient/${item.id}` as any)}
                      style={styles.actionBtn}
                    >
                      <Ionicons name="create-outline" size={14} color={Colors.primaryGreen} />
                      <Text style={styles.actionText}>Edit listing</Text>
                    </Pressable>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 30 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 12,
  },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, marginTop: 2 },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    paddingVertical: 12,
    marginBottom: 4,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  statVal: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.darkGreen },
  statLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted },
  statDivider: { width: 1, backgroundColor: Colors.line },
  list: { gap: 12, marginTop: 10 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 12,
  },
  pressed: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', gap: 12 },
  thumb: { width: 62, height: 62, borderRadius: Radii.md, backgroundColor: Colors.creamDark },
  cardInfo: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink, flex: 1 },
  grade: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.primaryGreen },
  lot: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.md,
    padding: 10,
  },
  metric: { flex: 1, gap: 2 },
  metricLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted, letterSpacing: 0.5 },
  metricVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  cardActions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    backgroundColor: Colors.paleGreen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
});
