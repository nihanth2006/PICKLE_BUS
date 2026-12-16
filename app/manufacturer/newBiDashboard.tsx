import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore } from '@/store/useAppStore';
import {
  PICKLE_CATEGORIES,
  canRoleExportBiReport,
  getAllowedBiSectionsForRole,
  type BiAccessRole,
  type BiCategoryMetric,
  type BiDashboardData,
  type BiDatePreset,
  type BiExportReportType,
  type BiPaymentBucketSummary,
  type BiSectionKey,
  type BiTrendPoint,
} from '@/services/newBiAnalyticsEngine';
import {
  fetchBiAnalyticsDashboard,
  triggerBiReportDownload,
} from '@/services/newBiAnalyticsService';

const BI_COLORS = {
  forest: '#0E6626',
  forestDark: '#0A4E1D',
  forestTint: '#ECFDF3',
  cream: '#FFFDF7',
  surface: '#FFFFFF',
  surfaceMuted: '#F8F7F3',
  border: '#E5E7EB',
  borderStrong: '#D1D5DB',
  gold: '#D4AF37',
  ink: '#111827',
  inkSecondary: '#4B5563',
  inkMuted: '#6B7280',
  amber: '#B45309',
  amberTint: '#FEF3C7',
  crimson: '#B91C1C',
  crimsonTint: '#FEE2E2',
  blue: '#1D4ED8',
  blueTint: '#EFF6FF',
};

const DATE_PRESETS: Array<{ key: BiDatePreset; label: string }> = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: '1y', label: '1Y' },
  { key: 'all', label: 'All Time' },
];

const SECTION_META: Record<
  BiSectionKey,
  { label: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  overview: { label: 'Overview', icon: 'grid-outline' },
  sales: { label: 'Sales', icon: 'trending-up-outline' },
  customers: { label: 'Customers', icon: 'people-outline' },
  products: { label: 'Products (56)', icon: 'cube-outline' },
  suppliers: { label: 'Suppliers', icon: 'leaf-outline' },
  manufacturers: { label: 'Manufacturing', icon: 'construct-outline' },
  payments: { label: 'Payments', icon: 'card-outline' },
  verification: { label: 'Verification', icon: 'shield-checkmark-outline' },
};

const EXPORT_REPORTS: Array<{ type: BiExportReportType; label: string }> = [
  { type: 'daily_sales', label: 'Daily Sales' },
  { type: 'monthly_sales', label: 'Monthly Sales' },
  { type: 'product_performance', label: 'Product Performance' },
  { type: 'supplier_performance', label: 'Supplier Performance' },
  { type: 'manufacturer_operations', label: 'Manufacturer Ops' },
  { type: 'payment_reconciliation', label: 'Payment Reconciliation' },
  { type: 'verification_audit', label: 'Verification Audit' },
];

function formatInr(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function formatInrDecimal(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0.00';
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(1)}%`;
}

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-IN');
}

function roleDisplayLabel(role: BiAccessRole): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin — Platform Intelligence';
    case 'verification_admin':
      return 'Verification Administrator — Compliance Scope';
    case 'manufacturer':
      return 'Approved Manufacturer — Operations Scope';
    case 'supplier':
      return 'Supplier — Supply & Payout Scope';
    case 'customer':
      return 'Customer — Personal Activity Scope';
  }
}

function KpiCard({
  label,
  value,
  subtext,
  tone = 'default',
  cardWidth,
}: {
  label: string;
  value: string;
  subtext?: string;
  tone?: 'default' | 'green' | 'amber' | 'red' | 'blue';
  cardWidth: number | string;
}) {
  const valueColor =
    tone === 'green'
      ? BI_COLORS.forest
      : tone === 'amber'
        ? BI_COLORS.amber
        : tone === 'red'
          ? BI_COLORS.crimson
          : tone === 'blue'
            ? BI_COLORS.blue
            : BI_COLORS.ink;

  return (
    <View style={[styles.kpiCard, { width: cardWidth as any }]}>
      <Text style={styles.kpiLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.kpiValue, { color: valueColor }]} numberOfLines={1}>
        {value}
      </Text>
      {subtext ? (
        <Text style={styles.kpiSub} numberOfLines={2}>
          {subtext}
        </Text>
      ) : null}
    </View>
  );
}

function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.sectionHeadingRow}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

function DualLineTrendChart({
  points,
  seriesALabel,
  seriesBLabel,
  seriesAColor = BI_COLORS.forest,
  seriesBColor = BI_COLORS.blue,
  width,
}: {
  points: Array<{ bucket: string; a: number; b: number }>;
  seriesALabel: string;
  seriesBLabel: string;
  seriesAColor?: string;
  seriesBColor?: string;
  width: number;
}) {
  const chartW = Math.max(280, Math.min(width - 48, 860));
  const chartH = 210;
  const padL = 54;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  if (points.length === 0) {
    return (
      <View style={styles.emptyChartBox}>
        <Ionicons name="analytics-outline" size={24} color={BI_COLORS.inkMuted} />
        <Text style={styles.emptyChartText}>
          No trend records in the selected date window.
        </Text>
      </View>
    );
  }

  const slice = points.slice(-14);
  const maxVal = Math.max(
    1,
    ...slice.flatMap((p) => [p.a, p.b])
  );

  const xFor = (idx: number) =>
    slice.length === 1
      ? padL + plotW / 2
      : padL + (idx / (slice.length - 1)) * plotW;
  const yFor = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;

  const buildPath = (vals: number[]) =>
    vals
      .map((v, idx) => `${idx === 0 ? 'M' : 'L'} ${xFor(idx).toFixed(1)} ${yFor(v).toFixed(1)}`)
      .join(' ');

  const pathA = buildPath(slice.map((p) => p.a));
  const pathB = buildPath(slice.map((p) => p.b));

  const gridSteps = [0, 0.25, 0.5, 0.75, 1];
  const labelStride = Math.max(1, Math.ceil(slice.length / 6));

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: seriesAColor }]} />
          <Text style={styles.legendText}>{seriesALabel}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: seriesBColor }]} />
          <Text style={styles.legendText}>{seriesBLabel}</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Svg width={chartW} height={chartH}>
          {gridSteps.map((step) => {
            const y = padT + plotH - step * plotH;
            const tickVal = Math.round(maxVal * step);
            return (
              <React.Fragment key={step}>
                <Line
                  x1={padL}
                  y1={y}
                  x2={chartW - padR}
                  y2={y}
                  stroke={BI_COLORS.border}
                  strokeWidth={1}
                />
                <SvgText
                  x={padL - 8}
                  y={y + 4}
                  fontSize={10}
                  fill={BI_COLORS.inkMuted}
                  textAnchor="end"
                >
                  {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(0)}k` : `${tickVal}`}
                </SvgText>
              </React.Fragment>
            );
          })}

          {slice.length > 1 ? (
            <>
              <Path d={pathA} fill="none" stroke={seriesAColor} strokeWidth={2.5} />
              <Path
                d={pathB}
                fill="none"
                stroke={seriesBColor}
                strokeWidth={2}
                strokeDasharray="5,4"
              />
            </>
          ) : null}

          {slice.map((pt, idx) => (
            <React.Fragment key={pt.bucket}>
              <Circle cx={xFor(idx)} cy={yFor(pt.a)} r={3.5} fill={seriesAColor} />
              <Circle cx={xFor(idx)} cy={yFor(pt.b)} r={3} fill={seriesBColor} />
              {idx % labelStride === 0 || idx === slice.length - 1 ? (
                <SvgText
                  x={xFor(idx)}
                  y={chartH - 10}
                  fontSize={10}
                  fill={BI_COLORS.inkMuted}
                  textAnchor="middle"
                >
                  {pt.bucket.length > 7 ? pt.bucket.slice(5) : pt.bucket}
                </SvgText>
              ) : null}
            </React.Fragment>
          ))}
        </Svg>
      </ScrollView>
    </View>
  );
}

