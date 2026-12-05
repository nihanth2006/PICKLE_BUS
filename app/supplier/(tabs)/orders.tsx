import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierOrdersScreen() {
  const router = useRouter();
  const orders = useAppStore((s) => s.supplierOrders);
  const [tab, setTab] = useState('NEW');

  const counts = useMemo(
    () => ({
      NEW: orders.filter((o) => o.status === 'NEW').length,
      CONFIRMED: orders.filter((o) => o.status === 'CONFIRMED').length,
      PREPARING: orders.filter((o) => o.status === 'PREPARING' || o.status === 'DISPATCHED').length,
      COMPLETED: orders.filter((o) => o.status === 'COMPLETED').length,
    }),
    [orders]
  );

  const visibleOrders = useMemo(() => {
    if (tab === 'PREPARING') {
      return orders.filter((o) => o.status === 'PREPARING' || o.status === 'DISPATCHED');
    }
    return orders.filter((o) => o.status === tab);
  }, [orders, tab]);

  return (
    <View style={styles.root}>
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
              po.status === 'COMPLETED'
                ? 'green'
                : po.status === 'NEW'
                ? 'amber'
                : 'blue';
            return (
              <Pressable
                key={po.id}
                onPress={() => router.push(`/supplier/order/${po.id}` as any)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 30 },
  heading: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.ink, marginTop: 14, marginBottom: 8 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 10,
  },
  pressed: { opacity: 0.9 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  poId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.primaryGreen },
  bodyRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 52, height: 52, borderRadius: Radii.md, backgroundColor: Colors.creamDark },
  info: { flex: 1, gap: 2 },
  buyer: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
  item: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.darkGreen },
  meta: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.line,
    paddingTop: 10,
  },
  valueLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  valueText: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink },
});
