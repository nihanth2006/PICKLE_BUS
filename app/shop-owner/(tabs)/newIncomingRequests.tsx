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

export default function ShopOwnerIncomingRequestsScreen() {
  const outletRequests = useAppStore((s) => s.outletRequests || []);
  const respondOutletRequest = useAppStore((s) => s.respondOutletRequest);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <BurgundyCanvas>
      <TopBar title="Manufacturer Offers & Requests" showBack avatarText="OR" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {outletRequests.length === 0 ? (
          <View style={styles.emptyCard}>
            <FrostedBackdrop />
            <Ionicons name="notifications-off-outline" size={38} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No incoming offers yet</Text>
            <Text style={styles.emptySub}>Manufacturer outlet offers and request responses will appear here.</Text>
          </View>
        ) : (
          outletRequests.map((req) => {
            const isRevised = req.status === 'REVISED_OFFER_SENT';
            const displayCount = req.revisedPacketCount ?? req.packetCount;
            const displayPrice = req.revisedPricePerPacket ?? Math.round(req.estimatedAmountInr / req.packetCount);
            const displayTotal = displayCount * displayPrice;

            return (
              <View key={req.id} style={styles.card}>
                <FrostedBackdrop />
                <View style={styles.cardTop}>
                  <Text style={styles.cardId}>{req.id} · {req.productName}</Text>
                  <StatusBadge
                    label={req.status}
                    tone={req.status === 'ACCEPTED' ? 'green' : req.status === 'REJECTED' ? 'red' : 'amber'}
                  />
                </View>

                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Packet Size:</Text>
                  <Text style={styles.metaVal}>{req.packetSize}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Quantity:</Text>
                  <Text style={styles.metaVal}>{displayCount} packets {isRevised ? '(Revised)' : ''}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Price per packet:</Text>
                  <Text style={styles.metaVal}>{formatINR(displayPrice)}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Total Amount:</Text>
                  <Text style={[styles.metaVal, { color: Burgundy.goldLight }]}>{formatINR(displayTotal)}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Preferred Delivery Date:</Text>
                  <Text style={styles.metaVal}>{req.preferredDeliveryDate}</Text>
                </View>

                {req.status === 'NEW' || req.status === 'REVISED_OFFER_SENT' ? (
                  <View style={styles.actionsRow}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Accept Offer"
                        compact
                        onPress={() => {
                          respondOutletRequest(req.id, 'ACCEPTED');
                          showToast('Offer accepted and order confirmed');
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
                          showToast('Offer rejected');
                        }}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })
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
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
});
