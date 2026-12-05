import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierIngredientDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);
  const item = ingredients.find((i) => i.id === id);

  if (!item) {
    return (
      <View style={styles.root}>
        <TopBar title="Ingredient Details" showBack avatarText="GS" />
        <EmptyState
          icon="cube-outline"
          title="Lot not found"
          description="This ingredient listing may have been removed."
          actionLabel="Back to inventory"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const tone =
    item.status === 'Available' ? 'green' : item.status === 'Low stock' ? 'amber' : 'red';

  return (
    <View style={styles.root}>
      <TopBar title="Ingredient & Lot" showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroWrap}>
          <Image source={{ uri: item.image }} style={styles.heroImg} contentFit="cover" />
          <View style={styles.badgePos}>
            <StatusBadge label={item.status} tone={tone} />
          </View>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.category}>{item.category.toUpperCase()}</Text>
          <Text style={styles.title}>{item.name}</Text>
          <Text style={styles.grade}>{item.grade}</Text>
        </View>

        <View style={styles.metricsCard}>
          <View style={styles.metricCol}>
            <Text style={styles.metricLbl}>AVAILABLE</Text>
            <Text style={styles.metricVal}>{formatWeight(item.availableKg, item.unit)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metricCol}>
            <Text style={styles.metricLbl}>RESERVED</Text>
            <Text style={styles.metricVal}>{formatWeight(item.reservedKg, item.unit)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.metricCol}>
            <Text style={styles.metricLbl}>RATE</Text>
            <Text style={styles.metricVal}>{formatINR(item.pricePerKg)}/{item.unit}</Text>
          </View>
        </View>

        <View style={styles.specCard}>
          <Text style={styles.cardHeading}>Lot & trade specifications</Text>
          {[
            ['Lot ID', item.lotId],
            ['Origin', item.origin],
            ['Minimum order', formatWeight(item.minOrderKg, item.unit)],
            ['Dispatch lead time', item.leadTime],
            ['Offer valid until', item.validUntil],
            ['Last updated', item.lastUpdated],
          ].map(([k, v], idx, arr) => (
            <View
              key={k}
              style={[styles.specRow, idx === arr.length - 1 && styles.specRowLast]}
            >
              <Text style={styles.specKey}>{k}</Text>
              <Text style={styles.specVal}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={styles.specCard}>
          <Text style={styles.cardHeading}>Grading & harvest notes</Text>
          <Text style={styles.desc}>{item.description}</Text>
        </View>

        <View style={styles.actions}>
          <Button
            title="Update stock level"
            fullWidth
            leftIcon={<Ionicons name="swap-vertical-outline" size={17} color={Colors.white} />}
            onPress={() => router.push(`/supplier/stock-update/${item.id}` as any)}
          />
          <Button
            title="Edit listing details"
            variant="secondary"
            fullWidth
            leftIcon={<Ionicons name="create-outline" size={17} color={Colors.primaryGreen} />}
            onPress={() => router.push(`/supplier/edit-ingredient/${item.id}` as any)}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  heroWrap: {
    marginTop: 14,
    height: 190,
    borderRadius: Radii.xl,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: Colors.creamDark,
  },
  heroImg: { width: '100%', height: '100%' },
  badgePos: { position: 'absolute', top: 12, right: 12 },
  titleBlock: { marginTop: 14, gap: 3 },
  category: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Colors.primaryGreen },
  title: { fontFamily: Fonts.serif, fontSize: 26, color: Colors.ink },
  grade: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Colors.muted },
  metricsCard: {
    marginTop: 14,
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    paddingVertical: 14,
  },
  metricCol: { flex: 1, alignItems: 'center', gap: 3 },
  metricLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted, letterSpacing: 0.6 },
  metricVal: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.darkGreen },
  divider: { width: 1, backgroundColor: Colors.line },
  specCard: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
  },
  cardHeading: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink, marginBottom: 2 },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.line,
  },
  specRowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  specKey: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  specVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.ink },
  desc: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20, color: Colors.ink },
  actions: { gap: 10, marginTop: 18 },
});
