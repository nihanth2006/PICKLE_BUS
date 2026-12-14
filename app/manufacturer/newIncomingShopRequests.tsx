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

export default function ManufacturerIncomingShopRequestsScreen() {
  const outletRequests = useAppStore((s) => s.outletRequests || []);
  const respondOutletRequest = useAppStore((s) => s.respondOutletRequest);
  const convertOutletRequestToOrder = useAppStore((s) => s.convertOutletRequestToOrder);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <BurgundyCanvas>
      <TopBar title="Incoming Shop Requests" showBack avatarText="ISR" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {outletRequests.length === 0 ? (
          <View style={styles.emptyCard}>
            <FrostedBackdrop />
            <Ionicons name="mail-unread-outline" size={38} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No incoming shop requests</Text>
            <Text style={styles.emptySub}>Retail store requests for pickle stock will appear here instantly.</Text>
          </View>
        ) : (
          outletRequests.map((req) => (
            <View key={req.id} style={styles.card}>
              <FrostedBackdrop />
              <View style={styles.cardTop}>
                <Text style={styles.cardId}>{req.shopName} · {req.productName}</Text>
                <StatusBadge label={req.status} tone={req.status === 'CONVERTED_TO_ORDER' ? 'green' : 'amber'} />
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Owner & Mobile:</Text>
                <Text style={styles.metaVal}>{req.ownerName}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Requested Size & Qty:</Text>
                <Text style={styles.metaVal}>{req.packetSize} × {req.packetCount} packets</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Estimated Amount:</Text>
                <Text style={[styles.metaVal, { color: Burgundy.goldLight }]}>{formatINR(req.estimatedAmountInr)}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Preferred Delivery:</Text>
                <Text style={styles.metaVal}>{req.preferredDeliveryDate}</Text>
              </View>

              {req.status === 'NEW' ? (
                <View style={styles.btnRow}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Accept & Confirm Order"
                      compact
                      onPress={() => {
                        convertOutletRequestToOrder(req.id);
                        showToast(`Order confirmed for ${req.shopName}`);
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Reject"
                      variant="secondary"
                      compact
                      onPress={() => {
                        respondOutletRequest(req.id, 'REJECTED');
                        showToast('Request rejected');
                      }}
                    />
                  </View>
                </View>
              ) : null}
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
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
});
