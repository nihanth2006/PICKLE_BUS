import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FilterChips } from '@/components/common/FilterChips';
import { MiniBarChart } from '@/components/charts/MiniBarChart';
import { SectionTitle } from '@/components/common/SectionTitle';

const PROFIT_DATA = [
  { label: 'Jan', value: 1.85 },
  { label: 'Feb', value: 2.05 },
  { label: 'Mar', value: 2.22 },
  { label: 'Apr', value: 2.48 },
  { label: 'May', value: 2.61 },
  { label: 'Jun', value: 2.84, highlighted: true },
];

export default function ManufacturerAnalyticsScreen() {
  const [range, setRange] = useState('6 months');

  return (
    <View style={styles.root}>
      <TopBar title="Business Intelligence" avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={{ marginTop: 12 }}>
          <FilterChips
            options={['This month', 'Quarter', '6 months']}
            selected={range}
            onSelect={setRange}
          />
        </View>

        <View style={styles.heroCard}>
          <Text style={styles.kicker}>MONTHLY GROSS PROFIT · JUNE</Text>
          <Text style={styles.heroVal}>₹2.84L</Text>
          <Text style={styles.heroSub}>31.4% gross margin · Based on completed batches</Text>
          <MiniBarChart data={PROFIT_DATA} />
        </View>

        <View style={styles.grid}>
          {[
            ['GROSS MARGIN', '31.4%', '+1.8% vs May'],
            ['BATCH YIELD', '93.2%', 'Target >= 92%'],
            ['COMPLAINT RATE', '1.8%', '12 open across SKUs'],
            ['ON-TIME SUPPLY', '91.0%', '3 active FPOs'],
          ].map(([k, v, sub]) => (
            <View key={k} style={styles.kpiCard}>
              <Text style={styles.kpiKicker}>{k}</Text>
              <Text style={styles.kpiVal}>{v}</Text>
              <Text style={styles.kpiSub}>{sub}</Text>
            </View>
          ))}
        </View>

        <SectionTitle title="SKU margin & volume" />
        <View style={styles.card}>
          {[
            { name: 'Andhra Avakaya (500 g)', margin: '34.2% margin', share: 86 },
            { name: 'Gongura Pickle (250 g)', margin: '36.8% margin', share: 78 },
            { name: 'Classic Lemon (500 g)', margin: '28.5% margin', share: 64 },
            { name: 'Green Chilli (250 g)', margin: '26.1% margin', share: 52 },
          ].map((sku) => (
            <View key={sku.name} style={styles.barRow}>
              <View style={styles.barTop}>
                <Text style={styles.barTitle}>{sku.name}</Text>
                <Text style={styles.barVal}>{sku.margin}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${sku.share}%` }]} />
              </View>
            </View>
          ))}
        </View>

        <View style={styles.forecastCard}>
          <View style={styles.forecastHead}>
            <Ionicons name="trending-up" size={18} color={Colors.turmericText} />
            <Text style={styles.forecastTitle}>Seasonal demand outlook</Text>
          </View>
          <Text style={styles.forecastBody}>
            Avakaya Mango and Gongura demand typically rises +22% in June–July monsoon stocking across Telangana & Andhra retail partners.
          </Text>
          <Text style={styles.disclaimer}>
            Demo forecast estimate based on prior seasonal sales. Review procurement buffers before issuing supplier POs.
          </Text>
        </View>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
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
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 13,
  },
  barRow: { gap: 5 },
  barTop: { flexDirection: 'row', justifyContent: 'space-between' },
  barTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  barVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.primaryGreen },
  track: { height: 7, borderRadius: 4, backgroundColor: Colors.creamDark, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Colors.primaryGreen, borderRadius: 4 },
  forecastCard: {
    marginTop: 14,
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: '#EAD5A1',
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
  },
  forecastHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  forecastTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.turmericText },
  forecastBody: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Colors.ink },
  disclaimer: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.muted, lineHeight: 15 },
});
