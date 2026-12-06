import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function ManufacturerInventoryScreen() {
  const router = useRouter();
  const rawMaterials = useAppStore((s) => s.supplierIngredients);
  const finishedGoods = useAppStore((s) => s.finishedGoods);

  const [mode, setMode] = useState<'raw' | 'finished'>('raw');
  const [query, setQuery] = useState('');

  const filteredRaw = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rawMaterials;
    return rawMaterials.filter(
      (i) => i.name.toLowerCase().includes(q) || i.lotId.toLowerCase().includes(q)
    );
  }, [rawMaterials, query]);

  const filteredFinished = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return finishedGoods;
    return finishedGoods.filter(
      (f) => f.name.toLowerCase().includes(q) || f.sku.toLowerCase().includes(q)
    );
  }, [finishedGoods, query]);

  return (
    <View style={styles.root}>
      <TopBar title="Plant Inventory" avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.segmentWrap}>
          <Pressable
            onPress={() => setMode('raw')}
            style={[styles.segmentBtn, mode === 'raw' && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, mode === 'raw' && styles.segmentTextActive]}>
              Raw Materials ({rawMaterials.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('finished')}
            style={[styles.segmentBtn, mode === 'finished' && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, mode === 'finished' && styles.segmentTextActive]}>
              Finished Jars ({finishedGoods.length})
            </Text>
          </Pressable>
        </View>

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder={
            mode === 'raw' ? 'Search raw lots or ingredients...' : 'Search pickle SKUs or batch ref...'
          }
        />

        {mode === 'raw' ? (
          <View style={styles.list}>
            {filteredRaw.map((item) => {
              const tone =
                item.status === 'Available'
                  ? 'green'
                  : item.status === 'Low stock'
                  ? 'amber'
                  : 'red';
              return (
                <View key={item.id} style={styles.card}>
                  <View style={styles.topRow}>
                    <Text style={styles.title}>{item.name}</Text>
                    <StatusBadge label={item.status} tone={tone} />
                  </View>
                  <Text style={styles.sub}>
                    {item.grade} · Lot {item.lotId}
                  </Text>
                  <View style={styles.metaRow}>
                    <Text style={styles.stockVal}>
                      In store: {formatWeight(item.availableKg, item.unit)}
                    </Text>
                    <Text style={styles.rateVal}>{formatINR(item.pricePerKg)}/{item.unit}</Text>
                  </View>
                  {item.status !== 'Available' && (
                    <Button
                      title="Reorder from FPO suppliers"
                      variant="secondary"
                      compact
                      onPress={() =>
                        router.push(
                          `/manufacturer/quotation-comparison?material=${encodeURIComponent(item.name)}` as any
                        )
                      }
                      style={{ marginTop: 8 }}
                    />
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.list}>
            {filteredFinished.map((sku) => (
              <Pressable
                key={sku.id}
                onPress={() => router.push(`/manufacturer/batch/${sku.batchRef}` as any)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.topRow}>
                  <Text style={styles.title}>{sku.name}</Text>
                  <StatusBadge
                    label={sku.status}
                    tone={sku.status === 'Available' ? 'green' : 'amber'}
                  />
                </View>
                <Text style={styles.sub}>
                  {sku.sku} · {sku.jarSize} · Batch {sku.batchRef}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={styles.stockVal}>
                    {sku.inStockJars} jars on hand ({sku.reservedJars} reserved)
                  </Text>
                  <Text style={styles.rateVal}>{formatINR(sku.sellingPrice)}/jar</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: Colors.creamDark,
    borderRadius: Radii.md,
    padding: 4,
    marginTop: 14,
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: { backgroundColor: Colors.white },
  segmentText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.muted },
  segmentTextActive: { fontFamily: Fonts.sansBold, color: Colors.darkGreen },
  list: { gap: 12, marginTop: 4 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 4,
  },
  pressed: { opacity: 0.9 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink, flex: 1 },
  sub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  stockVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.darkGreen },
  rateVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
});
