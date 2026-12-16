import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { EmptyState } from '@/components/common/EmptyState';
import { NewDeliverySummaryCard } from '@/components/common/newDeliveryTrackingCards';
import { useAppStore } from '@/store/useAppStore';
import {
  DELIVERY_STAGES,
  DeliveryShipmentRecord,
  DeliveryStage,
} from '@/services/newDeliveryTrackingRules';
import {
  getAuthenticatedUserId,
  newDeliveryTrackingService,
} from '@/services/newDeliveryTrackingService';

type FilterTab = 'ALL' | DeliveryStage;

export default function SupplierDeliveriesScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  const [shipments, setShipments] = useState<DeliveryShipmentRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [userId, setUserId] = useState<string | null>(null);

  const loadDeliveries = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setErrorMsg(null);
    const res = await newDeliveryTrackingService.listDeliveries('supplier');
    if (res.ok) {
      setShipments(res.shipments);
    } else {
      setErrorMsg(res.error || 'Unable to load deliveries.');
    }
    if (!opts?.silent) setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    getAuthenticatedUserId().then((uid) => {
      if (active) setUserId(uid);
    });
    loadDeliveries();
    return () => {
      active = false;
    };
  }, [loadDeliveries]);

  useFocusEffect(
    useCallback(() => {
      loadDeliveries({ silent: shipments.length > 0 });
    }, [loadDeliveries, shipments.length])
  );

  // Real-time synchronization scoped strictly to this Supplier's deliveries
  useEffect(() => {
    if (!userId) return;
    const unsubscribe = newDeliveryTrackingService.subscribeToRoleDeliveries(
      'supplier',
      userId,
      () => {
        loadDeliveries({ silent: true });
      }
    );
    return unsubscribe;
  }, [userId, loadDeliveries]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDeliveries({ silent: true });
    setRefreshing(false);
    showToast('Deliveries synced.');
  }, [loadDeliveries, showToast]);

  const counts = useMemo(() => {
    const activeCount = shipments.filter((s) => s.currentStatus !== 'DELIVERED').length;
    const transitCount = shipments.filter((s) => s.currentStatus === 'IN_TRANSIT').length;
    const deliveredCount = shipments.filter((s) => s.currentStatus === 'DELIVERED').length;
    return {
      total: shipments.length,
      active: activeCount,
      inTransit: transitCount,
      delivered: deliveredCount,
    };
  }, [shipments]);

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shipments.filter((s) => {
      if (filterTab !== 'ALL' && s.currentStatus !== filterTab) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        s.purchaseOrderId.toLowerCase().includes(q) ||
        s.manufacturerBusinessName.toLowerCase().includes(q) ||
        s.productName.toLowerCase().includes(q) ||
        String(s.vehicleDetails ?? '').toLowerCase().includes(q)
      );
    });
  }, [shipments, filterTab, searchQuery]);

  return (
    <BurgundyCanvas>
      <TopBar title="Deliveries" avatarText="SL" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#0E6626" />
        }
      >
        {/* Summary KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <FrostedBackdrop />
            <Text style={styles.kpiValue}>{counts.total}</Text>
            <Text style={styles.kpiLabel}>TOTAL</Text>
          </View>
          <View style={styles.kpiCard}>
            <FrostedBackdrop />
            <Text style={[styles.kpiValue, { color: '#B45309' }]}>{counts.active}</Text>
            <Text style={styles.kpiLabel}>ACTIVE</Text>
          </View>
          <View style={styles.kpiCard}>
            <FrostedBackdrop />
            <Text style={[styles.kpiValue, { color: '#1D4ED8' }]}>{counts.inTransit}</Text>
            <Text style={styles.kpiLabel}>IN TRANSIT</Text>
          </View>
          <View style={styles.kpiCard}>
            <FrostedBackdrop />
            <Text style={[styles.kpiValue, { color: '#15803D' }]}>{counts.delivered}</Text>
            <Text style={styles.kpiLabel}>DELIVERED</Text>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={Burgundy.creamMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search shipment ID, PO, manufacturer, or material..."
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.searchInput}
          />
          {!!searchQuery && (
            <Pressable onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color={Burgundy.creamMuted} />
            </Pressable>
          )}
        </View>

        {/* Stage Filter Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => setFilterTab('ALL')}
            style={[styles.filterTab, filterTab === 'ALL' && styles.filterTabActive]}
          >
            <Text style={[styles.filterTabText, filterTab === 'ALL' && styles.filterTabTextActive]}>
              All ({shipments.length})
            </Text>
          </Pressable>
          {DELIVERY_STAGES.map((stage) => {
            const c = shipments.filter((s) => s.currentStatus === stage.code).length;
            const active = filterTab === stage.code;
            return (
              <Pressable
                key={stage.code}
                onPress={() => setFilterTab(stage.code)}
                style={[styles.filterTab, active && styles.filterTabActive]}
              >
                <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                  {stage.shortLabel} ({c})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#0E6626" />
            <Text style={styles.loadingText}>Loading live supplier deliveries...</Text>
          </View>
        ) : errorMsg ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Unable to load deliveries"
            description={errorMsg}
          />
        ) : filteredShipments.length === 0 ? (
          <EmptyState
            icon="car-outline"
            title={shipments.length === 0 ? 'No active deliveries yet' : 'No matching deliveries'}
            description={
              shipments.length === 0
                ? 'Confirmed manufacturer purchase orders will automatically appear here for independent 5-stage live tracking.'
                : 'Try clearing the search query or switching the stage filter.'
            }
          />
        ) : (
          <View style={styles.listGap}>
            {filteredShipments.map((shipment) => (
              <NewDeliverySummaryCard
                key={shipment.id}
                shipment={shipment}
                viewerRole="supplier"
                onPress={() =>
                  router.push({
                    pathname: '/supplier/newDeliveryDetails',
                    params: { shipmentId: shipment.id },
                  })
                }
              />
            ))}
          </View>
        )}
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
    paddingTop: 12,
    paddingBottom: 116,
    gap: 12,
  },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
    ...WebGlassStyle.card(Radii.lg),
  },
  kpiValue: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: Burgundy.cream,
  },
  kpiLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
    color: Burgundy.creamMuted,
    letterSpacing: 0.4,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 253, 247, 0.94)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  filterTabActive: {
    backgroundColor: '#0E6626',
    borderColor: '#D4AF37',
  },
  filterTabText: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  filterTabTextActive: {
    color: '#FFFFFF',
  },
  listGap: { gap: 12 },
  centerBox: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.creamMuted,
  },
});
