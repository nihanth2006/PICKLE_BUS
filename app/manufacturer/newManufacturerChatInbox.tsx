import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newOpenRequestService, OpenRequestRecord } from '@/services/newOpenRequestService';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function NewManufacturerChatInboxScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const [requests, setRequests] = useState<OpenRequestRecord[]>([]);
  const [responsesMap, setResponsesMap] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    const reqs = await newOpenRequestService.getMyRequests(customerUser?.id || 'all', {
      userId: manufacturerProfile?.id || customerUser?.id,
      companyName: manufacturerProfile?.companyName,
      fullName:
        manufacturerProfile?.contactPersonName ||
        manufacturerProfile?.fullName ||
        customerUser?.fullName,
    });
    setRequests(reqs);

    const map: Record<string, any[]> = {};
    for (const r of reqs) {
      const resps = await newOpenRequestService.getResponsesForRequest(r.id);
      map[r.id] = resps;
    }
    setResponsesMap(map);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [customerUser?.id, manufacturerProfile?.companyName]);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Manufacturer Business Chat & Inquiries" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>VENDOR NEGOTIATION INBOX</Text>
          <Text style={styles.heroTitle}>Supplier Responses & Chats</Text>
          <Text style={styles.heroSub}>
            Review quotations submitted by suppliers for your open ingredient requirements and initiate direct 1-to-1 negotiations.
          </Text>
        </View>

        <SectionTitle title={`Your Open Requests & Vendor Inquiries (${requests.length})`} />

        {loading ? (
          <View style={styles.centerBox}>
            <Text style={styles.loadingText}>Loading supplier quotation responses...</Text>
          </View>
        ) : requests.length === 0 ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="chatbubbles-outline" size={38} color={Burgundy.goldLight} />
            <Text style={styles.emptyTitle}>No Open Requests Yet</Text>
            <Text style={styles.emptySub}>
              Publish open requirements from the Open Requests module to receive vendor quotations.
            </Text>
            <Button
              title="Create Open Request"
              compact
              onPress={() => router.push('/manufacturer/newCreateOpenRequest')}
            />
          </View>
        ) : (
          <View style={styles.list}>
            {requests.map((req) => {
              const resps = responsesMap[req.id] || [];
              return (
                <View key={req.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />

                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.catBadge}>{req.ingredientCategory}</Text>
                      <Text style={styles.ingTitle}>{req.ingredientName}</Text>
                    </View>
                    <StatusBadge label={`${resps.length} Responses`} tone={resps.length > 0 ? 'green' : 'amber'} />
                  </View>

                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>Required: {req.requiredQuantity} {req.unit}</Text>
                    <Text style={styles.metaText}>Delivery: {req.deliveryLocation}</Text>
                  </View>

                  <View style={styles.respBox}>
                    <Text style={styles.respTitle}>Supplier Quotations ({resps.length}):</Text>
                    {resps.length === 0 ? (
                      <Text style={styles.noRespText}>Awaiting supplier quotations and responses.</Text>
                    ) : (
                      resps.map((resp, idx) => (
                        <View key={resp.id || idx} style={styles.respItem}>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={styles.vendorName}>Vendor Partner ({resp.supplier_user_id.substring(0, 8)})</Text>
                            <Text style={styles.respMsg}>{resp.supplier_message}</Text>
                            <Text style={styles.respPrice}>
                              Offered: {resp.offered_quantity} {req.unit} · {resp.offered_price ? formatINR(resp.offered_price) + '/' + req.unit : 'Custom pricing'}
                            </Text>
                          </View>
                          <Button
                            title="Chat"
                            compact
                            onPress={() =>
                              router.push({
                                pathname: '/manufacturer/newManufacturerChatConversation',
                                params: { requestId: req.id, supplierId: resp.supplier_user_id },
                              })
                            }
                          />
                        </View>
                      ))
                    )}
                  </View>
                </View>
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
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17, marginTop: 2 },
  centerBox: { padding: 32, alignItems: 'center' },
  loadingText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  emptyCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 4 },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center', marginBottom: 6 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  catBadge: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.6 },
  ingTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 2 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Burgundy.glassBorder },
  metaText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  respBox: { backgroundColor: Burgundy.glassDark, borderRadius: Radii.md, padding: 10, gap: 8, borderWidth: 1, borderColor: Burgundy.glassBorder },
  respTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  noRespText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, fontStyle: 'italic' },
  respItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    marginBottom: 6,
  },
  vendorName: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  respMsg: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  respPrice: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
});
