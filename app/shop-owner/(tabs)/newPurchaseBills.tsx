import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function ShopOwnerPurchaseBillsScreen() {
  const outletOrders = useAppStore((s) => s.outletOrders || []);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <BurgundyCanvas>
      <TopBar title="Purchase Bills & Invoices" showBack avatarText="PB" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {outletOrders.length === 0 ? (
          <View style={styles.emptyCard}>
            <FrostedBackdrop />
            <Ionicons name="receipt-outline" size={38} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No purchase bills yet</Text>
            <Text style={styles.emptySub}>Confirmed retail pickle orders generate verified purchase bills automatically.</Text>
          </View>
        ) : (
          outletOrders.map((ord) => (
            <View key={ord.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.cardId}>Bill #{ord.id} · {ord.productName}</Text>
                <StatusBadge label={ord.paymentStatus} tone={ord.paymentStatus === 'Paid' ? 'green' : 'amber'} />
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Packet Size / Count:</Text>
                <Text style={styles.metaVal}>{ord.packetSize} × {ord.packetCount} packets</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Grand Total:</Text>
                <Text style={[styles.metaVal, { color: Burgundy.goldLight }]}>{formatINR(ord.grandTotalInr)}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Order Status:</Text>
                <Text style={styles.metaVal}>{ord.status}</Text>
              </View>

              <View style={styles.btnRow}>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Download Tax Bill"
                    variant="secondary"
                    compact
                    leftIcon={<Ionicons name="download-outline" size={15} color={Burgundy.cream} />}
                    onPress={() => showToast(`Downloaded tax bill for order ${ord.id}`)}
                  />
                </View>
              </View>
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
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardId: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
});
