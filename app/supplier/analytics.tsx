import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { FilterChips } from '@/components/common/FilterChips';
import { MiniBarChart } from '@/components/charts/MiniBarChart';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useTranslation } from '@/lib/i18n';

const REVENUE_DATA = [
  { label: 'Jan', value: 2.4 },
  { label: 'Feb', value: 2.9 },
  { label: 'Mar', value: 3.4 },
  { label: 'Apr', value: 4.1 },
  { label: 'May', value: 4.3 },
  { label: 'Jun', value: 4.82, highlighted: true },
];

export default function SupplierAnalyticsScreen() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState('6 months');

  const getPeriodLabel = (opt: string) =>
    opt === 'This month'
      ? t('supplier.analytics.periodThisMonth')
      : opt === '3 months'
      ? t('supplier.analytics.period3Months')
      : t('supplier.analytics.period6Months');

  return (
    <BurgundyCanvas>
      <View style={styles.root}>
        <TopBar title={t('supplier.screens.analytics')} showBack avatarText="GS" />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={{ marginTop: 12 }}>
          <FilterChips
            options={['This month', '3 months', '6 months']}
            selected={period}
            onSelect={setPeriod}
            getLabel={getPeriodLabel}
          />
        </View>

        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <Text style={styles.kicker}>
            {t('supplier.analytics.revenueKicker', {
              period: getPeriodLabel(period).toUpperCase(),
            })}
          </Text>
          <Text style={styles.heroVal}>₹18.46L</Text>
          <Text style={styles.heroSub}>{t('supplier.analytics.revenueSub')}</Text>
          <MiniBarChart data={REVENUE_DATA} />
        </View>

        <View style={styles.kpiGrid}>
          {[
            [t('supplier.analytics.kpiAvgOrder'), '₹48,900', t('supplier.analytics.kpiAvgOrderSub')],
            [t('supplier.analytics.kpiOnTime'), '94.2%', t('supplier.analytics.kpiOnTimeSub')],
            [t('supplier.analytics.kpiQaAccept'), '98.6%', t('supplier.analytics.kpiQaAcceptSub')],
            [t('supplier.analytics.kpiConversion'), '68%', t('supplier.analytics.kpiConversionSub')],
          ].map(([k, v, sub]) => (
            <View key={k} style={styles.kpiCard}>
              <FrostedBackdrop intensity={20} />
              <Text style={styles.kpiKicker}>{k}</Text>
              <Text style={styles.kpiVal}>{v}</Text>
              <Text style={styles.kpiSub}>{sub}</Text>
            </View>
          ))}
        </View>

        <SectionTitle title={t('supplier.analytics.demandRankingHeading')} />
        <View style={styles.rankCard}>
          <FrostedBackdrop intensity={22} />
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

        <Text style={styles.disclaimer}>{t('supplier.analytics.disclaimer')}</Text>
        </ScrollView>
      </View>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 32,
  },
  heroCard: {
    marginTop: 10,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroVal: { fontFamily: Fonts.serif, fontSize: 32, color: Burgundy.cream, marginTop: 4 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, marginTop: 2 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 3,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.6 },
  kpiVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.goldLight },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  rankCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 14,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  rankRow: { gap: 6 },
  rankTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rankName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  rankQty: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  track: { height: 7, borderRadius: 4, backgroundColor: Burgundy.glassDark, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Burgundy.gold, borderRadius: 4 },
  disclaimer: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.creamMuted,
    lineHeight: 16,
    marginTop: 14,
  },
});
