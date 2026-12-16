import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { formatINR, formatWeight } from '@/utils/format';
import { newPurchaseOrderLifecycleService, PoLifecycleDetails } from '@/services/newPurchaseOrderLifecycleService';

export default function NewPurchaseOrderDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const poId = typeof params.poId === 'string' ? params.poId : typeof params.id === 'string' ? params.id : '';

  const [lifecycle, setLifecycle] = useState<PoLifecycleDetails | null>(null);
  const [loading, setLoading] = useState(true);

  const loadLifecycle = async () => {
    if (!poId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const data = await newPurchaseOrderLifecycleService.getPoLifecycle(poId);
    setLifecycle(data);
    setLoading(false);
  };

  useEffect(() => {
    loadLifecycle();
  }, [poId]);

  if (!poId) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Purchase Order Details" showBack />
        <EmptyState
          icon="alert-circle-outline"
          title="Purchase Order ID missing"
          description="Please select a valid purchase order from the list."
          actionLabel="View Purchase Orders"
          onAction={() => router.push('/manufacturer/newPurchaseOrders')}
        />
      </BurgundyCanvas>
    );
  }

  if (loading) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Purchase Order Details" showBack />
        <View style={styles.loadingBox}>
          <Text style={styles.loadingText}>Loading purchase order lifecycle...</Text>
        </View>
      </BurgundyCanvas>
    );
  }

  if (!lifecycle) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Purchase Order Details" showBack />
        <EmptyState
          icon="document-text-outline"
          title="Purchase Order not found"
          description={`Could not find order #${poId} in Supabase records.`}
          actionLabel="Back to Purchase Orders"
          onAction={() => router.push('/manufacturer/newPurchaseOrders')}
        />
      </BurgundyCanvas>
    );
  }

  const { po, stages, requirement } = lifecycle;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={`PO #${po.id} Lifecycle`} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.summaryCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.sumTop}>
            <View>
              <Text style={styles.sumKicker}>PURCHASE ORDER & LIFECYCLE</Text>
              <Text style={styles.sumTitle}>#{po.id}</Text>
            </View>
            <StatusBadge label={po.status} tone="green" />
          </View>

          <View style={styles.grid2Col}>
            <View style={styles.sumItem}>
              <Text style={styles.sumLabel}>Supplier</Text>
              <Text style={styles.sumVal}>{po.fpoName || 'Rythu Seva'}</Text>
            </View>
            <View style={styles.sumItem}>
              <Text style={styles.sumLabel}>Manufacturer</Text>
              <Text style={styles.sumVal}>{po.manufacturerName || 'Hemavathi Stores'}</Text>
            </View>
            <View style={styles.sumItem}>
              <Text style={styles.sumLabel}>Product & Grade</Text>
              <Text style={styles.sumVal}>{po.ingredientName} ({po.grade})</Text>
            </View>
            <View style={styles.sumItem}>
              <Text style={styles.sumLabel}>Ordered Quantity</Text>
              <Text style={styles.sumVal}>{formatWeight(po.quantityKg)}</Text>
            </View>
            <View style={styles.sumItem}>
              <Text style={styles.sumLabel}>Total Value</Text>
              <Text style={styles.sumValGold}>{formatINR(po.totalValue)}</Text>
            </View>
            <View style={styles.sumItem}>
              <Text style={styles.sumLabel}>Expected Delivery</Text>
              <Text style={styles.sumVal}>{po.deliveryBy}</Text>
            </View>
          </View>

          <View style={styles.addressBox}>
            <Text style={styles.sumLabel}>Delivery Location</Text>
            <Text style={styles.addressText}>{po.address}</Text>
            {requirement?.id ? (
              <Text style={styles.reqRef}>Linked Requirement: REQ #{requirement.id.slice(0, 8).toUpperCase()}</Text>
            ) : null}
          </View>

          <Button
            title="Track Live 5-Step Delivery"
            fullWidth
            onPress={() =>
              router.push({
                pathname: '/manufacturer/newDeliveryDetails',
                params: { poId: po.id },
              })
            }
          />
        </View>

        <Text style={styles.sectionHeader}>8-Stage End-to-End Workflow Tracker</Text>

        <View style={styles.stagesList}>
          {stages.map((st, idx) => {
            const tone =
              st.status === 'COMPLETED'
                ? 'green'
                : st.status === 'IN_PROGRESS'
                ? 'amber'
                : 'grey';

            return (
              <View key={st.id} style={[styles.stageCard, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.16} />
                <View style={styles.stageTop}>
                  <Text style={styles.stageTitle}>{st.title}</Text>
                  <StatusBadge label={st.status.replace('_', ' ')} tone={tone} />
                </View>

                <Text style={styles.stageDesc}>{st.description}</Text>

                {st.quantityLabel || st.timestamp || st.referenceId ? (
                  <View style={styles.stageMetaRow}>
                    {st.quantityLabel ? <Text style={styles.metaTag}>{st.quantityLabel}</Text> : null}
                    {st.timestamp ? <Text style={styles.metaDate}>Date: {st.timestamp}</Text> : null}
                    {st.referenceId ? <Text style={styles.metaRef}>Ref: {st.referenceId}</Text> : null}
                  </View>
                ) : null}

                {st.actionRoute ? (
                  <View style={styles.stageActionRow}>
                    <Button
                      title={st.actionLabel || 'Proceed'}
                      compact
                      onPress={() => router.push(st.actionRoute as any)}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110 },
  loadingBox: { padding: 40, alignItems: 'center' },
  loadingText: { fontFamily: Fonts.sans, fontSize: 14, color: Burgundy.creamMuted },
  summaryCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 14,
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 20,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  sumTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sumKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  sumTitle: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream },
  grid2Col: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  sumItem: { width: '48%', gap: 2 },
  sumLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  sumVal: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  sumValGold: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.goldLight },
  addressBox: { borderTopWidth: 1, borderTopColor: 'rgba(255, 224, 190, 0.15)', paddingTop: 10, gap: 2 },
  addressText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  reqRef: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight, marginTop: 4 },
  sectionHeader: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream, marginBottom: 12, marginTop: 4 },
  stagesList: { gap: 12 },
  stageCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  stageTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stageTitle: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream },
  stageDesc: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  stageMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  metaTag: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight },
  metaDate: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  metaRef: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  stageActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 224, 190, 0.15)',
    paddingTop: 10,
    marginTop: 4,
  },
});
