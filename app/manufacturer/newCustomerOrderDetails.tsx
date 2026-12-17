import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { NewOrderInvoiceModal } from '@/components/orders/newOrderInvoiceModal';
import { NewBatchAllocationHistory } from '@/components/manufacturer/newBatchAllocationHistory';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import { getProductImageSource } from '@/data/mock/images';
import {
  BATCH_NOT_ASSIGNED_LABEL,
  getItemBatchDisplayLabel,
  getOrderStatusLabel,
  type AuthoritativeInvoiceSnapshot,
  type CanonicalOrderStatus,
  type DeliveryConfirmationSource,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';
import {
  assignOrderBatchesApi,
  fetchCustomerOrderById,
  fetchManufacturerAvailableBatchesApi,
  updateManufacturerOrderStatusApi,
  type ManufacturerBatchOption,
  type OrderBatchAssignmentInput,
} from '@/services/newCustomerOrderService';

function statusTone(status: CanonicalOrderStatus): 'green' | 'amber' | 'red' | 'blue' {
  if (status === 'DELIVERED') return 'green';
  if (['CANCELLED', 'REJECTED', 'DELIVERY_FAILED', 'RETURNED', 'RETURN_REQUESTED'].includes(status)) {
    return 'red';
  }
  return 'amber';
}

export default function ManufacturerCustomerOrderDetailsScreen() {
  const params = useLocalSearchParams<{ orderId?: string }>();
  const orderId = String(params.orderId ?? '').trim();

  const [order, setOrder] = useState<ManagedCustomerOrder | null>(null);
  const [invoice, setInvoice] = useState<AuthoritativeInvoiceSnapshot | null>(null);
  const [availableBatches, setAvailableBatches] = useState<ManufacturerBatchOption[]>([]);
  const [selectedBatchByKey, setSelectedBatchByKey] = useState<Record<string, ManufacturerBatchOption>>({});
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [savingBatches, setSavingBatches] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  // Dispatch inputs
  const [courierPartner, setCourierPartner] = useState('');
  const [trackingId, setTrackingId] = useState('');
  const [dispatchNotes, setDispatchNotes] = useState('');

  // Delivery confirmation inputs
  const [deliverySource, setDeliverySource] = useState<DeliveryConfirmationSource>('MANUFACTURER_DIRECT');
  const [deliveryProofNote, setDeliveryProofNote] = useState('');

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setError('Missing order reference.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [data, batches] = await Promise.all([
        fetchCustomerOrderById(orderId),
        fetchManufacturerAvailableBatchesApi().catch(() => [] as ManufacturerBatchOption[]),
      ]);
      setOrder(data.order);
      setInvoice(data.invoice);
      setAvailableBatches(batches);
      if (data.order.courierPartner) setCourierPartner(data.order.courierPartner);
      if (data.order.trackingId) setTrackingId(data.order.trackingId);
      if (data.order.dispatchNotes) setDispatchNotes(data.order.dispatchNotes);
    } catch (err: any) {
      setError(err?.message || 'Unable to load customer order details.');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadOrder();
      }
    });
    return () => {
      sub.remove();
    };
  }, [loadOrder]);

  useEffect(() => {
    if (!supabase || !orderId) return;
    const channel = supabase
      .channel(createUniqueRealtimeTopic(`mfg-order-detail-${orderId}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'customer_orders', filter: `id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items', filter: `order_id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'new_order_status_history', filter: `order_id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .subscribe();
    return () => {
      try {
        supabase?.removeChannel(channel)?.catch?.(() => {});
      } catch {
        // Ignore teardown race during unmount
      }
    };
  }, [orderId, loadOrder]);

  const buildBatchAssignmentsPayload = (): OrderBatchAssignmentInput[] => {
    if (!order) return [];
    const list: OrderBatchAssignmentInput[] = [];
    order.items.forEach((item, idx) => {
      const key = `${item.productId}::${item.sizeLabel}::${idx}`;
      const chosen = selectedBatchByKey[key];
      if (chosen) {
        list.push({
          productId: item.productId,
          sizeLabel: item.sizeLabel,
          batchId: chosen.id,
          batchNumber: chosen.batchNumber,
          preservationRecordId:
            chosen.sourceTable === 'new_preservation_records' ? chosen.id : item.preservationRecordId ?? null,
        });
      }
    });
    return list;
  };

  const handleSaveBatchAssignments = async () => {
    if (!order || savingBatches) return;
    const assignments = buildBatchAssignmentsPayload();
    if (assignments.length === 0) {
      setActionBanner({
        type: 'error',
        text: 'Select a real batch number from your preservation or production batches first.',
      });
      return;
    }
    setSavingBatches(true);
    setActionBanner(null);
    try {
      const updated = await assignOrderBatchesApi(order.id, assignments);
      setOrder(updated);
      setActionBanner({
        type: 'success',
        text: 'Production batch numbers linked to order items and customer notified.',
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to assign batch numbers.',
      });
    } finally {
      setSavingBatches(false);
    }
  };

  const handleTransition = async (
    nextStatus: CanonicalOrderStatus,
    extra?: { includeDispatch?: boolean; includeDelivery?: boolean; includeBatches?: boolean }
  ) => {
    if (!order || updating) return;
    setUpdating(true);
    setActionBanner(null);
    try {
      const batchAssignments = extra?.includeBatches ? buildBatchAssignmentsPayload() : [];
      const updated = await updateManufacturerOrderStatusApi(order.id, {
        status: nextStatus,
        ...(batchAssignments.length > 0 ? { batchAssignments } : {}),
        ...(extra?.includeDispatch
          ? {
              courierPartner: courierPartner.trim() || undefined,
              trackingId: trackingId.trim() || undefined,
              dispatchNotes: dispatchNotes.trim() || undefined,
            }
          : {}),
        ...(extra?.includeDelivery
          ? {
              deliveryConfirmationSource: deliverySource,
              deliveryProofNote: deliveryProofNote.trim() || undefined,
            }
          : {}),
      });
      setOrder(updated);
      // Reload invoice so COD Delivered payment status & batch numbers reflect immediately
      try {
        const refreshed = await fetchCustomerOrderById(order.id);
        setInvoice(refreshed.invoice);
      } catch {
        // non-fatal
      }
      setActionBanner({
        type: 'success',
        text: `Order updated to ${getOrderStatusLabel(nextStatus)} and customer notified.`,
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Unable to update order status.',
      });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title={order ? `Order #${order.orderNumber}` : 'Order Details'}
        showBack
        rightAction={
          <Pressable
            onPress={loadOrder}
            accessibilityRole="button"
            accessibilityLabel="Refresh order details"
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh" size={18} color={BrandPalette.white} />
          </Pressable>
        }
      />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={Burgundy.goldLight} size="large" />
          <Text style={styles.centerText}>Loading order details...</Text>
        </View>
      ) : error || !order ? (
        <View style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={34} color={Burgundy.goldLight} />
          <Text style={styles.centerText}>{error || 'Order not found.'}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Order Header & Shared Invoice CTA */}
          <View style={[styles.card, WebGlassStyle.elevated(20)]}>
            <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
            <View style={styles.headRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.kicker}>ORDER #{order.orderNumber}</Text>
                <Text style={styles.title}>{order.customerName}</Text>
                <Text style={styles.sub}>
                  Placed {order.dateLabel} · Invoice #{order.invoiceNumber}
                </Text>
              </View>
              <StatusBadge label={getOrderStatusLabel(order.status)} tone={statusTone(order.status)} />
            </View>

            <Pressable
              onPress={() => setInvoiceOpen(true)}
              accessibilityRole="button"
              testID="mfg-open-invoice-btn"
              style={styles.invoiceBtn}
            >
              <Ionicons name="document-text-outline" size={17} color={BrandPalette.white} />
              <Text style={styles.invoiceBtnText}>View & Download Order Invoice (PDF)</Text>
            </Pressable>
          </View>

          {actionBanner && (
            <View
              style={[
                styles.banner,
                actionBanner.type === 'error' ? styles.bannerErr : styles.bannerOk,
              ]}
            >
              <Ionicons
                name={actionBanner.type === 'error' ? 'alert-circle' : 'checkmark-circle'}
                size={18}
                color={actionBanner.type === 'error' ? '#DC2626' : BrandPalette.emeraldDark}
              />
              <Text style={styles.bannerText}>{actionBanner.text}</Text>
            </View>
          )}

          {/* Validated Manufacturer Sequential Action Controls */}
          {!['DELIVERED', 'CANCELLED', 'REJECTED', 'RETURNED'].includes(order.status) && (
            <View style={[styles.card, WebGlassStyle.elevated(20)]}>
              <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.26} />
              <Text style={styles.sectionTitle}>Fulfillment & Dispatch Controls</Text>

              {order.status === 'NEW_ORDER' && (
                <View style={styles.btnStack}>
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('CONFIRMED')}
                    style={styles.primaryActionBtn}
                  >
                    <Ionicons name="checkmark-circle-outline" size={18} color={BrandPalette.white} />
                    <Text style={styles.primaryActionText}>Confirm Order</Text>
                  </Pressable>
                  <View style={styles.dualRow}>
                    <Pressable
                      disabled={updating}
                      onPress={() => handleTransition('REJECTED')}
                      style={styles.dangerBtn}
                    >
                      <Text style={styles.dangerBtnText}>Reject Order</Text>
                    </Pressable>
                    <Pressable
                      disabled={updating}
                      onPress={() => handleTransition('CANCELLED')}
                      style={styles.secondaryActionBtn}
                    >
                      <Text style={styles.secondaryActionText}>Cancel Order</Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {order.status === 'CONFIRMED' && (
                <View style={styles.btnStack}>
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('PREPARING', { includeBatches: true })}
                    style={styles.primaryActionBtn}
                  >
                    <Ionicons name="cube-outline" size={18} color={BrandPalette.white} />
                    <Text style={styles.primaryActionText}>Start Preparing Order</Text>
                  </Pressable>
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('CANCELLED')}
                    style={styles.dangerBtn}
                  >
                    <Text style={styles.dangerBtnText}>Cancel Order & Release Stock</Text>
                  </Pressable>
                </View>
              )}

              {(order.status === 'CONFIRMED' || order.status === 'PREPARING') && (
                <View style={styles.batchAssignPanel}>
                  <View style={styles.batchAssignHead}>
                    <Ionicons name="layers-outline" size={16} color={BrandPalette.blueDark} />
                    <Text style={styles.batchAssignTitle}>Assign Real Production Batch Numbers</Text>
                  </View>
                  {availableBatches.length === 0 ? (
                    <Text style={styles.batchEmptyHint}>
                      No released preservation or production batches found in your facility records yet. Items will show "{BATCH_NOT_ASSIGNED_LABEL}".
                    </Text>
                  ) : (
                    <>
                      {order.items.map((item, idx) => {
                        const itemKey = `${item.productId}::${item.sizeLabel}::${idx}`;
                        const currentLabel = getItemBatchDisplayLabel(item, order.batchAllocations);
                        const chosen = selectedBatchByKey[itemKey];
                        const matchingBatches = availableBatches.filter(
                          (b) =>
                            !b.productId ||
                            b.productId === item.productId ||
                            b.productName.toLowerCase().includes(item.name.toLowerCase()) ||
                            item.name.toLowerCase().includes(b.productName.toLowerCase())
                        );
                        const candidateBatches =
                          matchingBatches.length > 0 ? matchingBatches : availableBatches;

                        return (
                          <View key={itemKey} style={styles.batchItemPickerBox}>
                            <Text style={styles.batchItemPickerTitle}>
                              {item.name} ({item.sizeLabel} × {item.quantity})
                            </Text>
                            <Text style={styles.batchItemCurrent}>
                              Linked: {chosen ? chosen.batchNumber : currentLabel}
                            </Text>
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              contentContainerStyle={styles.batchChipScroll}
                            >
                              {candidateBatches.slice(0, 8).map((b) => {
                                const active =
                                  chosen?.batchNumber === b.batchNumber ||
                                  (!chosen && currentLabel === b.batchNumber);
                                return (
                                  <Pressable
                                    key={`${itemKey}-${b.batchNumber}`}
                                    onPress={() =>
                                      setSelectedBatchByKey((prev) => ({
                                        ...prev,
                                        [itemKey]: b,
                                      }))
                                    }
                                    style={[styles.batchSelectChip, active && styles.batchSelectChipActive]}
                                  >
                                    <Text
                                      style={[
                                        styles.batchSelectChipText,
                                        active && styles.batchSelectChipTextActive,
                                      ]}
                                    >
                                      {b.batchNumber} ({b.availableQtyKg} kg)
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </ScrollView>
                          </View>
                        );
                      })}
                      <Pressable
                        disabled={savingBatches}
                        onPress={handleSaveBatchAssignments}
                        style={styles.secondaryGoldBtn}
                      >
                        <Ionicons name="checkmark-done-outline" size={17} color={BrandPalette.white} />
                        <Text style={styles.secondaryGoldBtnText}>
                          {savingBatches ? 'Linking Batches...' : 'Save Batch Assignments'}
                        </Text>
                      </Pressable>
                    </>
                  )}
                </View>
              )}

              {order.status === 'PREPARING' && (
                <Pressable
                  disabled={updating}
                  onPress={() => handleTransition('READY_FOR_DISPATCH', { includeBatches: true })}
                  style={styles.primaryActionBtn}
                >
                  <Ionicons name="archive-outline" size={18} color={BrandPalette.white} />
                  <Text style={styles.primaryActionText}>Mark Ready for Dispatch</Text>
                </Pressable>
              )}

              {order.status === 'READY_FOR_DISPATCH' && (
                <View style={styles.formStack}>
                  <Text style={styles.formLabel}>Courier / Delivery Partner (Optional)</Text>
                  <TextInput
                    value={courierPartner}
                    onChangeText={setCourierPartner}
                    placeholder="e.g., DTDC, Delhivery, or In-House Van"
                    placeholderTextColor={BrandPalette.textMuted}
                    style={styles.input}
                  />
                  <Text style={styles.formLabel}>Tracking ID / Reference (Optional)</Text>
                  <TextInput
                    value={trackingId}
                    onChangeText={setTrackingId}
                    placeholder="e.g., TRK-984210"
                    placeholderTextColor={BrandPalette.textMuted}
                    style={styles.input}
                  />
                  <Text style={styles.formLabel}>Dispatch Notes (Optional)</Text>
                  <TextInput
                    value={dispatchNotes}
                    onChangeText={setDispatchNotes}
                    placeholder="Sealed jars, leak-proof packaging verified"
                    placeholderTextColor={BrandPalette.textMuted}
                    style={styles.input}
                  />
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('PICKED_UP', { includeDispatch: true })}
                    style={styles.primaryActionBtn}
                  >
                    <Ionicons name="car-outline" size={18} color={BrandPalette.white} />
                    <Text style={styles.primaryActionText}>Mark Picked Up</Text>
                  </Pressable>
                </View>
              )}

              {(order.status === 'PICKED_UP' || order.status === 'DISPATCHED') && (
                <View style={styles.formStack}>
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('IN_TRANSIT', { includeDispatch: true })}
                    style={styles.primaryActionBtn}
                  >
                    <Ionicons name="navigate-outline" size={18} color={BrandPalette.white} />
                    <Text style={styles.primaryActionText}>Mark In Transit</Text>
                  </Pressable>
                </View>
              )}

              {(order.status === 'IN_TRANSIT' || order.status === 'OUT_FOR_DELIVERY') && (
                <View style={styles.formStack}>
                  <Text style={styles.formLabel}>Delivery Confirmation Source (Required)</Text>
                  <View style={styles.dualRow}>
                    <Pressable
                      onPress={() => setDeliverySource('MANUFACTURER_DIRECT')}
                      style={[
                        styles.sourcePill,
                        deliverySource === 'MANUFACTURER_DIRECT' && styles.sourcePillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sourcePillText,
                          deliverySource === 'MANUFACTURER_DIRECT' && { color: BrandPalette.white },
                        ]}
                      >
                        Manufacturer Direct
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setDeliverySource('COURIER_CONFIRMED')}
                      style={[
                        styles.sourcePill,
                        deliverySource === 'COURIER_CONFIRMED' && styles.sourcePillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sourcePillText,
                          deliverySource === 'COURIER_CONFIRMED' && { color: BrandPalette.white },
                        ]}
                      >
                        Courier Confirmed
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={styles.formLabel}>Delivery Confirmation Note (Optional)</Text>
                  <TextInput
                    value={deliveryProofNote}
                    onChangeText={setDeliveryProofNote}
                    placeholder="e.g., Handed to customer at gate / POD signed"
                    placeholderTextColor={BrandPalette.textMuted}
                    style={styles.input}
                  />

                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('DELIVERED', { includeDelivery: true })}
                    style={styles.primaryActionBtn}
                  >
                    <Ionicons name="gift-outline" size={18} color={BrandPalette.white} />
                    <Text style={styles.primaryActionText}>Confirm Delivery (Mark Delivered)</Text>
                  </Pressable>
                </View>
              )}

              {order.status === 'DELIVERY_FAILED' && (
                <View style={styles.dualRow}>
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('IN_TRANSIT')}
                    style={styles.primaryActionBtn}
                  >
                    <Text style={styles.primaryActionText}>Retry Delivery</Text>
                  </Pressable>
                  <Pressable
                    disabled={updating}
                    onPress={() => handleTransition('RETURNED')}
                    style={styles.dangerBtn}
                  >
                    <Text style={styles.dangerBtnText}>Mark Returned</Text>
                  </Pressable>
                </View>
              )}

              {order.status === 'RETURN_REQUESTED' && (
                <Pressable
                  disabled={updating}
                  onPress={() => handleTransition('RETURNED')}
                  style={styles.dangerBtn}
                >
                  <Text style={styles.dangerBtnText}>Complete Return (Mark Returned)</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Customer Details */}
          <View style={[styles.card, WebGlassStyle.card(18)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
            <Text style={styles.sectionTitle}>Customer & Delivery Details</Text>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Customer Name</Text>
              <Text style={styles.kvVal}>{order.customerName}</Text>
            </View>
            {Boolean(order.customerPhone) && (
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Phone</Text>
                <Text style={styles.kvVal}>{order.customerPhone}</Text>
              </View>
            )}
            {Boolean(order.customerEmail) && (
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Email</Text>
                <Text style={styles.kvVal}>{order.customerEmail}</Text>
              </View>
            )}
            <View style={styles.kvCol}>
              <Text style={styles.kvLabel}>Delivery Address</Text>
              <Text style={styles.kvVal}>{order.deliveryAddress}</Text>
            </View>
            {Boolean(order.courierPartner || order.trackingId) && (
              <View style={styles.dispatchSummary}>
                {Boolean(order.courierPartner) && (
                  <Text style={styles.dispatchText}>Courier: {order.courierPartner}</Text>
                )}
                {Boolean(order.trackingId) && (
                  <Text style={styles.dispatchText}>Tracking ID: {order.trackingId}</Text>
                )}
                {Boolean(order.dispatchNotes) && (
                  <Text style={styles.dispatchText}>Notes: {order.dispatchNotes}</Text>
                )}
              </View>
            )}
          </View>

          {/* Ordered Pickles with Image + Batch Number */}
          <View style={[styles.card, WebGlassStyle.card(18)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
            <View style={styles.headRow}>
              <Text style={styles.sectionTitle}>Ordered Pickles</Text>
              <Text style={styles.weightBadge}>{order.totalWeightLabel}</Text>
            </View>
            {order.items.map((item, idx) => {
              const batchLabel = getItemBatchDisplayLabel(item, order.batchAllocations);
              const hasRealBatch = batchLabel !== BATCH_NOT_ASSIGNED_LABEL;
              return (
                <View key={`${item.productId}-${idx}`} style={styles.itemRow}>
                  <Image
                    source={getProductImageSource(item.image)}
                    style={styles.itemThumb}
                    contentFit="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.name}</Text>
                    <Text style={styles.itemSub}>
                      {item.sizeLabel} · Qty {item.quantity} × ₹{item.unitPrice}
                    </Text>
                    <Text
                      style={[
                        styles.itemBatchText,
                        hasRealBatch ? styles.itemBatchAssigned : styles.itemBatchPending,
                      ]}
                    >
                      {hasRealBatch ? `Batch: ${batchLabel}` : batchLabel}
                    </Text>
                  </View>
                  <Text style={styles.itemTotal}>₹{item.lineTotal.toLocaleString('en-IN')}</Text>
                </View>
              );
            })}
            <View style={styles.divider} />
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Subtotal</Text>
              <Text style={styles.kvVal}>₹{order.subtotal.toLocaleString('en-IN')}</Text>
            </View>
            {order.discount > 0 && (
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Discount</Text>
                <Text style={[styles.kvVal, { color: BrandPalette.emeraldDark }]}>
                  - ₹{order.discount.toLocaleString('en-IN')}
                </Text>
              </View>
            )}
            {order.deliveryCharge > 0 && (
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Delivery Charge</Text>
                <Text style={styles.kvVal}>₹{order.deliveryCharge.toLocaleString('en-IN')}</Text>
              </View>
            )}
            {order.tax > 0 && (
              <View style={styles.kvRow}>
                <Text style={styles.kvLabel}>Tax</Text>
                <Text style={styles.kvVal}>₹{order.tax.toLocaleString('en-IN')}</Text>
              </View>
            )}
            <View style={styles.kvRow}>
              <Text style={styles.grandLabel}>Grand Total</Text>
              <Text style={styles.grandVal}>₹{order.total.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Payment</Text>
              <Text style={styles.kvVal}>
                {order.paymentMethod} · {order.paymentStatus}
              </Text>
            </View>
          </View>

          {/* FIFO Batch Allocation & Traceability */}
          <View style={[styles.card, WebGlassStyle.card(18)]} testID="mfg-order-fifo-traceability">
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
            <View style={styles.headRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>FIFO Batch Allocation & Traceability</Text>
                <Text style={styles.sub}>
                  Preservation and production batches linked to fulfill this order
                </Text>
              </View>
            </View>
            <NewBatchAllocationHistory
              allocations={order.batchAllocations ?? []}
              mode="order"
              emptyMessage="No preservation batch allocations linked yet. Use Assign Batch above or fulfill from catalog stock."
            />
          </View>

          {/* 7-Stage Tracking Timeline */}
          <View style={[styles.card, WebGlassStyle.card(18)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
            <Text style={styles.sectionTitle}>Order Lifecycle Timeline</Text>
            {order.timeline.map((step, idx) => (
              <View key={`${step.key || step.label || 'step'}-${idx}`} style={styles.tlRow}>
                <View style={styles.tlLeft}>
                  <View
                    style={[
                      styles.tlDot,
                      step.completed && styles.tlDotDone,
                      step.current && styles.tlDotCurrent,
                    ]}
                  />
                  {idx < order.timeline.length - 1 && (
                    <View style={[styles.tlLine, step.completed && styles.tlLineDone]} />
                  )}
                </View>
                <View style={styles.tlBody}>
                  <Text style={[styles.tlLabel, step.completed && { color: BrandPalette.textDark }]}>
                    {step.label}
                  </Text>
                  <Text style={styles.tlTs}>{step.timestamp}</Text>
                  {Boolean(step.note) && <Text style={styles.tlNote}>{step.note}</Text>}
                </View>
              </View>
            ))}
          </View>

          {/* Immutable Status Audit History */}
          {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
            <View style={[styles.card, WebGlassStyle.card(18)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.2} />
              <Text style={styles.sectionTitle}>Status Audit History</Text>
              {order.statusHistory.map((entry, idx) => (
                <View key={entry.id || `hist-${idx}`} style={styles.histRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.histTitle}>
                      {entry.fromStatus ? `${entry.fromStatus} -> ` : ''}
                      {entry.toStatus}
                    </Text>
                    {Boolean(entry.notes) && <Text style={styles.histNote}>{entry.notes}</Text>}
                    <Text style={styles.histMeta}>
                      Actor: {entry.actorRole} · {new Date(entry.createdAt).toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      <NewOrderInvoiceModal
        visible={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        invoice={invoice}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 110, gap: 14 },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  centerText: { fontFamily: Fonts.sans, fontSize: 13.5, color: BrandPalette.textSecondary, textAlign: 'center' },
  card: {
    backgroundColor: BrandPalette.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: BrandPalette.blue },
  title: { fontFamily: Fonts.serif, fontSize: 21, color: BrandPalette.textDark, marginTop: 2 },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, marginTop: 2 },
  invoiceBtn: {
    marginTop: 4,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.purple,
    borderWidth: 1,
    borderColor: BrandPalette.purpleDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  invoiceBtnText: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.white },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  bannerOk: { backgroundColor: BrandPalette.emeraldSoft, borderColor: BrandPalette.borderEmerald },
  bannerErr: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  bannerText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12.5, color: BrandPalette.textDark },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 17, color: BrandPalette.textDark },
  btnStack: { gap: 10 },
  formStack: { gap: 8 },
  formLabel: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: BrandPalette.blueDark, marginTop: 2 },
  input: {
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textDark,
  },
  batchAssignPanel: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    padding: 12,
    gap: 10,
  },
  batchAssignHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  batchAssignTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.blueDark },
  batchEmptyHint: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, lineHeight: 17 },
  batchItemPickerBox: {
    backgroundColor: BrandPalette.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    padding: 10,
    gap: 6,
  },
  batchItemPickerTitle: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.textDark },
  batchItemCurrent: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: BrandPalette.blue },
  batchChipScroll: { gap: 6 },
  batchSelectChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  batchSelectChipActive: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
  },
  batchSelectChipText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.textDark },
  batchSelectChipTextActive: { color: BrandPalette.white },
  primaryActionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryActionText: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.white },
  secondaryGoldBtn: {
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blue,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryGoldBtnText: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.white },
  dualRow: { flexDirection: 'row', gap: 8 },
  dangerBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  dangerBtnText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: '#B91C1C' },
  secondaryActionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryActionText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.textDark },
  sourcePill: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    alignItems: 'center',
  },
  sourcePillActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  sourcePillText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textSecondary },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  kvCol: { gap: 3 },
  kvLabel: { fontFamily: Fonts.sans, fontSize: 12.5, color: BrandPalette.textMuted },
  kvVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  dispatchSummary: {
    marginTop: 4,
    padding: 10,
    borderRadius: 12,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    gap: 3,
  },
  dispatchText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.blueDark },
  weightBadge: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.blueDark,
    backgroundColor: BrandPalette.blueSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: BrandPalette.borderLight,
  },
  itemThumb: { width: 46, height: 46, borderRadius: 9, backgroundColor: '#E5E7EB' },
  itemTitle: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.textDark },
  itemSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, marginTop: 2 },
  itemBatchText: { fontFamily: Fonts.sansBold, fontSize: 11, marginTop: 3 },
  itemBatchAssigned: { color: '#065F46' },
  itemBatchPending: { color: '#92400E' },
  itemTotal: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.blue },
  divider: { height: 1, backgroundColor: BrandPalette.borderLight, marginVertical: 4 },
  grandLabel: { fontFamily: Fonts.serif, fontSize: 17, color: BrandPalette.textDark },
  grandVal: { fontFamily: Fonts.serif, fontSize: 19, color: BrandPalette.purple },
  tlRow: { flexDirection: 'row', gap: 12 },
  tlLeft: { alignItems: 'center', width: 18 },
  tlDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#E5E7EB',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    marginTop: 4,
  },
  tlDotDone: { backgroundColor: BrandPalette.emerald, borderColor: BrandPalette.emeraldDark },
  tlDotCurrent: { backgroundColor: BrandPalette.blue, borderColor: BrandPalette.blueDark, width: 14, height: 14, borderRadius: 7 },
  tlLine: { width: 2, flex: 1, minHeight: 24, backgroundColor: '#E5E7EB', marginVertical: 2 },
  tlLineDone: { backgroundColor: BrandPalette.emerald },
  tlBody: { flex: 1, paddingBottom: 14 },
  tlLabel: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.textMuted },
  tlTs: { fontFamily: Fonts.sans, fontSize: 11.5, color: BrandPalette.textMuted, marginTop: 1 },
  tlNote: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: BrandPalette.blue, marginTop: 3 },
  histRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: BrandPalette.borderLight,
  },
  histTitle: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.textDark },
  histNote: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, marginTop: 2 },
  histMeta: { fontFamily: Fonts.sans, fontSize: 10.5, color: BrandPalette.textMuted, marginTop: 2 },
});
