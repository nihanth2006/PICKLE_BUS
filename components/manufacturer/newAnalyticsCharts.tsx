import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { BrandPalette, Fonts, Radii } from '@/constants/theme';
import type {
  ChartBarPoint,
  HistoricalTrendPoint,
  StockMovementSummary,
} from '@/services/newManufacturerAnalyticsEngine';

export function formatKg(value: number, unit = 'kg'): string {
  if (!Number.isFinite(value)) return `0 ${unit}`;
  const formatted =
    Math.abs(value) >= 1000
      ? value.toLocaleString('en-IN', { maximumFractionDigits: 1 })
      : Number.isInteger(value)
      ? String(value)
      : value.toFixed(1);
  return `${formatted} ${unit}`;
}

interface HorizontalBarChartProps {
  title: string;
  subtitle?: string;
  data: ChartBarPoint[];
  primaryColor?: string;
  secondaryColor?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  showSecondary?: boolean;
  emptyText?: string;
}

export function NewHorizontalBarChart({
  title,
  subtitle,
  data,
  primaryColor = BrandPalette.blue,
  secondaryColor = BrandPalette.emerald,
  primaryLabel = 'Primary',
  secondaryLabel = 'Secondary',
  showSecondary = false,
  emptyText = 'No recorded transactions in this period.',
}: HorizontalBarChartProps) {
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.value, showSecondary ? d.secondaryValue ?? 0 : 0))
  );

  return (
    <View style={styles.chartCard}>
      <View style={styles.chartHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.chartTitle}>{title}</Text>
          {subtitle ? <Text style={styles.chartSub}>{subtitle}</Text> : null}
        </View>
        {showSecondary && data.length > 0 ? (
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: primaryColor }]} />
              <Text style={styles.legendText}>{primaryLabel}</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: secondaryColor }]} />
              <Text style={styles.legendText}>{secondaryLabel}</Text>
            </View>
          </View>
        ) : null}
      </View>

      {data.length === 0 ? (
        <Text style={styles.emptyText}>{emptyText}</Text>
      ) : (
        <View style={styles.barsList}>
          {data.map((item) => {
            const pct1 = Math.max(2, Math.min(100, (item.value / maxVal) * 100));
            const pct2 =
              showSecondary && item.secondaryValue !== undefined
                ? Math.max(item.secondaryValue > 0 ? 2 : 0, Math.min(100, (item.secondaryValue / maxVal) * 100))
                : 0;
            const unit = item.unit || 'kg';

            return (
              <View key={item.label} style={styles.barRow}>
                <View style={styles.barLabelRow}>
                  <Text style={styles.barLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={styles.barValue}>
                    {showSecondary && item.secondaryValue !== undefined
                      ? `${formatKg(item.value, unit)} / ${formatKg(item.secondaryValue, unit)}`
                      : formatKg(item.value, unit)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct1}%`, backgroundColor: primaryColor }]} />
                </View>
                {showSecondary && item.secondaryValue !== undefined ? (
                  <View style={[styles.track, { height: 6, marginTop: 3 }]}>
                    <View style={[styles.fill, { width: `${pct2}%`, backgroundColor: secondaryColor }]} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

interface VerticalColumnChartProps {
  title: string;
  subtitle?: string;
  data: ChartBarPoint[];
  barColor?: string;
  emptyText?: string;
}

export function NewVerticalColumnChart({
  title,
  subtitle,
  data,
  barColor = BrandPalette.blue,
  emptyText = 'No monthly records in this period.',
}: VerticalColumnChartProps) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const chartHeight = 128;
  const topPad = 20;
  const bottomPad = 26;
  const usableHeight = chartHeight - topPad - bottomPad;
  const barWidth = 30;
  const gap = 22;
  const svgWidth = Math.max(280, data.length * (barWidth + gap) + 28);

  return (
    <View style={styles.chartCard}>
      <Text style={styles.chartTitle}>{title}</Text>
      {subtitle ? <Text style={styles.chartSub}>{subtitle}</Text> : null}

      {data.length === 0 ? (
        <Text style={styles.emptyText}>{emptyText}</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          <Svg width={svgWidth} height={chartHeight}>
            <Line
              x1={8}
              y1={chartHeight - bottomPad}
              x2={svgWidth - 8}
              y2={chartHeight - bottomPad}
              stroke={BrandPalette.border}
              strokeWidth={1}
            />
            {data.map((point, idx) => {
              const x = 16 + idx * (barWidth + gap);
              const h = Math.max(point.value > 0 ? 4 : 0, (point.value / maxVal) * usableHeight);
              const y = chartHeight - bottomPad - h;
              return (
                <React.Fragment key={`${point.label}-${idx}`}>
                  <Rect x={x} y={y} width={barWidth} height={h} rx={6} fill={barColor} opacity={0.92} />
                  <SvgText
                    x={x + barWidth / 2}
                    y={Math.max(12, y - 5)}
                    fontSize={9.5}
                    fontWeight="700"
                    fill={BrandPalette.darkText}
                    textAnchor="middle"
                  >
                    {point.value >= 1000 ? `${(point.value / 1000).toFixed(1)}t` : `${point.value}`}
                  </SvgText>
                  <SvgText
                    x={x + barWidth / 2}
                    y={chartHeight - 8}
                    fontSize={9.5}
                    fill={BrandPalette.textSecondary}
                    textAnchor="middle"
                  >
                    {point.label}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </Svg>
        </ScrollView>
      )}
    </View>
  );
}

interface StockMovementChartProps {
  movement: StockMovementSummary;
}

export function NewStockMovementChart({ movement }: StockMovementChartProps) {
  const items = [
    { label: 'Opening', value: movement.openingStockKg, color: '#64748B' },
    { label: 'Received', value: movement.receivedKg, color: BrandPalette.emerald },
    { label: 'Reserved', value: movement.reservedKg, color: '#D97706' },
    { label: 'Consumed', value: movement.consumedKg, color: '#EF4444' },
    { label: 'Returns', value: movement.returnsKg, color: BrandPalette.blue },
    { label: 'Adjustments', value: movement.adjustmentsKg, color: BrandPalette.purple },
    { label: 'Closing', value: movement.closingStockKg, color: BrandPalette.darkText },
  ];
  const maxAbs = Math.max(1, ...items.map((i) => Math.abs(i.value)));

  return (
    <View style={styles.chartCard}>
      <Text style={styles.chartTitle}>Raw Material Stock Movement (kg)</Text>
      <Text style={styles.chartSub}>
        Ledger-verified opening, inflow, reservation, production consumption & closing store balance
      </Text>
      <View style={styles.barsList}>
        {items.map((item) => {
          const pct = Math.max(item.value !== 0 ? 3 : 0, Math.min(100, (Math.abs(item.value) / maxAbs) * 100));
          return (
            <View key={item.label} style={styles.barRow}>
              <View style={styles.barLabelRow}>
                <Text style={styles.barLabel}>{item.label}</Text>
                <Text style={styles.barValue}>{formatKg(item.value)}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: item.color }]} />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

type TrendSeriesKey =
  | 'procurementKg'
  | 'receivingKg'
  | 'consumptionKg'
  | 'productionOutputKg'
  | 'finishedReleaseKg'
  | 'salesKg'
  | 'rejectedAndWastedKg';

const TREND_SERIES: Array<{ key: TrendSeriesKey; label: string; color: string }> = [
  { key: 'procurementKg', label: 'Procurement', color: '#60A5FA' },
  { key: 'receivingKg', label: 'Receiving', color: '#34D399' },
  { key: 'consumptionKg', label: 'Raw Consumed', color: '#F59E0B' },
  { key: 'productionOutputKg', label: 'Pickle Output', color: '#F2B53A' },
  { key: 'finishedReleaseKg', label: 'QA Released', color: '#C084FC' },
  { key: 'salesKg', label: 'Sales', color: '#4ADE80' },
  { key: 'rejectedAndWastedKg', label: 'Rejected/Waste', color: '#F87171' },
];

export function NewHistoricalTrendsChart({ data }: { data: HistoricalTrendPoint[] }) {
  const [activeKey, setActiveKey] = useState<TrendSeriesKey>('productionOutputKg');
  const activeSeries = TREND_SERIES.find((s) => s.key === activeKey) ?? TREND_SERIES[0];
  const chartPoints: ChartBarPoint[] = data.map((bucket) => ({
    label: bucket.label,
    value: bucket[activeKey],
    unit: 'kg',
  }));

  return (
    <View style={styles.chartCard}>
      <Text style={styles.chartTitle}>Historical Stage Trends (kg)</Text>
      <Text style={styles.chartSub}>
        Select a lifecycle metric to inspect monthly volume without mixing raw & finished stages
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
        <View style={styles.seriesRow}>
          {TREND_SERIES.map((series) => {
            const active = series.key === activeKey;
            return (
              <Pressable
                key={series.key}
                onPress={() => setActiveKey(series.key)}
                accessibilityRole="button"
                accessibilityLabel={`Show ${series.label} trend`}
                style={[
                  styles.seriesChip,
                  active && { backgroundColor: BrandPalette.blueSoft, borderColor: series.color },
                ]}
              >
                <View style={[styles.legendDot, { backgroundColor: series.color }]} />
                <Text style={[styles.seriesChipText, active && { color: BrandPalette.darkText }]}>{series.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {data.length === 0 ? (
        <Text style={styles.emptyText}>No historical records in the selected date window.</Text>
      ) : (
        <View style={{ marginTop: 6 }}>
          <NewVerticalColumnChart
            title={`${activeSeries.label} by Month`}
            data={chartPoints}
            barColor={activeSeries.color}
            emptyText="No records for this metric."
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chartCard: {
    backgroundColor: BrandPalette.surfaceMuted,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    flexWrap: 'wrap',
  },
  chartTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: BrandPalette.darkText,
  },
  chartSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textSecondary,
    lineHeight: 15,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: BrandPalette.textSecondary,
  },
  barsList: {
    gap: 10,
    marginTop: 6,
  },
  barRow: {
    gap: 4,
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  barLabel: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: BrandPalette.textSecondary,
  },
  barValue: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: BrandPalette.darkText,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: BrandPalette.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: BrandPalette.textMuted,
    paddingVertical: 10,
  },
  seriesRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 4,
  },
  seriesChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    backgroundColor: BrandPalette.white,
  },
  seriesChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: BrandPalette.textSecondary,
  },
});
