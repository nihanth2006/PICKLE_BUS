import React, { useCallback, useEffect, useState } from 'react';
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { useAppStore } from '@/store/useAppStore';
import {
  newPhase1InventoryService,
  ReceivingQueueOrder,
} from '@/services/newPhase1InventoryService';
import { newPurchaseOrderWorkflow } from '@/services/newPurchaseOrderWorkflow';
import { buildReceiptIdempotencyKey } from '@/services/newProcurementChainRules';

export default function NewMaterialReceivingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ poId?: string }>();
  const showToast = useAppStore((s) => s.showToast);

  const [orders, setOrders] = useState<ReceivingQueueOrder[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedPoId, setSelectedPoId] = useState<string>(params.poId || '');
  const [receivedQty, setReceivedQty] = useState<string>('');
  const [acceptedQty, setAcceptedQty] = useState<string>('');
  const [rejectedQty, setRejectedQty] = useState<string>('0');
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [storageLoc, setStorageLoc] = useState<string>('Jeedimetla Dry Store · Godown 1');
  const [supplierLot, setSupplierLot] = useState<string>('LOT-2026-X');
  const [expiryDate, setExpiryDate] = useState<string>('2027-06-30');
  const [submitting, setSubmitting] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [attemptNonce, setAttemptNonce] = useState<string>(() => `rcpt-${Date.now()}`);
  const [workflowTick, setWorkflowTick] = useState(0);

  const loadQueue = useCallback(
    async (preferredId?: string, opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      try {
        const list = await newPhase1InventoryService.getReceivingQueue();
        setOrders(list);

        if (list.length === 0) return;

        const targetId = preferredId || selectedPoId || params.poId || '';
        const match = list.find(
          (item) =>
            item.id === targetId ||
            (item.sourceRequirementId && item.sourceRequirementId === targetId)
        );
        const chosen = match || list[0];
        setSelectedPoId(chosen.id);
        const pending =
          chosen.remainingPendingQuantity > 0 ? chosen.remainingPendingQuantity : chosen.quantityKg;
        setReceivedQty(String(pending));
        setAcceptedQty(String(pending));
        setRejectedQty('0');
        setRejectionReason('');
        setAttemptNonce(`rcpt-${Date.now()}`);
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [params.poId, selectedPoId]
  );

  const handleRefresh = useCallback(async () => {
    if (refreshing || loading) return;
    setRefreshing(true);
    try {
      await loadQueue(selectedPoId, { silent: true });
      showToast('Purchase orders refreshed.');
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, loading, loadQueue, selectedPoId, showToast]);

  useEffect(() => {
    loadQueue(params.poId);
  }, [params.poId]);

  useFocusEffect(
    useCallback(() => {
      loadQueue();
    }, [loadQueue])
  );

  const activePo = orders.find((o) => o.id === selectedPoId);

  const selectOrder = (order: ReceivingQueueOrder) => {
    setSelectedPoId(order.id);
    const pending = order.remainingPendingQuantity > 0 ? order.remainingPendingQuantity : order.quantityKg;
    setReceivedQty(String(pending));
    setAcceptedQty(String(pending));
    setRejectedQty('0');
    setRejectionReason('');
    if (order.storageLocation) setStorageLoc(order.storageLocation);
    setAttemptNonce(`rcpt-${Date.now()}`);
  };

  const handleReceivedQtyChange = (val: string) => {
    setReceivedQty(val);
    const rec = Number(val);
    const rej = Number(rejectedQty);
    if (Number.isFinite(rec) && rec >= 0) {
      const safeRej = Number.isFinite(rej) && rej >= 0 && rej <= rec ? rej : 0;
      setAcceptedQty(String(Math.max(0, Number((rec - safeRej).toFixed(3)))));
      if (safeRej !== rej) setRejectedQty(String(safeRej));
    }
    setAttemptNonce(`rcpt-${Date.now()}`);
  };

  const handleAcceptedQtyChange = (val: string) => {
    setAcceptedQty(val);
    const rec = Number(receivedQty);
    const acc = Number(val);
    if (Number.isFinite(rec) && Number.isFinite(acc) && acc >= 0 && acc <= rec) {
      setRejectedQty(String(Math.max(0, Number((rec - acc).toFixed(3)))));
    }
    setAttemptNonce(`rcpt-${Date.now()}`);
  };

  const handleRejectedQtyChange = (val: string) => {
    setRejectedQty(val);
    const rec = Number(receivedQty);
    const rej = Number(val);
    if (Number.isFinite(rec) && Number.isFinite(rej) && rej >= 0 && rej <= rec) {
      setAcceptedQty(String(Math.max(0, Number((rec - rej).toFixed(3)))));
    }
    setAttemptNonce(`rcpt-${Date.now()}`);
  };

  const handleConfirmCreatePo = async () => {
    if (!activePo?.sourceRequirementId) return;
    setActionBusy(true);
    const res = await newPurchaseOrderWorkflow.createPurchaseOrderFromRequirement(activePo.sourceRequirementId);
    setActionBusy(false);
    if (!res.ok) {
      showToast(res.error || 'Could not create Purchase Order.');
      return;
    }
    showToast(
      res.alreadyExisted
        ? `Linked to existing Purchase Order #${res.poId}.`
        : `Purchase Order #${res.poId} created and linked!`
    );
    await loadQueue(res.poId);
  };

  const handleConfirmDelivered = async () => {
    if (!activePo || !activePo.hasPurchaseOrder) return;
    setActionBusy(true);
    const res = await newPhase1InventoryService.updatePurchaseOrderStatus(activePo.id, 'DELIVERED');
    setActionBusy(false);
    if (!res.ok) {
      showToast(res.error || 'Could not confirm shipment delivery.');
      return;
    }
    showToast(`Shipment #${activePo.id} marked DELIVERED. Ready for physical inspection.`);
    await loadQueue(activePo.id);
  };

  const handleReceive = async () => {
    if (!activePo) {
      showToast('Select a purchase order to receive.');
      return;
    }
    if (!activePo.hasPurchaseOrder || !activePo.canInspectAndReceive) {
      showToast('Physical receiving is unlocked only once the shipment is DELIVERED.');
      return;
    }

    const rec = Number(receivedQty);
    const acc = Number(acceptedQty);
    const rej = Number(rejectedQty);

    if (Number.isNaN(rec) || rec <= 0) {
      showToast('Enter valid received quantity.');
      return;
    }
    if (rec > activePo.remainingPendingQuantity + 0.001) {
      showToast(
        `Received quantity (${rec}) exceeds pending order balance (${activePo.remainingPendingQuantity} ${activePo.unit}).`
      );
      return;
    }
    if (Number.isNaN(acc) || acc < 0 || Number.isNaN(rej) || rej < 0) {
      showToast('Accepted and rejected quantities cannot be negative.');
      return;
    }
    if (Math.abs(acc + rej - rec) > 0.001) {
      showToast('Accepted quantity + Rejected quantity must equal Received quantity.');
      return;
    }

    const derivedStatus: 'Accepted' | 'Partially Accepted' | 'Rejected' =
      acc === 0 ? 'Rejected' : rej > 0 ? 'Partially Accepted' : 'Accepted';

    const idempotencyKey = buildReceiptIdempotencyKey({
      purchaseOrderId: activePo.id,
      alreadyReceivedQuantity: activePo.receivedQuantity ?? 0,
      deliveredNowQuantity: rec,
      acceptedNowQuantity: acc,
      rejectedNowQuantity: rej,
      submissionNonce: attemptNonce,
    });

    setSubmitting(true);
    const res = await newPhase1InventoryService.receiveMaterial({
      purchaseOrderId: activePo.id,
      supplierId: activePo.fpoId,
      supplierName: activePo.fpoName,
      ingredientName: activePo.ingredientName,
      receivedQuantity: rec,
      acceptedQuantity: acc,
      rejectedQuantity: rej,
      unit: activePo.unit || 'kg',
      purchasePrice: activePo.pricePerKg,
      supplierLotNumber: supplierLot,
      expiryDate,
      qualityInspectionStatus: derivedStatus,
      storageLocation: storageLoc,
      receivedBy: 'Floor Quality Manager',
      rejectionReason: rejectionReason.trim() || undefined,
      idempotencyKey,
    });
    setSubmitting(false);

    if (res.ok) {
      const rem = Number(res.remainingPendingQty ?? 0);
      showToast(
        res.idempotentReplay
          ? `Receipt already recorded. ${acc} ${activePo.unit} is in Raw Material Inventory.`
          : rem > 0
          ? `Partial receipt saved! ${acc} ${activePo.unit} added to inventory (${rem} ${activePo.unit} still pending).`
          : `Material receipt recorded! Accepted ${acc} ${activePo.unit} entered Raw Material Inventory.`
      );
      await loadQueue(activePo.id);
      setWorkflowTick((t) => t + 1);
      if (acc > 0 && rem <= 0) {
        router.replace('/manufacturer/newRawMaterialInventory');
      }
    } else {
      showToast(res.error || 'Material receiving failed.');
    }
  };

  const getToneForOrder = (order: ReceivingQueueOrder): 'green' | 'amber' | 'red' | 'blue' => {
    const st = String(order.status || '').toUpperCase();
    if (st === 'RECEIVED' || st === 'COMPLETED') return 'green';
    if (st === 'REJECTED' || st === 'CANCELLED') return 'red';
    if (st === 'DELIVERED' || st === 'PARTIALLY_RECEIVED' || st === 'DISPATCHED') return 'blue';
    return 'amber';
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="2. Material Receiving" showBack />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={Burgundy.goldLight}
            colors={[Burgundy.chilliRed]}
          />
        }
      >
        <NewWorkflowStepTopBanner stepNumber={2} refreshKey={workflowTick} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>PURCHASE ORDER RECEIVING · PHASE 1</Text>
          <Text style={styles.heroTitle}>Quality Inspection & Stock Inflow</Text>
          <Text style={styles.heroSub}>
            Only accepted received quantities automatically increase available Raw Material Inventory.
          </Text>
          <View style={{ marginTop: 10 }}>
            <Button
              title={activePo?.hasPurchaseOrder ? `Track Live Delivery (${activePo.id})` : 'Open Live Delivery Tracking'}
              variant="secondary"
              compact
              leftIcon={<Ionicons name="car-outline" size={16} color={Burgundy.cream} />}
              onPress={() =>
                activePo?.hasPurchaseOrder
                  ? router.push({
                      pathname: '/manufacturer/newDeliveryDetails',
                      params: { poId: activePo.id },
                    })
                  : router.push('/manufacturer/newDeliveries')
              }
            />
          </View>
        </View>

        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Select Purchase Order</Text>
          <Pressable
            onPress={handleRefresh}
            disabled={refreshing || loading}
            accessibilityRole="button"
            accessibilityLabel="Refresh purchase orders"
            style={({ pressed }) => [
              styles.refreshBtn,
              (pressed || refreshing || loading) && styles.refreshBtnPressed,
            ]}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={Burgundy.goldLight} />
            ) : (
              <Ionicons name="refresh-outline" size={15} color={Burgundy.goldLight} />
            )}
            <Text style={styles.refreshBtnText}>{refreshing ? 'Refreshing...' : 'Refresh'}</Text>
          </Pressable>
        </View>
        {loading ? (
          <View style={[styles.formCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
            <Text style={styles.val}>Loading accepted supplier requests & purchase orders...</Text>
          </View>
        ) : orders.length === 0 ? (
          <View style={[styles.formCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
            <Text style={styles.val}>No supplier-accepted requests or purchase orders yet.</Text>
            <Text style={styles.label}>
              Once a selected supplier accepts your Supplier Hub requirement, it appears here automatically.
            </Text>
            <View style={styles.actionWrap}>
              <Button
                title="Open Supplier Hub"
                variant="secondary"
                compact
                onPress={() => router.push('/manufacturer/newSupplierHub')}
              />
            </View>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.poScroll}>
            {orders.map((o) => {
              const active = o.id === selectedPoId;
              const shortId = o.hasPurchaseOrder ? `#${o.id}` : `REQ-${String(o.sourceRequirementId || o.id).slice(0, 6)}`;
              return (
                <Pressable
                  key={o.id}
                  onPress={() => selectOrder(o)}
                  style={[styles.poTab, active && styles.poTabActive]}
                >
                  <Text style={[styles.poTabText, active && styles.poTabTextActive]}>{shortId}</Text>
                  <Text style={[styles.poTabSub, active && styles.poTabSubActive]} numberOfLines={1}>
                    {o.ingredientName}
                  </Text>
                  <Text style={[styles.poTabSub, active && styles.poTabSubActive]} numberOfLines={1}>
                    {o.receivingStatusLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {activePo && (
          <View style={[styles.formCard, WebGlassStyle.card(22)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
            <View style={styles.row}>
              <Text style={styles.label}>Order Status</Text>
              <StatusBadge label={activePo.receivingStatusLabel} tone={getToneForOrder(activePo)} />
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Reference</Text>
              <Text style={styles.val}>
                {activePo.hasPurchaseOrder ? `PO #${activePo.id}` : `Requirement #${String(activePo.sourceRequirementId || activePo.id).slice(0, 8)}`}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Supplier / FPO</Text>
              <Text style={styles.val}>{activePo.fpoName}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Raw Material</Text>
              <Text style={styles.val}>{activePo.ingredientName} ({activePo.grade})</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Ordered Quantity</Text>
              <Text style={styles.val}>{activePo.quantityKg} {activePo.unit}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Already Received / Accepted / Rejected</Text>
              <Text style={styles.val}>
                {activePo.receivedQuantity ?? 0} / {activePo.acceptedQuantity ?? 0} / {activePo.rejectedQuantity ?? 0} {activePo.unit}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.label}>Pending Balance</Text>
              <Text style={styles.val}>{activePo.remainingPendingQuantity} {activePo.unit}</Text>
            </View>
            {activePo.deliveryBy ? (
              <View style={styles.row}>
                <Text style={styles.label}>Expected Delivery</Text>
                <Text style={styles.val}>{activePo.deliveryBy}</Text>
              </View>
            ) : null}

            <View style={styles.divider} />

            {!activePo.hasPurchaseOrder && activePo.canConfirmPo ? (
              <View style={styles.actionWrap}>
                <Text style={styles.label}>
                  Supplier accepted this requirement. Confirm to generate the linked Purchase Order before dispatch & receiving.
                </Text>
                <View style={{ marginTop: 10 }}>
                  <Button
                    title={actionBusy ? 'Creating Purchase Order...' : 'Confirm & Create Purchase Order'}
                    loading={actionBusy}
                    fullWidth
                    onPress={handleConfirmCreatePo}
                  />
                </View>
              </View>
            ) : activePo.receivingMode === 'AWAITING_SUPPLIER_DISPATCH' ? (
              <View style={styles.actionWrap}>
                <Text style={styles.val}>Awaiting Supplier Dispatch</Text>
                <Text style={styles.label}>
                  Physical receiving will unlock once {activePo.fpoName} dispatches and delivers this Purchase Order.
                </Text>
              </View>
            ) : activePo.canConfirmArrival ? (
              <View style={styles.actionWrap}>
                <Text style={styles.label}>
                  Shipment has been dispatched{activePo.dispatchVehicleRef ? ` (${activePo.dispatchVehicleRef})` : ''}. Confirm arrival at your plant gate to begin physical inspection.
                </Text>
                <View style={{ marginTop: 10 }}>
                  <Button
                    title={actionBusy ? 'Confirming Delivery...' : 'Confirm Shipment Delivered'}
                    loading={actionBusy}
                    fullWidth
                    onPress={handleConfirmDelivered}
                  />
                </View>
              </View>
            ) : activePo.canInspectAndReceive ? (
              <>
                <Text style={styles.inputLabel}>Received Quantity ({activePo.unit})</Text>
                <TextInput
                  style={styles.input}
                  value={receivedQty}
                  onChangeText={handleReceivedQtyChange}
                  keyboardType="numeric"
                  placeholderTextColor={Burgundy.creamMuted}
                />

                <Text style={styles.inputLabel}>Accepted Quantity ({activePo.unit})</Text>
                <TextInput
                  style={styles.input}
                  value={acceptedQty}
                  onChangeText={handleAcceptedQtyChange}
                  keyboardType="numeric"
                  placeholderTextColor={Burgundy.creamMuted}
                />

                <Text style={styles.inputLabel}>Rejected Quantity ({activePo.unit})</Text>
                <TextInput
                  style={styles.input}
                  value={rejectedQty}
                  onChangeText={handleRejectedQtyChange}
                  keyboardType="numeric"
                  placeholderTextColor={Burgundy.creamMuted}
                />

                {Number(rejectedQty) > 0 && (
                  <>
                    <Text style={styles.inputLabel}>Rejection Reason (Damaged / Moisture / Grade)</Text>
                    <TextInput
                      style={styles.input}
                      value={rejectionReason}
                      onChangeText={setRejectionReason}
                      placeholder="e.g. Damaged pods / high moisture"
                      placeholderTextColor={Burgundy.creamMuted}
                    />
                  </>
                )}

                <Text style={styles.inputLabel}>Storage / Godown Location</Text>
                <TextInput
                  style={styles.input}
                  value={storageLoc}
                  onChangeText={setStorageLoc}
                  placeholderTextColor={Burgundy.creamMuted}
                />

                <Text style={styles.inputLabel}>Supplier Lot / Batch Number</Text>
                <TextInput
                  style={styles.input}
                  value={supplierLot}
                  onChangeText={setSupplierLot}
                  placeholderTextColor={Burgundy.creamMuted}
                />

                <Text style={styles.inputLabel}>Expiry Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={expiryDate}
                  onChangeText={setExpiryDate}
                  placeholderTextColor={Burgundy.creamMuted}
                />

                <View style={styles.actionWrap}>
                  <Button
                    title={submitting ? 'Recording Receipt...' : 'Confirm Receiving & Update Inventory'}
                    loading={submitting}
                    fullWidth
                    onPress={handleReceive}
                  />
                </View>
              </>
            ) : (
              <View style={styles.actionWrap}>
                <Text style={styles.val}>
                  {activePo.receivingMode === 'FULLY_RECEIVED'
                    ? 'Order Fully Received & Added to Inventory'
                    : 'Receiving Not Permitted for Current Status'}
                </Text>
                {activePo.receivingMode === 'FULLY_RECEIVED' && (
                  <View style={{ marginTop: 10 }}>
                    <Button
                      title="Open Raw Material Inventory"
                      variant="secondary"
                      fullWidth
                      onPress={() => router.push('/manufacturer/newRawMaterialInventory')}
                    />
                  </View>
                )}
              </View>
            )}
          </View>
        )}
        <NewWorkflowStepFooter stepNumber={2} continueLabel="Next: Raw Material Stock" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 10,
  },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
  },
  refreshBtnPressed: {
    opacity: 0.72,
  },
  refreshBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.goldLight,
  },
  poScroll: { gap: 10, marginBottom: 16 },
  poTab: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.lg,
    padding: 12,
    minWidth: 120,
    gap: 2,
  },
  poTabActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blueDark,
  },
  poTabText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  poTabTextActive: { color: BrandPalette.white },
  poTabSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  poTabSubActive: { color: BrandPalette.textOnColorSoft },
  formCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  val: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  divider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 6 },
  inputLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 4 },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.md,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
  },
  actionWrap: { marginTop: 12 },
});
