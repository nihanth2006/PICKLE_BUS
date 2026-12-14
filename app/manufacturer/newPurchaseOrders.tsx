import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { newPurchaseOrderWorkflow, SupplierConfirmedRequirement } from '@/services/newPurchaseOrderWorkflow';
import { SupplierOrder } from '@/types';

export default function NewPurchaseOrdersScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<SupplierOrder[]>([]);
  const [confirmedReqs, setConfirmedReqs] = useState<SupplierConfirmedRequirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const showToast = useAppStore((s) => s.showToast);

  const loadData = async () => {
    setLoading(true);
    const [fetchedOrders, fetchedReqs] = await Promise.all([
      newPhase1InventoryService.getPurchaseOrders(),
      newPurchaseOrderWorkflow.getManufacturerFulfilledRequirements(),
    ]);
    setOrders(fetchedOrders);
    setConfirmedReqs(fetchedReqs);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreatePO = async (req: SupplierConfirmedRequirement) => {
    setConvertingId(req.id);
    const res = await newPurchaseOrderWorkflow.createPurchaseOrderFromRequirement(req.id);
    setConvertingId(null);
    if (!res.ok || !res.poId) {
      showToast(res.error || 'Failed to create purchase order.');
      return;
    }
    showToast(`Purchase Order #${res.poId} created successfully!`);
    router.push(`/manufacturer/newPurchaseOrderDetails?poId=${res.poId}` as any);
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Purchase Orders & Procurement" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>SUPPLIER PROCUREMENT · PHASE 1</Text>
          <Text style={styles.heroTitle}>Manage Purchase Orders</Text>
          <Text style={styles.heroSub}>
            Review supplier-confirmed requests, create purchase orders, track deliveries, and record material receiving.
          </Text>
        </View>

        {confirmedReqs.length > 0 && (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <Ionicons name="checkmark-done-circle" size={18} color={Burgundy.goldLight} />
              <Text style={styles.sectionTitleText}>Supplier Confirmed / Fulfilled ({confirmedReqs.length})</Text>
            </View>
            <Text style={styles.sectionSub}>
              Suppliers have confirmed and fulfilled these enquiries. Review terms and create Purchase Orders.
            </Text>

            <View style={styles.list}>
              {confirmedReqs.map((req) => (
                <View key={req.id} style={[styles.poCard, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                  <View style={styles.poTop}>
                    <View style={styles.poIdWrap}>
                      <Text style={styles.poId}>REQ #{req.id.slice(0, 8).toUpperCase()}</Text>
                      <Text style={styles.poDate}>Desired: {req.desiredDeliveryDate}</Text>
                    </View>
                    <StatusBadge label={req.status.toUpperCase()} tone="green" />
                  </View>

                  <View style={styles.poDetails}>
                    <Text style={styles.poSupplier}>{req.supplierBusinessName}</Text>
                    <Text style={styles.poItem}>
                      {req.ingredientName} ({req.qualityGrade}) · {formatWeight(req.requiredQuantityKg)}
                    </Text>
                    <Text style={styles.poAddress} numberOfLines={2}>
                      Delivery Location: {req.deliveryLocation}
                    </Text>
                    {req.supplierResponseNote ? (
                      <Text style={styles.supplierNote}>Note: "{req.supplierResponseNote}"</Text>
                    ) : null}
                  </View>

                  <View style={styles.poFooter}>
                    <View>
                      <Text style={styles.poValLabel}>Quantity</Text>
                      <Text style={styles.poVal}>{formatWeight(req.requiredQuantityKg)}</Text>
                    </View>
                    <Button
                      title={convertingId === req.id ? 'Creating PO...' : 'Confirm & Create PO'}
                      compact
                      disabled={convertingId === req.id}
                      onPress={() => handleCreatePO(req)}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={[styles.sectionHeader, { marginTop: confirmedReqs.length > 0 ? 24 : 0 }]}>
          <Ionicons name="document-text" size={18} color={Burgundy.goldLight} />
          <Text style={styles.sectionTitleText}>Active Purchase Orders ({orders.length})</Text>
        </View>

        {orders.length === 0 && !loading && confirmedReqs.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title="No purchase orders found"
            description="Create or confirm orders from the Supplier Hub or confirmed requests above to track deliveries."
            actionLabel="Browse Supplier Hub"
            onAction={() => router.push('/manufacturer/newSupplierHub')}
          />
        ) : orders.length === 0 && confirmedReqs.length === 0 ? null : (
          <View style={[styles.list, { marginTop: 10 }]}>
            {orders.map((order) => {
              const st = String(order.status);
              const statusTone =
                st === 'RECEIVED' || st === 'COMPLETED' || st === 'Production Completed'
                  ? 'green'
                  : st === 'PARTIALLY_RECEIVED'
                  ? 'amber'
                  : 'blue';

              return (
                <Pressable
                  key={order.id}
                  onPress={() => router.push(`/manufacturer/newPurchaseOrderDetails?poId=${order.id}` as any)}
                  style={({ pressed }) => [styles.poCard, WebGlassStyle.card(20), pressed && { opacity: 0.95 }]}
                >
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                  <View style={styles.poTop}>
                    <View style={styles.poIdWrap}>
                      <Text style={styles.poId}>#{order.id}</Text>
                      <Text style={styles.poDate}>{order.createdDate}</Text>
                    </View>
                    <StatusBadge label={order.status} tone={statusTone} />
                  </View>

                  <View style={styles.poDetails}>
                    <Text style={styles.poSupplier}>{order.fpoName || 'Registered Supplier'}</Text>
                    <Text style={styles.poItem}>
                      {order.ingredientName} ({order.grade}) · {formatWeight(order.quantityKg)}
                    </Text>
                    <Text style={styles.poAddress} numberOfLines={2}>
                      Delivery: {order.address}
                    </Text>
                  </View>

                  <View style={styles.poFooter}>
                    <View>
                      <Text style={styles.poValLabel}>Total Value</Text>
                      <Text style={styles.poVal}>{formatINR(order.totalValue)}</Text>
                    </View>
                    <Button
                      title="Lifecycle Tracker →"
                      compact
                      onPress={() => router.push(`/manufacturer/newPurchaseOrderDetails?poId=${order.id}` as any)}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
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
  sectionWrap: { gap: 8, marginBottom: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionTitleText: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  sectionSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginBottom: 8 },
  list: { gap: 12 },
  poCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  poTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  poIdWrap: { gap: 2 },
  poId: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  poDate: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  poDetails: { gap: 3 },
  poSupplier: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  poItem: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  poAddress: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  supplierNote: { fontFamily: Fonts.sans, fontStyle: 'italic', fontSize: 11, color: Burgundy.goldLight, marginTop: 2 },
  poFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 224, 190, 0.15)',
    paddingTop: 10,
    marginTop: 4,
  },
  poValLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  poVal: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.goldLight },
});
