import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerOutletDispatchScreen() {
  const outletOrders = useAppStore((s) => s.outletOrders || []);
  const updateOutletOrderStatus = useAppStore((s) => s.updateOutletOrderStatus);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <BurgundyCanvas>
      <TopBar title="Packing & Dispatch" showBack avatarText="PD" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {outletOrders.length === 0 ? (
          <View style={styles.emptyCard}>
            <FrostedBackdrop />
            <Ionicons name="car-outline" size={38} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No orders ready for dispatch</Text>
            <Text style={styles.emptySub}>Confirmed outlet orders appear here for packing and vehicle assignment.</Text>
          </View>
        ) : (
          outletOrders.map((ord) => (
            <View key={ord.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.cardId}>Order #{ord.id} · {ord.shopName}</Text>
                <StatusBadge label={ord.status} tone="blue" />
              </View>

              <Text style={styles.productTitle}>{ord.productName} ({ord.packetCount} packets)</Text>
              <Text style={styles.metaText}>Delivery Partner: Apex Logistics · Vehicle: AP 09 TX 4482</Text>

              <Button
                title="Mark Dispatched"
                compact
                onPress={() => {
                  updateOutletOrderStatus(ord.id, 'Dispatched');
                  showToast(`Dispatch recorded for order ${ord.id}`);
                }}
                style={{ marginTop: 8 }}
              />
            </View>
          ))
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 100, gap: 12 },
  emptyCard: {
    marginTop: 20,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 32,
    alignItems: 'center',
    gap: 8,
    ...WebGlassStyle.card(20),
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center' },
  card: {
    marginTop: 10,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardId: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  productTitle: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  metaText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
});
