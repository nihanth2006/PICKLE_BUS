import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { getRemainingJarsInLot } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function ManufacturerInventoryScreen() {
  const router = useRouter();
  const rawMaterials = useAppStore((s) => s.supplierIngredients);
  const finishedGoods = useAppStore((s) => s.finishedGoods);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);

  const [mode, setMode] = useState<'raw' | 'finished'>('raw');
  const [query, setQuery] = useState('');

  const filteredRaw = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rawMaterials;
    return rawMaterials.filter(
      (i) => i.name.toLowerCase().includes(q) || i.lotId.toLowerCase().includes(q)
    );
  }, [rawMaterials, query]);

  const filteredLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return finishedInventoryLots;
    return finishedInventoryLots.filter(
      (l) =>
        l.productName.toLowerCase().includes(q) ||
        l.batchId.toLowerCase().includes(q) ||
        l.batchCode.toLowerCase().includes(q)
    );
  }, [finishedInventoryLots, query]);

  const filteredFinished = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return finishedGoods;
    return finishedGoods.filter(
      (f) => f.name.toLowerCase().includes(q) || f.sku.toLowerCase().includes(q)
    );
  }, [finishedGoods, query]);

  const totalFinishedCount = finishedInventoryLots.length + finishedGoods.length;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Plant Inventory" avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.segmentWrap}>
          <FrostedBackdrop variant="capsule" intensity={24} />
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
              Finished Jars ({totalFinishedCount})
            </Text>
          </Pressable>
        </View>

        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder={
            mode === 'raw' ? 'Search raw lots or ingredients...' : 'Search pickle SKUs or batch ID...'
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
                  <FrostedBackdrop />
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
            {filteredLots.length > 0 && (
              <>
                <Text style={styles.groupHeading}>Released Batch Lots (FEFO Traceable)</Text>
                {filteredLots.map((lot) => {
                  const remaining = getRemainingJarsInLot(lot);
                  const lotTone =
                    lot.status === 'Published'
                      ? 'green'
                      : lot.status === 'Released'
                      ? 'blue'
                      : lot.status === 'Recalled' || lot.status === 'Blocked' || lot.status === 'Expired'
                      ? 'red'
                      : 'amber';
                  return (
                    <Pressable
                      key={lot.id}
                      onPress={() =>
                        router.push(`/manufacturer/production/batches/${lot.batchId}/release` as any)
                      }
                      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                    >
                      <FrostedBackdrop />
                      <View style={styles.topRow}>
                        <Text style={styles.title}>{lot.productName}</Text>
                        <StatusBadge label={lot.status.toUpperCase()} tone={lotTone} />
                      </View>
                      <Text style={styles.sub}>
                        {lot.jarSize} · Batch {lot.batchId} · Code {lot.batchCode}
                      </Text>
                      <Text style={styles.sub}>
                        Mfg {lot.manufacturingDate} · Exp {lot.expiryDate} ({lot.shelfLifeLabel})
                      </Text>
                      <View style={styles.metaRow}>
                        <Text style={styles.stockVal}>
                          {remaining} / {lot.acceptedJars} jars available ({lot.soldJars} sold)
                        </Text>
                        <Text style={styles.rateVal}>{formatINR(lot.sellingPrice)}/jar</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </>
            )}

            {filteredFinished.length > 0 && (
              <>
                <Text style={styles.groupHeading}>Catalog Finished SKUs</Text>
                {filteredFinished.map((sku) => (
                  <Pressable
                    key={sku.id}
                    onPress={() => router.push(`/manufacturer/batch/${sku.batchRef}` as any)}
                    style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                  >
                    <FrostedBackdrop />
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
              </>
            )}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 116 },
  segmentWrap: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 4,
    marginTop: 14,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    ...WebGlassStyle.capsule(Radii.md),
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  segmentText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamMuted },
  segmentTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
  groupHeading: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: Burgundy.goldLight,
    marginTop: 10,
  },
  list: { gap: 12, marginTop: 4 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 18,
    padding: 15,
    gap: 5,
    ...Shadows.card,
    ...WebGlassStyle.card(18),
  },
  pressed: { opacity: 0.9 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream, flex: 1 },
  sub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  stockVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamSoft },
  rateVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
});
