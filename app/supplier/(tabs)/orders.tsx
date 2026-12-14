import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { newPhase1InventoryService } from '@/services/newPhase1InventoryService';
import { SupplierOrder } from '@/types';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierOrdersScreen() {
  const router = useRouter();
  const storeOrders = useAppStore((s) => s.supplierOrders);
  const [liveOrders, setLiveOrders] = useState<SupplierOrder[] | null>(null);
  const [tab, setTab] = useState('CONFIRMED');

  const loadSupplierOrders = useCallback(async () => {
    const fetched = await newPhase1InventoryService.getPurchaseOrders('supplier');
    setLiveOrders(fetched);
  }, []);

  useEffect(() => {
    loadSupplierOrders();
  }, [loadSupplierOrders]);

  useFocusEffect(
    useCallback(() => {
      loadSupplierOrders();
    }, [loadSupplierOrders])
  );

  const orders = liveOrders && liveOrders.length > 0 ? liveOrders : storeOrders;

  const isCompletedStatus = (status: string) => {
    const s = String(status || '').toUpperCase();
    return s === 'COMPLETED' || s === 'RECEIVED' || s === 'PARTIALLY_RECEIVED';
  };
  const isPreparingOrTransitStatus = (status: string) => {
    const s = String(status || '').toUpperCase();
    return s === 'PREPARING' || s === 'DISPATCHED' || s === 'IN_TRANSIT' || s === 'DELIVERED';
  };
  const isConfirmedStatus = (status: string) => {
    const s = String(status || '').toUpperCase();
    return s === 'CONFIRMED' || s === 'ACCEPTED';
  };

  const counts = useMemo(
    () => ({
      NEW: orders.filter((o) => String(o.status).toUpperCase() === 'NEW').length,
      CONFIRMED: orders.filter((o) => isConfirmedStatus(o.status)).length,
      PREPARING: orders.filter((o) => isPreparingOrTransitStatus(o.status)).length,
      COMPLETED: orders.filter((o) => isCompletedStatus(o.status)).length,
    }),
    [orders]
  );

  const visibleOrders = useMemo(() => {
    if (tab === 'PREPARING') return orders.filter((o) => isPreparingOrTransitStatus(o.status));
    if (tab === 'CONFIRMED') return orders.filter((o) => isConfirmedStatus(o.status));
    if (tab === 'COMPLETED') return orders.filter((o) => isCompletedStatus(o.status));
    return orders.filter((o) => String(o.status).toUpperCase() === tab);
  }, [orders, tab]);

  return (
    <BurgundyCanvas>
      <TopBar title="Purchase Orders" avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Incoming manufacturer orders</Text>
        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'NEW', label: 'New', badge: counts.NEW },
            { key: 'CONFIRMED', label: 'Confirmed', badge: counts.CONFIRMED },
            { key: 'PREPARING', label: 'Preparing', badge: counts.PREPARING },
            { key: 'COMPLETED', label: 'Completed', badge: counts.COMPLETED },
          ]}
        />

        {visibleOrders.length === 0 ? (
          <EmptyState
            icon="clipboard-outline"
            title="No orders in this stage"
            description="Orders will appear here as manufacturers issue new POs or you advance dispatch."
          />
        ) : (
          visibleOrders.map((po) => {
            const tone =
              isCompletedStatus(po.status)
                ? 'green'
                : String(po.status).toUpperCase() === 'NEW'
                ? 'amber'
                : 'blue';
            return (
              <Pressable
                key={po.id}
                onPress={() => router.push(`/supplier/order/${po.id}` as any)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <FrostedBackdrop />
                <View style={styles.topRow}>
                  <Text style={styles.poId}>{po.id}</Text>
                  <StatusBadge label={po.status} tone={tone} />
                </View>

                <View style={styles.bodyRow}>
                  <Image source={{ uri: po.image }} style={styles.img} contentFit="cover" />
                  <View style={styles.info}>
                    <Text style={styles.buyer}>{po.manufacturerName}</Text>
                    <Text style={styles.item}>
                      {formatWeight(po.quantityKg)} · {po.ingredientName}
                    </Text>
                    <Text style={styles.meta}>Lot {po.lotId} · Deliver by {po.deliveryBy}</Text>
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <Text style={styles.valueLabel}>PO Value</Text>
                  <Text style={styles.valueText}>{formatINR(po.totalValue)}</Text>
                </View>
              </Pressable>
            );
          })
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
    paddingBottom: 116,
  },
  heading: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: Burgundy.cream,
    marginTop: 14,
    marginBottom: 10,
    backgroundColor: 'rgba(255, 253, 247, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(184, 138, 86, 0.28)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    overflow: 'hidden',
  },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 10,
    ...WebGlassStyle.card(Radii.lg),
  },
  pressed: { opacity: 0.9 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  poId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  bodyRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 52, height: 52, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  info: { flex: 1, gap: 2 },
  buyer: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  item: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
    paddingTop: 10,
  },
  valueLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  valueText: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.goldLight },
});
