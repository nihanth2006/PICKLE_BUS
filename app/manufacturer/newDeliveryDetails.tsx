import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import {
  NewDeliveryAuditHistoryCard,
  NewDeliveryTimelineCard,
  getDeliveryStageTone,
} from '@/components/common/newDeliveryTrackingCards';
import {
  DeliveryShipmentRecord,
  DeliveryStatusHistoryRecord,
  getStageDefinition,
} from '@/services/newDeliveryTrackingRules';
import { newDeliveryTrackingService } from '@/services/newDeliveryTrackingService';

export default function ManufacturerDeliveryDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ shipmentId?: string; poId?: string }>();
  const lookupId = String(params.shipmentId || params.poId || '').trim();

  const [shipment, setShipment] = useState<DeliveryShipmentRecord | null>(null);
  const [history, setHistory] = useState<DeliveryStatusHistoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDetail = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!lookupId) {
        setErrorMsg('No delivery shipment specified.');
        setLoading(false);
        return;
      }
      if (!opts?.silent) setLoading(true);
      setErrorMsg(null);
      const res = await newDeliveryTrackingService.getDeliveryById(lookupId);
      if (res.ok && res.shipment) {
        setShipment(res.shipment);
        setHistory(res.history);
      } else {
        setErrorMsg(res.error || 'Delivery shipment not found or access denied.');
      }
      if (!opts?.silent) setLoading(false);
    },
    [lookupId]
  );

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  // Real-time live sync: as soon as the Supplier advances a stage,
  // this Manufacturer screen updates automatically without manual refresh.
  useEffect(() => {
    if (!shipment?.id) return;
    return newDeliveryTrackingService.subscribeToShipmentDetail(
      shipment.id,
      shipment.purchaseOrderId,
      () => {
        loadDetail({ silent: true });
      }
    );
  }, [shipment?.id, shipment?.purchaseOrderId, loadDetail]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDetail({ silent: true });
    setRefreshing(false);
  }, [loadDetail]);

  const stageDef = shipment ? getStageDefinition(shipment.currentStatus) : null;

  return (
    <BurgundyCanvas>
      <TopBar
        title="Live Delivery Tracking"
        showBack
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#0E6626" />
        }
      >
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#0E6626" />
            <Text style={styles.loadingText}>Connecting to live shipment tracker...</Text>
          </View>
        ) : errorMsg || !shipment || !stageDef ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Delivery unavailable"
            description={errorMsg || 'Unable to load this delivery record.'}
          />
        ) : (
          <>
            {/* Hero Shipment Summary Card */}
            <View style={styles.heroCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.heroTop}>
                <Text style={styles.heroId}>{shipment.id}</Text>
                <StatusBadge
                  label={stageDef.label}
                  tone={getDeliveryStageTone(shipment.currentStatus)}
                />
              </View>
              <Text style={styles.heroTitle}>{shipment.supplierBusinessName}</Text>
              <Text style={styles.heroSub}>
                {shipment.productName} · {shipment.orderedQuantity.toLocaleString('en-IN')}{' '}
                {shipment.unit} · PO {shipment.purchaseOrderId}
              </Text>
              <View style={styles.heroMetaRow}>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>VEHICLE</Text>
                  <Text style={styles.metaVal}>
                    {shipment.vehicleDetails || 'Awaiting dispatch'}
                  </Text>
                </View>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>ORDER DATE</Text>
                  <Text style={styles.metaVal}>
                    {shipment.orderDate || shipment.createdAt.slice(0, 10)}
                  </Text>
                </View>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>EXPECTED</Text>
                  <Text style={styles.metaVal}>
                    {shipment.expectedDeliveryDate || 'Scheduled'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Route Card */}
            <View style={styles.routeCard}>
              <FrostedBackdrop />
              <View style={styles.routePoint}>
                <View style={[styles.dot, { backgroundColor: '#15803D' }]} />
                <View style={styles.routeCopy}>
                  <Text style={styles.routeKicker}>SUPPLIER ORIGIN</Text>
                  <Text style={styles.routeCity}>
                    {shipment.originAddress || shipment.supplierBusinessName}
                  </Text>
                </View>
              </View>
              <View style={styles.routeLine} />
              <View style={styles.routePoint}>
                <View style={[styles.dot, { backgroundColor: '#D4AF37' }]} />
                <View style={styles.routeCopy}>
                  <Text style={styles.routeKicker}>DELIVERY DESTINATION</Text>
                  <Text style={styles.routeCity}>
                    {shipment.deliveryAddress || 'Your Manufacturing Facility'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Strictly Read-Only 5-Step Live Timeline */}
            <Text style={styles.sectionTitle}>Live shipment timeline</Text>
            <NewDeliveryTimelineCard
              shipment={shipment}
              mode="manufacturer"
              onGoToReceiving={() =>
                router.push({
                  pathname: '/manufacturer/newMaterialReceiving',
                  params: { poId: shipment.purchaseOrderId },
                })
              }
            />

            {/* Status Update Audit Trail */}
            <NewDeliveryAuditHistoryCard history={history} />
          </>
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
    paddingBottom: 60,
    gap: 12,
  },
  centerBox: { paddingVertical: 60, alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 6,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroId: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12.5, color: Burgundy.creamSoft },
  heroMetaRow: {
    flexDirection: 'row',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  heroMeta: { flex: 1, gap: 2 },
  metaLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.goldLight },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  routeCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    ...WebGlassStyle.card(Radii.lg),
  },
  routePoint: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  routeCopy: { flex: 1 },
  routeKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted },
  routeCity: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  routeLine: {
    width: 2,
    height: 18,
    backgroundColor: Burgundy.glassBorderStrong,
    marginLeft: 4,
    marginVertical: 3,
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Burgundy.cream,
    marginTop: 4,
    backgroundColor: 'rgba(255, 253, 247, 0.90)',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
    overflow: 'hidden',
  },
});
