import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { ManufacturerInventoryLot } from '@/types';
import { supabase } from '@/lib/supabase';
import { formatINR } from '@/utils/format';
import { useAppStore } from '@/store/useAppStore';

type InventorySegment = 'raw' | 'finished' | 'ledger';

interface LedgerRow {
  id: string;
  ingredientName: string;
  transactionType: string;
  quantity: number;
  unit: string;
  referenceId?: string;
  previousBalance: number;
  newBalance: number;
  createdAt: string;
}

interface FinishedLotRow {
  id: string;
  productName: string;
  batchId: string;
  lotCode: string;
  jarSize: string;
  acceptedJars: number;
  reservedJars: number;
  soldJars: number;
  saleableJars: number;
  sellingPrice: number;
  status: string;
  expiryDate: string;
}

export default function ManufacturerInventoryTabScreen() {
  const router = useRouter();
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const [segment, setSegment] = useState<InventorySegment>('raw');
  const [search, setSearch] = useState('');
  const [rawLots, setRawLots] = useState<ManufacturerInventoryLot[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [finishedLots, setFinishedLots] = useState<FinishedLotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAllInventory = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [{ lots, ledger: rawLedger }, finishedData] = await Promise.all([
        newPhase1InventoryService.getManufacturerInventory(),
        (async (): Promise<FinishedLotRow[]> => {
          if (!supabase) return [];
          const { data: userRes } = await supabase.auth.getUser();
          const uid = userRes.user?.id;
          if (!uid) return [];
          const { data } = await supabase
            .from('finished_inventory_lots')
            .select('*')
            .eq('owner_id', uid)
            .order('created_at', { ascending: false });
          return (data ?? []).map((r: any) => {
            const acc = Number(r.accepted_jars ?? 0);
            const res = Number(r.reserved_jars ?? 0);
            const sold = Number(r.sold_jars ?? 0);
            return {
              id: String(r.id),
              productName: String(r.product_name ?? 'Pickle Product'),
              batchId: String(r.batch_id ?? ''),
              lotCode: String(r.lot_code ?? ''),
              jarSize: String(r.jar_size ?? '500 g'),
              acceptedJars: acc,
              reservedJars: res,
              soldJars: sold,
              saleableJars: Math.max(0, acc - res - sold),
              sellingPrice: Number(r.selling_price ?? 350),
              status: String(r.status ?? 'Published'),
              expiryDate: r.expiry_date ? String(r.expiry_date).slice(0, 10) : '',
            };
          });
        })(),
      ]);

      setRawLots(lots);
      setLedger(
        (rawLedger ?? []).map((r: any) => ({
          id: String(r.id),
          ingredientName: String(r.ingredient_name ?? ''),
          transactionType: String(r.transaction_type ?? ''),
          quantity: Number(r.quantity ?? 0),
          unit: String(r.unit ?? 'kg'),
          referenceId: r.reference_id ? String(r.reference_id) : undefined,
          previousBalance: Number(r.previous_balance ?? 0),
          newBalance: Number(r.new_balance ?? 0),
          createdAt: r.created_at
            ? String(r.created_at).replace('T', ' ').slice(0, 16)
            : '',
        }))
      );
      setFinishedLots(finishedData);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAllInventory(false);
    }, [loadAllInventory])
  );

  const q = search.trim().toLowerCase();

  const filteredRaw = useMemo(
    () =>
      !q
        ? rawLots
        : rawLots.filter((l) =>
            [l.materialName, l.supplierName, l.lotId, l.storageLocation]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q)
          ),
    [rawLots, q]
  );

  const filteredFinished = useMemo(
    () =>
      !q
        ? finishedLots
        : finishedLots.filter((l) =>
            [l.productName, l.lotCode, l.batchId, l.status]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q)
          ),
    [finishedLots, q]
  );

  const filteredLedger = useMemo(
    () =>
      !q
        ? ledger
        : ledger.filter((r) =>
            [r.ingredientName, r.transactionType, r.referenceId]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q)
          ),
    [ledger, q]
  );

  const totalRawAvailableKg = rawLots.reduce((s, l) => s + l.availableQty, 0);
  const totalRawReservedKg = rawLots.reduce((s, l) => s + l.reservedQty, 0);
  const totalFinishedJars = finishedLots.reduce((s, l) => s + l.saleableJars, 0);

  const orgTitle = manufacturerProfile?.companyName || 'Sri Lakshmi Foods';
  const avatarInitials =
    orgTitle
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  return (
    <View style={styles.root} testID="manufacturer-inventory-screen">
      <TopBar title="Production Inventory & Ledger" avatarText={avatarInitials} />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadAllInventory(true)}
            tintColor={ManufacturerDesignTokens.forestGreen}
            colors={[ManufacturerDesignTokens.forestGreen]}
          />
        }
      >
        {/* Top Summary KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Raw Available</Text>
            <Text style={styles.kpiVal}>{totalRawAvailableKg.toFixed(1)} kg</Text>
            <Text style={styles.kpiSub}>{rawLots.length} active lots</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Reserved</Text>
            <Text style={styles.kpiVal}>{totalRawReservedKg.toFixed(1)} kg</Text>
            <Text style={styles.kpiSub}>For open batches</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Finished Stock</Text>
            <Text style={styles.kpiVal}>{totalFinishedJars}</Text>
            <Text style={styles.kpiSub}>Saleable jars</Text>
          </View>
        </View>

        {/* Quick Inventory Shortcuts */}
        <View style={styles.quickActionRow}>
          <Pressable
            onPress={() => router.push('/manufacturer/newMaterialReceiving')}
            style={({ pressed }) => [styles.quickBtn, pressed && { opacity: 0.85 }]}
          >
            <Ionicons
              name="checkmark-done-outline"
              size={15}
              color={ManufacturerDesignTokens.deepGreen}
            />
            <Text style={styles.quickBtnText}>Receive Stock</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/manufacturer/newQualityFinishedStock')}
            style={({ pressed }) => [styles.quickBtn, pressed && { opacity: 0.85 }]}
          >
            <Ionicons
              name="shield-checkmark-outline"
              size={15}
              color={ManufacturerDesignTokens.deepGreen}
            />
            <Text style={styles.quickBtnText}>QA Release</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/manufacturer/newOutStockManagement')}
            style={({ pressed }) => [styles.quickBtnDark, pressed && { opacity: 0.9 }]}
          >
            <Ionicons name="swap-horizontal-outline" size={15} color="#FFFFFF" />
            <Text style={styles.quickBtnDarkText}>Out of Stock</Text>
          </Pressable>
        </View>

        {/* Search Input */}
        <View style={styles.searchBox}>
          <Ionicons
            name="search-outline"
            size={17}
            color={ManufacturerDesignTokens.forestGreen}
          />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search raw material, finished pickle, lot ID..."
            placeholderTextColor={ManufacturerDesignTokens.mutedText}
            style={styles.searchInput}
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons
                name="close-circle"
                size={17}
                color={ManufacturerDesignTokens.mutedText}
              />
            </Pressable>
          )}
        </View>

        {/* Segmented Control: Raw Material | Finished Stock | Stock Ledger */}
        <View style={styles.segmentWrap}>
          {(
            [
              { id: 'raw', label: `Raw Stock (${rawLots.length})` },
              { id: 'finished', label: `Finished (${finishedLots.length})` },
              { id: 'ledger', label: `Ledger (${ledger.length})` },
            ] as const
          ).map((tab) => {
            const active = segment === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setSegment(tab.id)}
                testID={`inv-segment-${tab.id}`}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text
                  style={[styles.segmentText, active && styles.segmentTextActive]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={ManufacturerDesignTokens.forestGreen} />
            <Text style={styles.loadingText}>Loading live inventory records...</Text>
          </View>
        ) : segment === 'raw' ? (
          filteredRaw.length === 0 ? (
            <EmptyState
              icon="layers-outline"
              title="No Raw Material Lots Found"
              description="Accept delivered materials in Material Receiving (Step 2) to populate your usable dry store stock."
              actionLabel="Open Material Receiving"
              onAction={() => router.push('/manufacturer/newMaterialReceiving')}
            />
          ) : (
            <View style={styles.list}>
              {filteredRaw.map((lot) => (
                <Pressable
                  key={lot.id}
                  onPress={() => router.push('/manufacturer/newRawMaterialInventory')}
                  style={({ pressed }) => [styles.lotCard, pressed && { opacity: 0.92 }]}
                >
                  <View style={styles.lotHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lotTitle}>{lot.materialName}</Text>
                      <Text style={styles.lotMeta}>
                        {lot.supplierName} · Lot {lot.lotId}
                      </Text>
                    </View>
                    <StatusBadge label={lot.qualityStatus} tone="green" />
                  </View>
                  <Text style={styles.lotLoc}>{lot.storageLocation}</Text>
                  <View style={styles.lotFooter}>
                    <View>
                      <Text style={styles.footLabel}>Available</Text>
                      <Text style={styles.footValGreen}>
                        {lot.availableQty} {lot.unit}
                      </Text>
                    </View>
                    <View>
                      <Text style={styles.footLabel}>Reserved</Text>
                      <Text style={styles.footValGold}>
                        {lot.reservedQty} {lot.unit}
                      </Text>
                    </View>
                    {lot.expiryDate ? (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.footLabel}>Expires</Text>
                        <Text style={styles.footValMuted}>{lot.expiryDate}</Text>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : segment === 'finished' ? (
          filteredFinished.length === 0 ? (
            <EmptyState
              icon="cube-outline"
              title="No Finished Pickle Lots Yet"
              description="Approve matured batches in Quality Check & Finished Stock (Step 7) to release finished pickle inventory."
              actionLabel="Open Quality Check"
              onAction={() => router.push('/manufacturer/newQualityFinishedStock')}
            />
          ) : (
            <View style={styles.list}>
              {filteredFinished.map((lot) => (
                <Pressable
                  key={lot.id}
                  onPress={() => router.push('/manufacturer/newCustomerExploreStock')}
                  style={({ pressed }) => [styles.lotCard, pressed && { opacity: 0.92 }]}
                >
                  <View style={styles.lotHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lotTitle}>{lot.productName}</Text>
                      <Text style={styles.lotMeta}>
                        {lot.lotCode} · Batch {lot.batchId} · {lot.jarSize}
                      </Text>
                    </View>
                    <StatusBadge
                      label={lot.saleableJars > 0 ? 'SALEABLE' : lot.status.toUpperCase()}
                      tone={lot.saleableJars > 0 ? 'green' : 'amber'}
                    />
                  </View>
                  <View style={styles.lotFooter}>
                    <View>
                      <Text style={styles.footLabel}>Saleable Jars</Text>
                      <Text style={styles.footValGreen}>{lot.saleableJars} jars</Text>
                    </View>
                    <View>
                      <Text style={styles.footLabel}>Sold / Reserved</Text>
                      <Text style={styles.footValMuted}>
                        {lot.soldJars} / {lot.reservedJars}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.footLabel}>Price</Text>
                      <Text style={styles.footValGold}>{formatINR(lot.sellingPrice)}</Text>
                    </View>
                  </View>
                </Pressable>
              ))}
            </View>
          )
        ) : filteredLedger.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title="No Ledger Transactions"
            description="Stock inflows, reservations, and production deductions will be recorded here automatically."
          />
        ) : (
          <View style={styles.list}>
            {filteredLedger.map((entry) => (
              <View key={entry.id} style={styles.ledgerCard}>
                <View style={styles.lotHeader}>
                  <Text style={styles.ledgerTitle}>{entry.ingredientName}</Text>
                  <StatusBadge label={entry.transactionType} tone="amber" />
                </View>
                <Text style={styles.ledgerQty}>
                  Qty: {entry.quantity} {entry.unit} · Balance: {entry.previousBalance} →{' '}
                  {entry.newBalance} {entry.unit}
                </Text>
                <Text style={styles.ledgerTime}>
                  {entry.createdAt}
                  {entry.referenceId ? ` · Ref #${entry.referenceId}` : ''}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 118,
    gap: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 16,
    padding: 11,
    gap: 2,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(6, 77, 32, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  kpiLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: ManufacturerDesignTokens.mutedText,
  },
  kpiVal: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: ManufacturerDesignTokens.deepGreen,
  },
  kpiSub: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: ManufacturerDesignTokens.bodyText,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
  },
  quickBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: ManufacturerDesignTokens.deepGreen,
  },
  quickBtnDark: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
  },
  quickBtnDarkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#EFE8D5',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  segmentText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: ManufacturerDesignTokens.deepGreen,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 8,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
  },
  loadingText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: ManufacturerDesignTokens.mutedText,
  },
  list: {
    gap: 10,
  },
  lotCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 14,
    gap: 6,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(6, 77, 32, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  lotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  lotTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: ManufacturerDesignTokens.deepGreen,
  },
  lotMeta: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.mutedText,
    marginTop: 1,
  },
  lotLoc: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.forestGreen,
  },
  lotFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#EFE6CF',
    paddingTop: 8,
    marginTop: 4,
  },
  footLabel: {
    fontFamily: Fonts.sans,
    fontSize: 10,
    color: ManufacturerDesignTokens.mutedText,
  },
  footValGreen: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: ManufacturerDesignTokens.forestGreen,
  },
  footValGold: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#92400E',
  },
  footValMuted: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.bodyText,
  },
  ledgerCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  ledgerTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: ManufacturerDesignTokens.deepGreen,
    flex: 1,
  },
  ledgerQty: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.bodyText,
  },
  ledgerTime: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: ManufacturerDesignTokens.mutedText,
  },
});
