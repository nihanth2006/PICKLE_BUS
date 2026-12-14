import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { newOpenRequestService } from '@/services/newOpenRequestService';
import { useAppStore } from '@/store/useAppStore';

export default function NewOpenRequestDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const requestId = params.id as string;
  const showToast = useAppStore((s) => s.showToast);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);

  const [request, setRequest] = useState<any>(null);
  const [responses, setResponses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!requestId) return;
    newOpenRequestService.getAllPublishedRequests().then((list) => {
      const found = list.find((r) => r.id === requestId);
      setRequest(found);
    });
    newOpenRequestService.getResponsesForRequest(requestId).then((resList) => {
      setResponses(resList);
      setLoading(false);
    });
  }, [requestId]);

  const handleOpenChat = (supplierUserId: string) => {
    setActiveConversation('conv-1');
    router.push('/shared/chat');
  };

  const handleCancel = async () => {
    await newOpenRequestService.updateRequestStatus(requestId, 'cancelled');
    showToast('Request cancelled.');
    router.back();
  };

  const handleFulfill = async () => {
    await newOpenRequestService.updateRequestStatus(requestId, 'fulfilled');
    showToast('Request marked as fulfilled.');
    router.back();
  };

  if (!request) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Request Details" showBack />
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>Request details not found.</Text>
          <Button title="Back" onPress={() => router.back()} />
        </View>
      </BurgundyCanvas>
    );
  }

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={request.ingredient_name} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.rowBetween}>
            <Text style={styles.catText}>{request.ingredient_category}</Text>
            <StatusBadge label={request.status.toUpperCase()} tone="green" />
          </View>
          <Text style={styles.ingName}>{request.ingredient_name}</Text>
          <Text style={styles.qtyText}>
            Required: {request.required_quantity} {request.unit}
          </Text>

          <View style={styles.divider} />

          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Delivery Location:</Text>
            <Text style={styles.metaVal}>{request.delivery_location}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Required Date:</Text>
            <Text style={styles.metaVal}>{request.required_delivery_date}</Text>
          </View>
          {request.quality_grade && (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Quality Grade:</Text>
              <Text style={styles.metaVal}>{request.quality_grade}</Text>
            </View>
          )}
          {request.specifications && (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Specifications:</Text>
              <Text style={styles.metaVal}>{request.specifications}</Text>
            </View>
          )}

          <View style={styles.actionRow}>
            <View style={{ flex: 1 }}>
              <Button title="Mark Fulfilled" compact onPress={handleFulfill} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Cancel Request" compact variant="secondary" onPress={handleCancel} />
            </View>
          </View>
        </View>

        <SectionTitle title={`Supplier Responses (${responses.length})`} />
        {responses.length === 0 ? (
          <View style={[styles.card, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.noRespText}>No supplier responses yet. Eligible FPOs will appear here when they respond.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {responses.map((resp) => (
              <View key={resp.id} style={[styles.respCard, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                <View style={styles.rowBetween}>
                  <Text style={styles.supplierTitle}>Supplier Partner</Text>
                  <StatusBadge label={resp.status.toUpperCase()} tone="amber" />
                </View>
                <Text style={styles.msgText}>"{resp.supplier_message}"</Text>
                {resp.offered_quantity && (
                  <Text style={styles.offerText}>Offered: {resp.offered_quantity} units @ ₹{resp.offered_price ?? 'N/A'}</Text>
                )}
                <Button
                  title="Open Business Chat"
                  compact
                  onPress={() => handleOpenChat(resp.supplier_user_id)}
                />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  centerBox: { padding: 32, alignItems: 'center', gap: 12 },
  errorText: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catText: { fontFamily: Fonts.sansBold, fontSize: 10, color: BrandPalette.blue, letterSpacing: 0.8 },
  ingName: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.textDark },
  qtyText: { fontFamily: Fonts.sansBold, fontSize: 15, color: BrandPalette.emeraldDark },
  divider: { height: 1, backgroundColor: BrandPalette.border, marginVertical: 6 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  metaVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, textAlign: 'right', flex: 1, marginLeft: 12 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  noRespText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, textAlign: 'center', padding: 10 },
  list: { gap: 10 },
  respCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  supplierTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.blue },
  msgText: { fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textDark, fontStyle: 'italic' },
  offerText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.emeraldDark },
});