function CategoryRevenueBarChart({
  categories,
  width,
}: {
  categories: BiCategoryMetric[];
  width: number;
}) {
  const maxRev = Math.max(1, ...categories.map((c) => c.revenueInr));
  const chartW = Math.max(280, Math.min(width - 48, 860));
  const rowH = 34;
  const labelW = 92;
  const valW = 104;
  const barMaxW = Math.max(80, chartW - labelW - valW - 12);
  const svgH = categories.length * rowH + 8;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Svg width={chartW} height={svgH}>
        {categories.map((cat, idx) => {
          const y = idx * rowH + 6;
          const barW = cat.revenueInr > 0 ? Math.max(4, (cat.revenueInr / maxRev) * barMaxW) : 2;
          return (
            <React.Fragment key={cat.category}>
              <SvgText
                x={0}
                y={y + 15}
                fontSize={12}
                fontWeight="600"
                fill={BI_COLORS.ink}
              >
                {cat.category}
              </SvgText>
              <Rect
                x={labelW}
                y={y + 3}
                width={barMaxW}
                height={16}
                rx={4}
                fill={BI_COLORS.surfaceMuted}
              />
              <Rect
                x={labelW}
                y={y + 3}
                width={barW}
                height={16}
                rx={4}
                fill={cat.revenueInr > 0 ? BI_COLORS.forest : BI_COLORS.borderStrong}
              />
              <SvgText
                x={labelW + barMaxW + 8}
                y={y + 15}
                fontSize={11}
                fill={BI_COLORS.inkSecondary}
              >
                {`${formatInr(cat.revenueInr)} (${cat.revenueSharePct.toFixed(0)}%)`}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </ScrollView>
  );
}

function PaymentBucketTable({
  title,
  bucket,
}: {
  title: string;
  bucket: BiPaymentBucketSummary;
}) {
  const rows = [
    { label: 'Verified Successful', count: bucket.successfulCount, amount: bucket.successfulAmountInr, color: BI_COLORS.forest },
    { label: 'Pending (Excluded from Revenue)', count: bucket.pendingCount, amount: bucket.pendingAmountInr, color: BI_COLORS.amber },
    { label: 'Failed (Excluded from Revenue)', count: bucket.failedCount, amount: bucket.failedAmountInr, color: BI_COLORS.crimson },
    { label: 'Cancelled', count: bucket.cancelledCount, amount: bucket.cancelledAmountInr, color: BI_COLORS.inkMuted },
    { label: 'Refunded', count: bucket.refundedCount, amount: bucket.refundedAmountInr, color: BI_COLORS.crimson },
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={styles.tableHeader}>
        <Text style={[styles.thCell, { flex: 2.2 }]}>Status</Text>
        <Text style={[styles.thCell, styles.rightAlign, { flex: 0.8 }]}>Count</Text>
        <Text style={[styles.thCell, styles.rightAlign, { flex: 1.2 }]}>Amount (INR)</Text>
      </View>
      {rows.map((r) => (
        <View key={r.label} style={styles.tableRow}>
          <Text style={[styles.tdCell, { flex: 2.2, color: r.color, fontWeight: '600' }]}>
            {r.label}
          </Text>
          <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 0.8 }]}>
            {formatNumber(r.count)}
          </Text>
          <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 1.2 }]}>
            {formatInrDecimal(r.amount)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function NewBiDashboardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const customerUser = useAppStore((s) => s.customerUser);
  const activeRole = useAppStore((s) => s.role);
  const showToast = useAppStore((s) => s.showToast);

  const effectiveRole: BiAccessRole = useMemo(() => {
    if (customerUser?.isSuperAdmin) return 'super_admin';
    if (customerUser?.isAdmin || customerUser?.role === 'admin') return 'verification_admin';
    if (activeRole === 'manufacturer') return 'manufacturer';
    if (activeRole === 'supplier') return 'supplier';
    return 'customer';
  }, [customerUser?.isSuperAdmin, customerUser?.isAdmin, customerUser?.role, activeRole]);

  const allowedSections = useMemo(
    () => getAllowedBiSectionsForRole(effectiveRole),
    [effectiveRole]
  );

  const [preset, setPreset] = useState<BiDatePreset>('30d');
  const [activeSection, setActiveSection] = useState<BiSectionKey>(
    allowedSections[0] ?? 'overview'
  );
  const [salesGranularity, setSalesGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [paymentGranularity, setPaymentGranularity] = useState<'daily' | 'monthly'>('daily');
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('All');
  const [selectedExport, setSelectedExport] = useState<BiExportReportType>(() => {
    const first = EXPORT_REPORTS.find((r) => canRoleExportBiReport(effectiveRole, r.type));
    return first ? first.type : 'daily_sales';
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<BiDashboardData | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!allowedSections.includes(activeSection) && allowedSections.length > 0) {
      setActiveSection(allowedSections[0]);
    }
  }, [allowedSections, activeSection]);

  useEffect(() => {
    if (!canRoleExportBiReport(effectiveRole, selectedExport)) {
      const first = EXPORT_REPORTS.find((r) => canRoleExportBiReport(effectiveRole, r.type));
      if (first) setSelectedExport(first.type);
    }
  }, [effectiveRole, selectedExport]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchBiAnalyticsDashboard({
      preset,
      role: effectiveRole,
    });
    setLoading(false);
    if (!res.ok || !res.dashboard) {
      setError(
        res.error ||
          'Unable to fetch Business Intelligence data from Supabase.'
      );
      return;
    }
    setDashboard(res.dashboard);
  }, [preset, effectiveRole]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const authorizedExports = useMemo(
    () => EXPORT_REPORTS.filter((r) => canRoleExportBiReport(effectiveRole, r.type)),
    [effectiveRole]
  );

  const handleExport = (format: 'csv' | 'xlsx') => {
    if (!dashboard) return;
    const res = triggerBiReportDownload(dashboard, selectedExport, format, effectiveRole);
    if (!res.ok) {
      setExportStatus(res.error || 'Export failed.');
      showToast(res.error || 'Export failed.');
      return;
    }
    const msg = `Exported ${res.filename}`;
    setExportStatus(msg);
    showToast(msg);
  };

  const kpiColumns = width >= 980 ? 4 : width >= 620 ? 2 : 2;
  const kpiWidth = kpiColumns === 4 ? '23.8%' : '48.6%';

  const filteredProducts = useMemo(() => {
    if (!dashboard) return [];
    const q = productSearch.trim().toLowerCase();
    return dashboard.products.productMetrics.filter((p) => {
      if (productCategoryFilter !== 'All' && p.category !== productCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.productId.toLowerCase().includes(q)
      );
    });
  }, [dashboard, productSearch, productCategoryFilter]);

  const activeSalesTrend: BiTrendPoint[] = useMemo(() => {
    if (!dashboard) return [];
    if (salesGranularity === 'weekly') return dashboard.sales.weeklyTrends;
    if (salesGranularity === 'monthly') return dashboard.sales.monthlyTrends;
    return dashboard.sales.dailyTrends;
  }, [dashboard, salesGranularity]);

  return (
    <View style={styles.root}>
      {/* HERITAGE FOREST HEADER */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerTitleBlock}>
            <Text style={styles.brandKicker}>MA INTI PACHALLU · BUSINESS INTELLIGENCE</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Analytics & Management Console
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {roleDisplayLabel(effectiveRole)}
            </Text>
          </View>
          <Pressable
            onPress={loadDashboard}
            disabled={loading}
            style={styles.refreshBtn}
            accessibilityRole="button"
            accessibilityLabel="Refresh analytics"
          >
            <Ionicons name="refresh-outline" size={18} color="#FFFFFF" />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>
        </View>
        <View style={styles.goldHairline} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* CONTROLS BAR: DATE RANGE + ROLE-FILTERED TABS */}
          <View style={styles.controlsCard}>
            <View style={styles.controlsTopRow}>
              <View>
                <Text style={styles.controlLabel}>Reporting Window</Text>
                <Text style={styles.controlMeta}>
                  {dashboard?.dateWindow.label ?? 'Live Supabase Data'}
                </Text>
              </View>
              <View style={styles.segmentedRow}>
                {DATE_PRESETS.map((p) => {
                  const active = preset === p.key;
                  return (
                    <Pressable
                      key={p.key}
                      onPress={() => setPreset(p.key)}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    >
                      <Text
                        style={[styles.segmentText, active && styles.segmentTextActive]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.divider} />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabsRow}
            >
              {allowedSections.map((secKey) => {
                const meta = SECTION_META[secKey];
                const active = activeSection === secKey;
                return (
                  <Pressable
                    key={secKey}
                    onPress={() => setActiveSection(secKey)}
                    style={[styles.tabBtn, active && styles.tabBtnActive]}
                  >
                    <Ionicons
                      name={meta.icon}
                      size={15}
                      color={active ? BI_COLORS.forest : BI_COLORS.inkSecondary}
                    />
                    <Text style={[styles.tabText, active && styles.tabTextActive]}>
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* LOADING STATE */}
          {loading && !dashboard ? (
            <View style={styles.stateCard}>
              <ActivityIndicator size="large" color={BI_COLORS.forest} />
              <Text style={styles.stateTitle}>Loading live Supabase analytics…</Text>
              <Text style={styles.stateBody}>
                Querying authorized operational tables through new-bi-analytics.
              </Text>
            </View>
          ) : null}

          {/* ERROR STATE */}
          {error ? (
            <View style={[styles.stateCard, styles.errorStateCard]}>
              <Ionicons name="alert-circle-outline" size={28} color={BI_COLORS.crimson} />
              <Text style={styles.stateTitle}>Live Analytics Unavailable</Text>
              <Text style={styles.stateBody}>{error}</Text>
              <Pressable onPress={loadDashboard} style={styles.primaryActionBtn}>
                <Text style={styles.primaryActionText}>Retry Connection</Text>
              </Pressable>
            </View>
          ) : null}

          {/* MAIN CONTENT */}
          {dashboard ? (
            <>
              {/* 1. OVERVIEW */}
              {activeSection === 'overview' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Executive Platform Overview"
                    subtitle="Verified Supabase figures — pending and failed payments are excluded from revenue."
                  />
                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Net Verified Revenue"
                      value={formatInr(dashboard.sales.netRevenueInr)}
                      subtext={`Received ${formatInr(dashboard.sales.paymentsReceivedInr)} · Refunds ${formatInr(dashboard.sales.refundsInr)}`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Orders Created / Completed"
                      value={`${formatNumber(dashboard.sales.ordersCreated)} / ${formatNumber(dashboard.sales.ordersCompleted)}`}
                      subtext={`Completion rate ${formatPct(dashboard.sales.orderCompletionRatePct)}`}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Customers (Active / Total)"
                      value={`${formatNumber(dashboard.overview.activeCustomers)} / ${formatNumber(dashboard.overview.totalRegisteredCustomers)}`}
                      subtext={`${formatNumber(dashboard.customers.repeatCustomers)} repeat buyers`}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Verified Partners"
                      value={`${formatNumber(dashboard.overview.verifiedManufacturers)} Mfg · ${formatNumber(dashboard.overview.verifiedSuppliers)} Sup`}
                      subtext={`Catalog: ${formatNumber(dashboard.overview.totalProducts)} authentic pickles`}
                      tone="blue"
                      cardWidth={kpiWidth}
                    />
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>
                      Verified Payments Received vs Net Revenue (Daily)
                    </Text>
                    <DualLineTrendChart
                      width={width}
                      points={dashboard.sales.dailyTrends.map((t) => ({
                        bucket: t.bucket,
                        a: t.paymentsReceivedInr,
                        b: t.netRevenueInr,
                      }))}
                      seriesALabel="Payments Received (INR)"
                      seriesBLabel="Net Revenue (INR)"
                    />
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>8-Category Pickle Revenue Share</Text>
                    <CategoryRevenueBarChart
                      categories={dashboard.products.categoryBreakdown}
                      width={width}
                    />
                  </View>

                  <View style={styles.noticeCard}>
                    <Text style={styles.noticeTitle}>Data Integrity & Scope Notes</Text>
                    {dashboard.dataLimitations.map((note, i) => (
                      <Text key={i} style={styles.noticeBullet}>
                        • {note}
                      </Text>
                    ))}
                  </View>
                </View>
              )}

              {/* 2. SALES */}
              {activeSection === 'sales' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Sales & Revenue Performance"
                    subtitle="Strictly separates Orders Created, Completed, Verified Payments, Refunds, and Net Revenue."
                  />
                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Orders Created"
                      value={formatNumber(dashboard.sales.ordersCreated)}
                      subtext={`Completed: ${formatNumber(dashboard.sales.ordersCompleted)}`}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Payments Received (Verified)"
                      value={formatInr(dashboard.sales.paymentsReceivedInr)}
                      subtext={`AOV: ${formatInrDecimal(dashboard.sales.averageOrderValueInr)}`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Refunds Processed"
                      value={formatInr(dashboard.sales.refundsInr)}
                      subtext={`Return rate: ${formatPct(dashboard.sales.returnRatePct)}`}
                      tone={dashboard.sales.refundsInr > 0 ? 'red' : 'default'}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Net Revenue"
                      value={formatInr(dashboard.sales.netRevenueInr)}
                      subtext={`Cancellation rate: ${formatPct(dashboard.sales.cancellationRatePct)}`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                  </View>

                  <View style={styles.card}>
                    <View style={styles.cardHeaderRow}>
                      <Text style={styles.cardTitle}>Revenue & Order Trend</Text>
                      <View style={styles.segmentedRow}>
                        {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                          <Pressable
                            key={g}
                            onPress={() => setSalesGranularity(g)}
                            style={[
                              styles.segmentBtn,
                              salesGranularity === g && styles.segmentBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.segmentText,
                                salesGranularity === g && styles.segmentTextActive,
                              ]}
                            >
                              {g[0].toUpperCase() + g.slice(1)}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <DualLineTrendChart
                      width={width}
                      points={activeSalesTrend.map((t) => ({
                        bucket: t.bucket,
                        a: t.paymentsReceivedInr,
                        b: t.netRevenueInr,
                      }))}
                      seriesALabel="Verified Payments (INR)"
                      seriesBLabel="Net Revenue (INR)"
                    />
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Period Breakdown Table</Text>
                    <View style={styles.tableHeader}>
                      <Text style={[styles.thCell, { flex: 1.3 }]}>Period</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 0.8 }]}>Created</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 0.9 }]}>Done</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 1.2 }]}>Paid</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 1.2 }]}>Net</Text>
                    </View>
                    {activeSalesTrend.length === 0 ? (
                      <Text style={styles.emptyTableText}>
                        No order records for the selected period.
                      </Text>
                    ) : (
                      activeSalesTrend.slice(-15).reverse().map((row) => (
                        <View key={row.bucket} style={styles.tableRow}>
                          <Text style={[styles.tdCell, styles.tabular, { flex: 1.3 }]}>
                            {row.bucket}
                          </Text>
                          <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 0.8 }]}>
                            {formatNumber(row.ordersCreated)}
                          </Text>
                          <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 0.9 }]}>
                            {formatNumber(row.ordersCompleted)}
                          </Text>
                          <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 1.2 }]}>
                            {formatInr(row.paymentsReceivedInr)}
                          </Text>
                          <Text
                            style={[
                              styles.tdCell,
                              styles.tabular,
                              styles.rightAlign,
                              { flex: 1.2, color: BI_COLORS.forest, fontWeight: '600' },
                            ]}
                          >
                            {formatInr(row.netRevenueInr)}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                </View>
              )}

              {/* 3. CUSTOMERS */}
              {activeSection === 'customers' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Customer Activity & Retention"
                    subtitle="Aggregated strictly from customer_profiles, orders, wishlist, complaints, and returns."
                  />
                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Registrations in Period"
                      value={formatNumber(dashboard.customers.registrationsInPeriod)}
                      subtext={`Active buyers: ${formatNumber(dashboard.customers.activeCustomers)}`}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Repeat Customers"
                      value={formatNumber(dashboard.customers.repeatCustomers)}
                      subtext={`Avg frequency: ${dashboard.customers.averagePurchaseFrequency.toFixed(2)} orders`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="New vs Returning Buyers"
                      value={`${formatNumber(dashboard.customers.newCustomersWithOrders)} / ${formatNumber(dashboard.customers.returningCustomersWithOrders)}`}
                      subtext={`Wishlist items: ${formatNumber(dashboard.customers.wishlistItemsCount)}`}
                      tone="blue"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Complaints / Returns"
                      value={`${formatNumber(dashboard.customers.complaintsCount)} / ${formatNumber(dashboard.customers.returnsCount)}`}
                      subtext="Customer service volume in window"
                      tone={dashboard.customers.complaintsCount > 0 ? 'amber' : 'default'}
                      cardWidth={kpiWidth}
                    />
                  </View>

                  <View style={styles.noticeCard}>
                    <Text style={styles.noticeTitle}>Telemetry Tracking Transparency</Text>
                    <Text style={styles.noticeBullet}>
                      • Product Views Tracking: Not enabled (product_views table is not provisioned; zero fabricated view counts shown).
                    </Text>
                    <Text style={styles.noticeBullet}>
                      • Cart Abandonment / Conversion Rate: Not enabled (abandoned_cart_events table is not provisioned).
                    </Text>
                  </View>
                </View>
              )}

              {/* 4. PRODUCTS (ALL 56 PICKLES ACROSS 8 CATEGORIES) */}
              {activeSection === 'products' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="56-Product Pickle Catalog Analytics"
                    subtitle="Complete breakdown across Fruit, Mango, Vegetable, Non-Veg, Chilli, Lemon, Gongura, and Special."
                  />
                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Catalog Products"
                      value={formatNumber(dashboard.products.totalCatalogProducts)}
                      subtext="8 authentic pickle categories"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Available Products"
                      value={formatNumber(dashboard.products.availableProductsCount)}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Unavailable / Out of Stock"
                      value={formatNumber(dashboard.products.unavailableProductsCount)}
                      tone={dashboard.products.unavailableProductsCount > 0 ? 'amber' : 'default'}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Top Selling Pickle"
                      value={dashboard.products.mostOrdered[0]?.name ?? '—'}
                      subtext={
                        dashboard.products.mostOrdered[0]
                          ? `${formatNumber(dashboard.products.mostOrdered[0].unitsSold)} jars · ${formatInr(dashboard.products.mostOrdered[0].revenueInr)}`
                          : 'No verified orders yet'
                      }
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Category Revenue Breakdown (8 Categories)</Text>
                    <CategoryRevenueBarChart
                      categories={dashboard.products.categoryBreakdown}
                      width={width}
                    />
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Product Performance Directory</Text>
                    <TextInput
                      value={productSearch}
                      onChangeText={setProductSearch}
                      placeholder="Search 56 pickles by name or category…"
                      placeholderTextColor={BI_COLORS.inkMuted}
                      style={styles.searchInput}
                    />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.filterChipsRow}
                    >
                      {(['All', ...PICKLE_CATEGORIES] as const).map((cat) => {
                        const active = productCategoryFilter === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() => setProductCategoryFilter(cat)}
                            style={[styles.filterChip, active && styles.filterChipActive]}
                          >
                            <Text
                              style={[
                                styles.filterChipText,
                                active && styles.filterChipTextActive,
                              ]}
                            >
                              {cat}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>

                    <View style={styles.tableHeader}>
                      <Text style={[styles.thCell, { flex: 2.2 }]}>Pickle</Text>
                      <Text style={[styles.thCell, { flex: 1.0 }]}>Category</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 0.7 }]}>Units</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 1.0 }]}>Revenue</Text>
                      <Text style={[styles.thCell, styles.rightAlign, { flex: 0.8 }]}>Stock</Text>
                    </View>
                    {filteredProducts.map((p) => (
                      <View key={p.productId} style={styles.tableRow}>
                        <View style={{ flex: 2.2, paddingRight: 8 }}>
                          <Text style={styles.tdPrimary} numberOfLines={1}>
                            {p.name}
                          </Text>
                          <Text style={styles.tdMeta}>
                            ASP {formatInr(p.averageSellingPriceInr)}
                            {p.averageRating !== null ? ` · ★ ${p.averageRating.toFixed(1)}` : ''}
                            {!p.isAvailable ? ' · Unavailable' : ''}
                          </Text>
                        </View>
                        <Text style={[styles.tdCell, { flex: 1.0 }]}>{p.category}</Text>
                        <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 0.7 }]}>
                          {formatNumber(p.unitsSold)}
                        </Text>
                        <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 1.0 }]}>
                          {formatInr(p.revenueInr)}
                        </Text>
                        <Text style={[styles.tdCell, styles.tabular, styles.rightAlign, { flex: 0.8 }]}>
                          {formatNumber(p.finishedStockJars)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* 5. SUPPLIERS */}
              {activeSection === 'suppliers' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Supplier Network & Procurement Performance"
                    subtitle="Aggregated metrics only — private bank account, IFSC, PAN, and Aadhaar fields are never exposed."
                  />
                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Suppliers (Verified / Total)"
                      value={`${formatNumber(dashboard.suppliers.verifiedSuppliers)} / ${formatNumber(dashboard.suppliers.totalSuppliers)}`}
                      subtext={`Pending verification: ${formatNumber(dashboard.suppliers.pendingSuppliers)}`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Active Ingredient Listings"
                      value={formatNumber(dashboard.suppliers.activeListingsCount)}
                      subtext={`Available stock: ${formatNumber(dashboard.suppliers.totalAvailableIngredientKg)} kg`}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Open Request Responses"
                      value={formatNumber(dashboard.suppliers.openRequestResponsesCount)}
                      subtext={
                        dashboard.suppliers.averageResponseHours !== null
                          ? `Avg response: ${dashboard.suppliers.averageResponseHours.toFixed(1)} hrs`
                          : 'Avg response: —'
                      }
                      tone="blue"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Completed B2B Payouts"
                      value={formatInr(dashboard.suppliers.b2bPaidVolumeInr)}
                      subtext={`${formatNumber(dashboard.suppliers.completedB2bTransactions)} paid · ${formatPct(dashboard.suppliers.b2bPaymentSuccessRatePct)} success`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                  </View>
                </View>
              )}

              {/* 6. MANUFACTURERS (APPROVED MODULES ONLY) */}
              {activeSection === 'manufacturers' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Manufacturer Operations (Approved Modules)"
                    subtitle="Covers Notebook Digitization, Forecasting & MRP, Recipe Management, Preservation (FIFO), and Cost Simulator."
                  />

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>1. Notebook Digitization</Text>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Records Processed</Text>
                      <Text style={styles.metricRowVal}>
                        {formatNumber(dashboard.manufacturers.notebookDigitization.processedCount)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Extraction Success Rate</Text>
                      <Text style={[styles.metricRowVal, { color: BI_COLORS.forest }]}>
                        {formatPct(dashboard.manufacturers.notebookDigitization.extractionSuccessRatePct)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Successful / Failed / Exports</Text>
                      <Text style={styles.metricRowVal}>
                        {`${formatNumber(dashboard.manufacturers.notebookDigitization.successCount)} / ${formatNumber(dashboard.manufacturers.notebookDigitization.failedCount)} / ${formatNumber(dashboard.manufacturers.notebookDigitization.exportCount)}`}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>2. Demand Forecasting & MRP</Text>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Forecasted vs Actual Demand</Text>
                      <Text style={styles.metricRowVal}>
                        {`${formatNumber(dashboard.manufacturers.forecastingAndMrp.forecastedDemandKg)} kg / ${formatNumber(dashboard.manufacturers.forecastingAndMrp.actualDemandKg)} kg`}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Forecast Error (WAPE)</Text>
                      <Text style={styles.metricRowVal}>
                        {formatPct(dashboard.manufacturers.forecastingAndMrp.forecastErrorPct)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Recommended Production / Raw Material</Text>
                      <Text style={styles.metricRowVal}>
                        {`${formatNumber(dashboard.manufacturers.forecastingAndMrp.productionRecommendedKg)} kg / ${formatNumber(dashboard.manufacturers.forecastingAndMrp.rawMaterialRequiredKg)} kg`}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Safety Stock Utilization</Text>
                      <Text style={styles.metricRowVal}>
                        {formatPct(dashboard.manufacturers.forecastingAndMrp.safetyStockUtilizationPct)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>3. Recipe Management</Text>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Total Recipes / Versions</Text>
                      <Text style={styles.metricRowVal}>
                        {`${formatNumber(dashboard.manufacturers.recipeManagement.totalRecipes)} / ${formatNumber(dashboard.manufacturers.recipeManagement.totalRecipeVersions)}`}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Verified / Pending Verification Snapshots</Text>
                      <Text style={styles.metricRowVal}>
                        {`${formatNumber(dashboard.manufacturers.recipeManagement.verifiedRecipesCount)} / ${formatNumber(dashboard.manufacturers.recipeManagement.pendingVerificationCount)}`}
                      </Text>
                    </View>
                    {dashboard.manufacturers.recipeManagement.topIngredientUsage.length > 0 ? (
                      <View style={styles.subListBlock}>
                        <Text style={styles.subListTitle}>Top Ingredients Across Recipes</Text>
                        {dashboard.manufacturers.recipeManagement.topIngredientUsage.slice(0, 6).map((item) => (
                          <View key={item.ingredient} style={styles.metricRow}>
                            <Text style={styles.metricRowLabel}>{item.ingredient}</Text>
                            <Text style={styles.metricRowVal}>{item.recipeCount} recipes</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>4. Preservation & Maturation (FIFO)</Text>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Active / Nearing Completion</Text>
                      <Text style={styles.metricRowVal}>
                        {`${formatNumber(dashboard.manufacturers.preservationAndMaturation.activeBatches)} / ${formatNumber(dashboard.manufacturers.preservationAndMaturation.nearingCompletionBatches)}`}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Overdue / Released Batches</Text>
                      <Text
                        style={[
                          styles.metricRowVal,
                          dashboard.manufacturers.preservationAndMaturation.overdueBatches > 0 && {
                            color: BI_COLORS.crimson,
                          },
                        ]}
                      >
                        {`${formatNumber(dashboard.manufacturers.preservationAndMaturation.overdueBatches)} / ${formatNumber(dashboard.manufacturers.preservationAndMaturation.releasedBatches)}`}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>FIFO Compliance Rate</Text>
                      <Text style={[styles.metricRowVal, { color: BI_COLORS.forest }]}>
                        {formatPct(dashboard.manufacturers.preservationAndMaturation.fifoCompliancePct)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>5. Cost Simulator (Recorded Batches)</Text>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Recorded Cost Calculations</Text>
                      <Text style={styles.metricRowVal}>
                        {formatNumber(dashboard.manufacturers.costSimulator.costCalculationsCount)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Average Cost per Jar</Text>
                      <Text style={styles.metricRowVal}>
                        {dashboard.manufacturers.costSimulator.averageCostPerJarInr !== null
                          ? formatInrDecimal(dashboard.manufacturers.costSimulator.averageCostPerJarInr)
                          : '—'}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Target Selling Price (30% / 40% Margin)</Text>
                      <Text style={styles.metricRowVal}>
                        {dashboard.manufacturers.costSimulator.margin30AvgPriceInr !== null &&
                        dashboard.manufacturers.costSimulator.margin40AvgPriceInr !== null
                          ? `${formatInrDecimal(dashboard.manufacturers.costSimulator.margin30AvgPriceInr)} / ${formatInrDecimal(dashboard.manufacturers.costSimulator.margin40AvgPriceInr)}`
                          : '—'}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              {/* 7. PAYMENTS */}
              {activeSection === 'payments' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Razorpay Payment Reconciliation"
                    subtitle="Customer Checkout Payments and Manufacturer-to-Supplier B2B Payments are tracked separately."
                  />

                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Customer Verified Paid"
                      value={formatInr(dashboard.payments.customerPayments.successfulAmountInr)}
                      subtext={`${formatNumber(dashboard.payments.customerPayments.successfulCount)} successful orders`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="B2B Verified Paid"
                      value={formatInr(dashboard.payments.b2bPayments.successfulAmountInr)}
                      subtext={`${formatNumber(dashboard.payments.b2bPayments.successfulCount)} supplier settlements`}
                      tone="blue"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Pending Payments (Excluded)"
                      value={formatInr(
                        dashboard.payments.customerPayments.pendingAmountInr +
                          dashboard.payments.b2bPayments.pendingAmountInr
                      )}
                      subtext={`${formatNumber(dashboard.payments.customerPayments.pendingCount + dashboard.payments.b2bPayments.pendingCount)} pending`}
                      tone="amber"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Failed & Refunded"
                      value={formatInr(
                        dashboard.payments.customerPayments.refundedAmountInr +
                          dashboard.payments.b2bPayments.refundedAmountInr
                      )}
                      subtext={`${formatNumber(dashboard.payments.customerPayments.failedCount + dashboard.payments.b2bPayments.failedCount)} failed attempts`}
                      tone="red"
                      cardWidth={kpiWidth}
                    />
                  </View>

                  <View style={styles.card}>
                    <View style={styles.cardHeaderRow}>
                      <Text style={styles.cardTitle}>Verified Payment Volume Trend</Text>
                      <View style={styles.segmentedRow}>
                        {(['daily', 'monthly'] as const).map((g) => (
                          <Pressable
                            key={g}
                            onPress={() => setPaymentGranularity(g)}
                            style={[
                              styles.segmentBtn,
                              paymentGranularity === g && styles.segmentBtnActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.segmentText,
                                paymentGranularity === g && styles.segmentTextActive,
                              ]}
                            >
                              {g[0].toUpperCase() + g.slice(1)}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <DualLineTrendChart
                      width={width}
                      points={(paymentGranularity === 'monthly'
                        ? dashboard.payments.monthlyTrends
                        : dashboard.payments.dailyTrends
                      ).map((pt) => ({
                        bucket: pt.bucket,
                        a: pt.customerVerifiedInr,
                        b: pt.b2bVerifiedInr,
                      }))}
                      seriesALabel="Customer Razorpay (INR)"
                      seriesBLabel="B2B Razorpay (INR)"
                    />
                  </View>

                  <PaymentBucketTable
                    title="Customer Razorpay Checkout Summary"
                    bucket={dashboard.payments.customerPayments}
                  />
                  <PaymentBucketTable
                    title="B2B Manufacturer-to-Supplier Razorpay Summary"
                    bucket={dashboard.payments.b2bPayments}
                  />
                </View>
              )}

              {/* 8. VERIFICATION */}
              {activeSection === 'verification' && (
                <View style={styles.sectionStack}>
                  <SectionHeading
                    title="Administrative Verification & Compliance"
                    subtitle="Manufacturer & Supplier onboarding queue, document reviews, and administrator audit trail."
                  />
                  <View style={styles.kpiGrid}>
                    <KpiCard
                      label="Pending Manufacturers"
                      value={formatNumber(dashboard.verification.pendingManufacturerVerifications)}
                      tone={dashboard.verification.pendingManufacturerVerifications > 0 ? 'amber' : 'default'}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Pending Suppliers"
                      value={formatNumber(dashboard.verification.pendingSupplierVerifications)}
                      tone={dashboard.verification.pendingSupplierVerifications > 0 ? 'amber' : 'default'}
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Approved / Rejected"
                      value={`${formatNumber(dashboard.verification.approvedApplications)} / ${formatNumber(dashboard.verification.rejectedApplications)}`}
                      tone="green"
                      cardWidth={kpiWidth}
                    />
                    <KpiCard
                      label="Avg Processing Time"
                      value={
                        dashboard.verification.averageProcessingHours !== null
                          ? `${dashboard.verification.averageProcessingHours.toFixed(1)} hrs`
                          : '—'
                      }
                      subtext={`${formatNumber(dashboard.verification.adminActivityCount)} admin audit actions`}
                      cardWidth={kpiWidth}
                    />
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Document Review Breakdown</Text>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Verified Documents</Text>
                      <Text style={[styles.metricRowVal, { color: BI_COLORS.forest }]}>
                        {formatNumber(dashboard.verification.documentReviewStatus.verified)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Pending Review</Text>
                      <Text style={[styles.metricRowVal, { color: BI_COLORS.amber }]}>
                        {formatNumber(dashboard.verification.documentReviewStatus.pending)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Rejected Documents</Text>
                      <Text style={[styles.metricRowVal, { color: BI_COLORS.crimson }]}>
                        {formatNumber(dashboard.verification.documentReviewStatus.rejected)}
                      </Text>
                    </View>
                    <View style={styles.metricRow}>
                      <Text style={styles.metricRowLabel}>Total Submitted Documents</Text>
                      <Text style={styles.metricRowVal}>
                        {formatNumber(dashboard.verification.documentReviewStatus.total)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Recent Administrator Audit Actions</Text>
                    {dashboard.verification.recentAdminActions.length === 0 ? (
                      <Text style={styles.emptyTableText}>
                        No verification audit entries recorded in this window.
                      </Text>
                    ) : (
                      dashboard.verification.recentAdminActions.slice(0, 12).map((act) => (
                        <View key={act.id} style={styles.tableRow}>
                          <Text style={[styles.tdPrimary, { flex: 1.5 }]}>{act.action}</Text>
                          <Text style={[styles.tdCell, { flex: 1.0 }]}>{act.targetType}</Text>
                          <Text style={[styles.tdMeta, styles.tabular, styles.rightAlign, { flex: 1.1 }]}>
                            {act.createdAt.slice(0, 16).replace('T', ' ')}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                </View>
              )}

              {/* AUTHORIZED EXPORT CONSOLE */}
              {authorizedExports.length > 0 ? (
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View>
                      <Text style={styles.cardTitle}>Export Authorized BI Reports</Text>
                      <Text style={styles.cardSub}>
                        Formula-sanitized CSV and Excel (.xlsx) exports scoped to your role.
                      </Text>
                    </View>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.filterChipsRow}
                  >
                    {authorizedExports.map((rep) => {
                      const active = selectedExport === rep.type;
                      return (
                        <Pressable
                          key={rep.type}
                          onPress={() => setSelectedExport(rep.type)}
                          style={[styles.filterChip, active && styles.filterChipActive]}
                        >
                          <Text
                            style={[
                              styles.filterChipText,
                              active && styles.filterChipTextActive,
                            ]}
                          >
                            {rep.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.exportActionsRow}>
                    <Pressable
                      onPress={() => handleExport('csv')}
                      style={styles.exportBtnSecondary}
                    >
                      <Ionicons name="document-text-outline" size={16} color={BI_COLORS.forest} />
                      <Text style={styles.exportBtnSecondaryText}>Download CSV</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleExport('xlsx')}
                      style={styles.exportBtnPrimary}
                    >
                      <Ionicons name="download-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.exportBtnPrimaryText}>Download Excel (.xlsx)</Text>
                    </Pressable>
                  </View>

                  {exportStatus ? (
                    <Text style={styles.exportStatusText}>{exportStatus}</Text>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BI_COLORS.cream,
  },
  header: {
    backgroundColor: BI_COLORS.forest,
  },
  headerInner: {
    maxWidth: 1240,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 12,
  },
  goldHairline: {
    height: 2,
    backgroundColor: BI_COLORS.gold,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleBlock: {
    flex: 1,
  },
  brandKicker: {
    color: BI_COLORS.gold,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 2,
  },
  headerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    marginTop: 2,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: BI_COLORS.forestDark,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
  },
  container: {
    maxWidth: 1240,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  controlsCard: {
    backgroundColor: BI_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    padding: 14,
    gap: 12,
  },
  controlsTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  controlLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: BI_COLORS.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  controlMeta: {
    fontSize: 12,
    color: BI_COLORS.inkMuted,
    marginTop: 2,
  },
  segmentedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: BI_COLORS.surfaceMuted,
    borderRadius: 8,
    padding: 3,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    gap: 2,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  segmentBtnActive: {
    backgroundColor: BI_COLORS.forest,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: BI_COLORS.inkSecondary,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: BI_COLORS.border,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    backgroundColor: BI_COLORS.surface,
  },
  tabBtnActive: {
    borderColor: BI_COLORS.forest,
    backgroundColor: BI_COLORS.forestTint,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: BI_COLORS.inkSecondary,
  },
  tabTextActive: {
    color: BI_COLORS.forest,
  },
  sectionStack: {
    gap: 14,
  },
  sectionHeadingRow: {
    gap: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: BI_COLORS.ink,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: BI_COLORS.inkSecondary,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  kpiCard: {
    backgroundColor: BI_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    padding: 14,
    gap: 6,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: BI_COLORS.inkSecondary,
  },
  kpiValue: {
    fontSize: 21,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: BI_COLORS.ink,
  },
  kpiSub: {
    fontSize: 12,
    color: BI_COLORS.inkMuted,
  },
  card: {
    backgroundColor: BI_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: BI_COLORS.ink,
  },
  cardSub: {
    fontSize: 12,
    color: BI_COLORS.inkMuted,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 6,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    color: BI_COLORS.inkSecondary,
    fontWeight: '500',
  },
  emptyChartBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 8,
    backgroundColor: BI_COLORS.surfaceMuted,
    borderRadius: 8,
  },
  emptyChartText: {
    fontSize: 13,
    color: BI_COLORS.inkMuted,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: BI_COLORS.borderStrong,
  },
  thCell: {
    fontSize: 11,
    fontWeight: '700',
    color: BI_COLORS.inkSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BI_COLORS.border,
  },
  tdCell: {
    fontSize: 13,
    color: BI_COLORS.ink,
  },
  tdPrimary: {
    fontSize: 13,
    fontWeight: '600',
    color: BI_COLORS.ink,
  },
  tdMeta: {
    fontSize: 11,
    color: BI_COLORS.inkMuted,
    marginTop: 2,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  rightAlign: {
    textAlign: 'right',
  },
  emptyTableText: {
    fontSize: 13,
    color: BI_COLORS.inkMuted,
    paddingVertical: 16,
    textAlign: 'center',
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: BI_COLORS.border,
    gap: 12,
  },
  metricRowLabel: {
    fontSize: 13,
    color: BI_COLORS.inkSecondary,
    flex: 1,
  },
  metricRowVal: {
    fontSize: 13,
    fontWeight: '700',
    color: BI_COLORS.ink,
    fontVariant: ['tabular-nums'],
  },
  subListBlock: {
    marginTop: 6,
    gap: 2,
  },
  subListTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: BI_COLORS.inkSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: BI_COLORS.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: BI_COLORS.ink,
    backgroundColor: BI_COLORS.surfaceMuted,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    backgroundColor: BI_COLORS.surfaceMuted,
  },
  filterChipActive: {
    borderColor: BI_COLORS.forest,
    backgroundColor: BI_COLORS.forestTint,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: BI_COLORS.inkSecondary,
  },
  filterChipTextActive: {
    color: BI_COLORS.forest,
  },
  exportActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  exportBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: BI_COLORS.forest,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  exportBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  exportBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: BI_COLORS.surface,
    borderWidth: 1,
    borderColor: BI_COLORS.forest,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  exportBtnSecondaryText: {
    color: BI_COLORS.forest,
    fontSize: 13,
    fontWeight: '700',
  },
  exportStatusText: {
    fontSize: 12,
    color: BI_COLORS.forest,
    fontWeight: '600',
  },
  noticeCard: {
    backgroundColor: BI_COLORS.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    padding: 14,
    gap: 6,
  },
  noticeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: BI_COLORS.ink,
  },
  noticeBullet: {
    fontSize: 12,
    color: BI_COLORS.inkSecondary,
    lineHeight: 18,
  },
  stateCard: {
    backgroundColor: BI_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BI_COLORS.border,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  errorStateCard: {
    borderColor: BI_COLORS.crimson,
    backgroundColor: BI_COLORS.crimsonTint,
  },
  stateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: BI_COLORS.ink,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 13,
    color: BI_COLORS.inkSecondary,
    textAlign: 'center',
    maxWidth: 520,
    lineHeight: 19,
  },
  primaryActionBtn: {
    backgroundColor: BI_COLORS.forest,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
