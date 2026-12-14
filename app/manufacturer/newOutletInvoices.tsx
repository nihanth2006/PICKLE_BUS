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

export default function ManufacturerOutletInvoicesScreen() {
  const outletOrders = useAppStore((s) => s.outletOrders || []);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <BurgundyCanvas>
      <TopBar title="Outlet Invoices & Payments" showBack avatarText="OIP" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {outletOrders.length === 0 ? (
          <View style={styles.emptyCard}>
            <FrostedBackdrop />
            <Ionicons name="receipt-outline" size={38} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No outlet invoices</Text>
            <Text style={styles.emptySub}>Verified purchase bills and payment status for retail outlet orders appear here.</Text>
          </View>
        ) : (
          outletOrders.map((ord) => (
            <View key={ord.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.cardId}>Bill #{ord.id} · {ord.shopName}</Text>
                <StatusBadge label={ord.paymentStatus} tone={ord.paymentStatus === 'Paid' ? 'green' : 'amber'} />
              </View>

              <Text style={styles.productTitle}>{ord.productName} ({ord.packetSize} × {ord.packetCount})</Text>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Grand Total:</Text>
                <Text style={[styles.metaVal, { color: Burgundy.goldLight }]}>{formatINR(ord.grandTotalInr)}</Text>
              </View>

              <Button
                title="Verify & Mark Paid"
                variant="secondary"
                compact
                onPress={() => showToast(`Payment verified and marked as Paid for bill ${ord.id}`)}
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
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardId: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  productTitle: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
});
