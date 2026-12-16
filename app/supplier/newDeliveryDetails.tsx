import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import {
  NewDeliveryAuditHistoryCard,
  NewDeliveryTimelineCard,
  getDeliveryStageTone,
} from '@/components/common/newDeliveryTrackingCards';
import { useAppStore } from '@/store/useAppStore';
import {
  DeliveryShipmentRecord,
  DeliveryStage,
  DeliveryStatusHistoryRecord,
  getStageDefinition,
} from '@/services/newDeliveryTrackingRules';
import { newDeliveryTrackingService } from '@/services/newDeliveryTrackingService';

export default function SupplierDeliveryDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ shipmentId?: string; poId?: string }>();
  const lookupId = String(params.shipmentId || params.poId || '').trim();
  const showToast = useAppStore((s) => s.showToast);

  const [shipment, setShipment] = useState<DeliveryShipmentRecord | null>(null);
  const [history, setHistory] = useState<DeliveryStatusHistoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [advancing, setAdvancing] = useState<boolean>(false);
  const [savingDetails, setSavingDetails] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [vehicleDetails, setVehicleDetails] = useState<string>('');
  const [transporterName, setTransporterName] = useState<string>('');
  const [driverContact, setDriverContact] = useState<string>('');
  const [packagesInfo, setPackagesInfo] = useState<string>('');
  const [stageNote, setStageNote] = useState<string>('');
  const [pendingNextStage, setPendingNextStage] = useState<DeliveryStage | null>(null);

  const hydrateForm = useCallback((s: DeliveryShipmentRecord) => {
    setVehicleDetails(s.vehicleDetails || '');
    setTransporterName(s.transporterName || '');
    setDriverContact(s.driverContact || '');
    setPackagesInfo(s.packagesInfo || '');
  }, []);

  const loadDetail = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!lookupId) {
        setErrorMsg('No delivery shipment ID specified.');
        setLoading(false);
        return;
      }
      if (!opts?.silent) setLoading(true);
      setErrorMsg(null);
      const res = await newDeliveryTrackingService.getDeliveryById(lookupId);
      if (res.ok && res.shipment) {
        setShipment(res.shipment);
        setHistory(res.history);
        if (!opts?.silent) {
          hydrateForm(res.shipment);
        }
      } else {
        setErrorMsg(res.error || 'Delivery shipment not found.');
      }
      if (!opts?.silent) setLoading(false);
    },
    [lookupId, hydrateForm]
  );

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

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

  const handleSaveTransportDetails = async () => {
    if (!shipment) return;
    setSavingDetails(true);
    const res = await newDeliveryTrackingService.updateDeliveryDetails(shipment.id, {
      vehicleDetails,
      transporterName,
      driverContact,
      packagesInfo,
      notes: stageNote || undefined,
    });
    setSavingDetails(false);
    if (!res.ok) {
      showToast(res.error || 'Could not save transport details.');
      return;
    }
    if (res.shipment) setShipment(res.shipment);
    showToast('Vehicle & transport details updated.');
  };

  const confirmAdvanceStage = async () => {
    if (!shipment || !pendingNextStage) return;
    const target = pendingNextStage;
    setPendingNextStage(null);
    setAdvancing(true);

    const res = await newDeliveryTrackingService.advanceDeliveryStage(shipment.id, {
      expectedNextStatus: target,
      vehicleDetails: vehicleDetails.trim() || undefined,
      transporterName: transporterName.trim() || undefined,
      driverContact: driverContact.trim() || undefined,
      packagesInfo: packagesInfo.trim() || undefined,
      notes: stageNote.trim() || undefined,
    });

    setAdvancing(false);
    if (!res.ok) {
      showToast(res.error || 'Unable to advance delivery stage.');
      return;
    }
    if (res.shipment) {
      setShipment(res.shipment);
      hydrateForm(res.shipment);
    }
    if (res.history) {
      setHistory(res.history);
    }
    setStageNote('');
    const nextDef = getStageDefinition(target);
    showToast(`Delivery moved to ${nextDef.label}. Manufacturer notified live.`);
  };

  const stageDef = shipment ? getStageDefinition(shipment.currentStatus) : null;
  const pendingDef = pendingNextStage ? getStageDefinition(pendingNextStage) : null;

  return (
    <BurgundyCanvas>
      <TopBar
        title="Delivery Tracking"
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
            <Text style={styles.loadingText}>Loading shipment details...</Text>
          </View>
        ) : errorMsg || !shipment || !stageDef ? (
          <EmptyState
            icon="alert-circle-outline"
            title="Delivery unavailable"
            description={errorMsg || 'Unable to find this delivery shipment.'}
          />
        ) : (
          <>
            {/* Hero Shipment Summary Card (preserving exact Deliveries reference design) */}
            <View style={styles.heroCard}>
              <FrostedBackdrop variant="elevated" intensity={28} />
              <View style={styles.heroTop}>
                <Text style={styles.heroId}>{shipment.id}</Text>
                <StatusBadge
                  label={stageDef.label}
                  tone={getDeliveryStageTone(shipment.currentStatus)}
                />
              </View>
              <Text style={styles.heroTitle}>{shipment.manufacturerBusinessName}</Text>
              <Text style={styles.heroSub}>
                {shipment.productName} · {shipment.orderedQuantity.toLocaleString('en-IN')}{' '}
                {shipment.unit} · PO {shipment.purchaseOrderId}
              </Text>
              <View style={styles.heroMetaRow}>
                <View style={styles.heroMeta}>
                  <Text style={styles.metaLbl}>VEHICLE</Text>
                  <Text style={styles.metaVal}>
                    {shipment.vehicleDetails || 'Unassigned'}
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

            {/* Origin -> Destination Route Card */}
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
                  <Text style={styles.routeKicker}>MANUFACTURER DESTINATION</Text>
                  <Text style={styles.routeCity}>
                    {shipment.deliveryAddress || 'Manufacturer Plant Warehouse'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Interactive 5-Step Timeline */}
            <Text style={styles.sectionTitle}>Shipment timeline</Text>
            <NewDeliveryTimelineCard
              shipment={shipment}
              mode="supplier"
              advancing={advancing}
              onAdvancePress={(nextSt) => setPendingNextStage(nextSt)}
            />

            {/* Transport / Vehicle & Stage Notes Card (Supplier-only) */}
            {shipment.currentStatus !== 'DELIVERED' && (
              <View style={styles.formCard}>
                <FrostedBackdrop />
                <View style={styles.formHeader}>
                  <Ionicons name="car-outline" size={16} color={Burgundy.goldLight} />
                  <Text style={styles.formTitle}>Vehicle, Transporter & Dispatch Note</Text>
                </View>
                <Text style={styles.formHint}>
                  Optional details saved on this delivery and shared live with{' '}
                  {shipment.manufacturerBusinessName}.
                </Text>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Vehicle Registration / Number</Text>
                  <TextInput
                    value={vehicleDetails}
                    onChangeText={setVehicleDetails}
                    placeholder="e.g. AP-07-TG-4421"
                    placeholderTextColor={Burgundy.creamMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.rowTwo}>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.fieldLabel}>Transporter Name</Text>
                    <TextInput
                      value={transporterName}
                      onChangeText={setTransporterName}
                      placeholder="e.g. Navata Logistics"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.fieldLabel}>Driver Contact</Text>
                    <TextInput
                      value={driverContact}
                      onChangeText={setDriverContact}
                      placeholder="e.g. +91 98480 12345"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Stage Update Note (saved to audit log)</Text>
                  <TextInput
                    value={stageNote}
                    onChangeText={setStageNote}
                    placeholder="e.g. 24 HDPE crates loaded & sealed after weight check"
                    placeholderTextColor={Burgundy.creamMuted}
                    style={styles.input}
                  />
                </View>

                <Button
                  title={savingDetails ? 'Saving details...' : 'Save Vehicle & Transport Details'}
                  variant="secondary"
                  fullWidth
                  disabled={savingDetails}
                  onPress={handleSaveTransportDetails}
                />
              </View>
            )}

            {/* Immutable Audit History */}
            <NewDeliveryAuditHistoryCard history={history} />
          </>
        )}
      </ScrollView>

      <ConfirmDialog
        visible={Boolean(pendingNextStage)}
        title={pendingDef ? `Advance to ${pendingDef.label}?` : 'Advance stage'}
        message={
          pendingDef && shipment
            ? `Update ${shipment.id} (${shipment.productName} · ${shipment.orderedQuantity} ${shipment.unit}) for ${shipment.manufacturerBusinessName} to "${pendingDef.label}"? This stage will be timestamped and pushed live to the manufacturer.`
            : ''
        }
        confirmLabel={pendingNextStage === 'DELIVERED' ? 'Mark Delivered' : 'Confirm Step'}
        onConfirm={confirmAdvanceStage}
        onCancel={() => setPendingNextStage(null)}
      />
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
  formCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    ...WebGlassStyle.card(Radii.xl),
  },
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formTitle: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  formHint: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamMuted },
  fieldGroup: { gap: 4 },
  fieldLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  rowTwo: { flexDirection: 'row', gap: 10 },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
});
