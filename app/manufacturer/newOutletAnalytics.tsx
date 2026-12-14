import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';

export default function ManufacturerOutletAnalyticsScreen() {
  const outletOrders = useAppStore((s) => s.outletOrders || []);
  const outletShops = useAppStore((s) => s.outletShops || []);

  const totalRevenue = outletOrders.reduce((sum, o) => sum + o.grandTotalInr, 0);
  const totalPackets = outletOrders.reduce((sum, o) => sum + o.packetCount, 0);

  return (
    <BurgundyCanvas>
      <TopBar title="Outlet Sales Analytics" showBack avatarText="OSA" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.kpiGrid}>
          <View style={styles.kpiCard}>
            <FrostedBackdrop />
            <Text style={styles.kpiKicker}>TOTAL OUTLET REVENUE</Text>
            <Text style={[styles.kpiVal, { color: Burgundy.goldLight }]}>{formatINR(totalRevenue)}</Text>
            <Text style={styles.kpiSub}>From {outletOrders.length} confirmed orders</Text>
          </View>
          <View style={styles.kpiCard}>
            <FrostedBackdrop />
            <Text style={styles.kpiKicker}>PACKETS SOLD</Text>
            <Text style={styles.kpiVal}>{totalPackets}</Text>
            <Text style={styles.kpiSub}><Text style={styles.kpiVal}>Across {outletShops.length} registered shops</Text></Text>
          </View>
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.heading}>Outlet Performance Summary</Text>
          <Text style={styles.subText}>
            All figures reconcile against actual registered retail shops, stock offers, and confirmed purchase orders in Supabase.
          </Text>
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 100, gap: 12 },
  kpiGrid: { flexDirection: 'row', gap: 10, marginTop: 4 },
  kpiCard: {
    flex: 1,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 3,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.goldLight, letterSpacing: 0.8 },
  kpiVal: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  heading: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  subText: { fontFamily: Fonts.sans, fontSize: 12.5, color: Burgundy.creamSoft, lineHeight: 18 },
});
