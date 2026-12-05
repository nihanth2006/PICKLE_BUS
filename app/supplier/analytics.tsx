import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FilterChips } from '@/components/common/FilterChips';
import { MiniBarChart } from '@/components/charts/MiniBarChart';
import { SectionTitle } from '@/components/common/SectionTitle';

const REVENUE_DATA = [
  { label: 'Jan', value: 2.4 },
  { label: 'Feb', value: 2.9 },
  { label: 'Mar', value: 3.4 },
  { label: 'Apr', value: 4.1 },
  { label: 'May', value: 4.3 },
  { label: 'Jun', value: 4.82, highlighted: true },
];

export default function SupplierAnalyticsScreen() {
  const [period, setPeriod] = useState('6 months');

  return (
    <View style={styles.root}>
      <TopBar title="Business Analytics" showBack avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={{ marginTop: 12 }}>
          <FilterChips
            options={['This month', '3 months', '6 months']}
            selected={period}
            onSelect={setPeriod}
          />
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.kicker}>RECORDED REVENUE · {period.toUpperCase()}</Text>
          <Text style={styles.heroVal}>₹18.46L</Text>
          <Text style={styles.heroSub}>↑ 18.4% vs prior period · 62 fulfilled POs</Text>
          <MiniBarChart data={REVENUE_DATA} />
        </View>

        <View style={styles.kpiGrid}>
          {[
            ['AVG ORDER VALUE', '₹48,900', 'Across 14 buyers'],
            ['ON-TIME DISPATCH', '94.2%', 'Chittoor cluster'],
            ['QA ACCEPTANCE', '98.6%', 'Lot verified'],
            ['QUOTE CONVERSION', '68%', '19 of 28 RFQs won'],
          ].map(([k, v, sub]) => (
            <View key={k} style={styles.kpiCard}>
              <Text style={styles.kpiKicker}>{k}</Text>
              <Text style={styles.kpiVal}>{v}</Text>
              <Text style={styles.kpiSub}>{sub}</Text>
            </View>
          ))}
        </View>

        <SectionTitle title="Ingredient demand ranking" />
        <View style={styles.rankCard}>
          {[
            { name: 'Raw Mango (Totapuri)', qty: '8,400 kg', share: 88 },
            { name: 'Seedless Lemon', qty: '4,250 kg', share: 64 },
            { name: 'Guntur Green Chilli', qty: '2,180 kg', share: 48 },
            { name: 'Cold-pressed Groundnut Oil', qty: '1,620 L', share: 36 },
          ].map((row) => (
            <View key={row.name} style={styles.rankRow}>
              <View style={styles.rankTop}>
                <Text style={styles.rankName}>{row.name}</Text>
                <Text style={styles.rankQty}>{row.qty}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${row.share}%` }]} />
              </View>
            </View>
          ))}
        </View>

        <Text style={styles.disclaimer}>
          Based on recorded FPO dispatch logs and settled purchase orders in this workspace. Figures exclude seasonal projections.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  heroCard: {
    marginTop: 10,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  heroVal: { fontFamily: Fonts.serif, fontSize: 32, color: Colors.white, marginTop: 4 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.mintText, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 3,
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted, letterSpacing: 0.6 },
  kpiVal: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  rankCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 14,
  },
  rankRow: { gap: 6 },
  rankTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rankName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  rankQty: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.primaryGreen },
  track: { height: 7, borderRadius: 4, backgroundColor: Colors.creamDark, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryGreen, borderRadius: 4 },
  disclaimer: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Colors.muted,
    lineHeight: 16,
    marginTop: 14,
  },
});
