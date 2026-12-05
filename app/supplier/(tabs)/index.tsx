import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';

export default function SupplierDashboardScreen() {
  const router = useRouter();
  const ingredients = useAppStore((s) => s.supplierIngredients);
  const quotations = useAppStore((s) => s.quotations);
  const orders = useAppStore((s) => s.supplierOrders);
  const shipments = useAppStore((s) => s.shipments);
  const invoices = useAppStore((s) => s.invoices);

  const pendingQuotes = quotations.filter((q) => q.status === 'NEW').length;
  const newOrders = orders.filter((o) => o.status === 'NEW').length;
  const activeOrders = orders.filter((o) => o.status !== 'COMPLETED').length;
  const lowStockItems = ingredients.filter((i) => i.status !== 'Available');
  const totalAvailableKg = ingredients.reduce((sum, i) => sum + i.availableKg, 0);
  const pendingInvoicesTotal = invoices
    .filter((i) => i.status !== 'Paid')
    .reduce((sum, i) => sum + i.amount, 0);

  return (
    <View style={styles.root}>
      <TopBar avatarText="GS" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Org Header */}
        <View style={styles.orgHeader}>
          <View style={styles.orgCopy}>
            <Text style={styles.orgTitle}>GreenHarvest FPO</Text>
            <Text style={styles.orgSub}>Chittoor, Andhra Pradesh · FPO-AP-0241</Text>
          </View>
          <StatusBadge label="APPROVED" tone="green" />
        </View>

        {/* Revenue Hero */}
        <Pressable
          onPress={() => router.push('/supplier/analytics')}
          style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
        >
          <View style={styles.heroLeft}>
            <Text style={styles.heroKicker}>MONTHLY REVENUE · JUNE</Text>
            <Text style={styles.heroValue}>₹4.82L</Text>
            <Text style={styles.heroTrend}>↑ 14.2% vs last month · 18 orders</Text>
          </View>
          <View style={styles.ringWrap}>
            <View style={styles.ringCircle}>
              <Text style={styles.ringPct}>94%</Text>
              <Text style={styles.ringLbl}>On-time</Text>
            </View>
          </View>
        </Pressable>

        {/* Needs Your Attention */}
        <View style={styles.attentionCard}>
          <View style={styles.attentionHead}>
            <Ionicons name="alert-circle" size={18} color={Colors.turmericText} />
            <Text style={styles.attentionTitle}>Needs your attention</Text>
          </View>
          <Pressable
            onPress={() => router.push('/supplier/quotations')}
            style={styles.attentionRow}
          >
            <Text style={styles.attentionText}>
              {pendingQuotes} quotation request{pendingQuotes === 1 ? '' : 's'} due today
            </Text>
            <Ionicons name="chevron-forward" size={15} color={Colors.turmericText} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/(tabs)/orders')}
            style={styles.attentionRow}
          >
            <Text style={styles.attentionText}>
              {newOrders} new purchase order awaiting confirmation
            </Text>
            <Ionicons name="chevron-forward" size={15} color={Colors.turmericText} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/supplier/(tabs)/inventory')}
            style={[styles.attentionRow, styles.attentionRowLast]}
          >
            <Text style={styles.attentionText}>
              {lowStockItems.length} ingredient lot{lowStockItems.length === 1 ? '' : 's'} low or out of stock
            </Text>
            <Ionicons name="chevron-forward" size={15} color={Colors.turmericText} />
          </Pressable>
        </View>

        {/* 4 Quick Actions */}
        <SectionTitle title="Quick actions" />
        <View style={styles.quickGrid}>
          {[
            {
              icon: 'add-circle-outline' as const,
              label: 'Add ingredient',
              sub: 'New lot listing',
              route: '/supplier/add-ingredient',
            },
            {
              icon: 'cube-outline' as const,
              label: 'Update stock',
              sub: 'Log harvest / dispatch',
              route: '/supplier/(tabs)/inventory',
            },
            {
              icon: 'document-text-outline' as const,
              label: 'Quotations',
              sub: `${pendingQuotes} new RFQs`,
              route: '/supplier/quotations',
            },
            {
              icon: 'receipt-outline' as const,
              label: 'Invoices',
              sub: `${formatINR(pendingInvoicesTotal)} due`,
              route: '/supplier/invoices',
            },
          ].map((act) => (
            <Pressable
              key={act.label}
              onPress={() => router.push(act.route as any)}
              style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
            >
              <View style={styles.quickIcon}>
                <Ionicons name={act.icon} size={20} color={Colors.primaryGreen} />
              </View>
              <Text style={styles.quickLabel}>{act.label}</Text>
              <Text style={styles.quickSub}>{act.sub}</Text>
            </Pressable>
          ))}
        </View>

        {/* 4 KPI Cards */}
        <SectionTitle title="Business overview" actionLabel="Analytics" onActionPress={() => router.push('/supplier/analytics')} />
        <View style={styles.kpiGrid}>
          <Pressable onPress={() => router.push('/supplier/(tabs)/inventory')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>ACTIVE STOCK</Text>
            <Text style={styles.kpiValue}>{formatWeight(totalAvailableKg)}</Text>
            <Text style={styles.kpiSub}>{ingredients.length} active lots</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/supplier/(tabs)/orders')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>ACTIVE ORDERS</Text>
            <Text style={styles.kpiValue}>{activeOrders}</Text>
            <Text style={styles.kpiSub}>{newOrders} awaiting confirm</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/supplier/quotations')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>OPEN QUOTES</Text>
            <Text style={styles.kpiValue}>{pendingQuotes}</Text>
            <Text style={styles.kpiSub}>Next deadline 5:00 PM</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/supplier/quality')} style={styles.kpiCard}>
            <Text style={styles.kpiKicker}>QA PASS RATE</Text>
            <Text style={styles.kpiValue}>98.2%</Text>
            <Text style={styles.kpiSub}>Verified Chittoor lots</Text>
          </Pressable>
        </View>

        {/* Upcoming Deliveries */}
        <SectionTitle
          title="Upcoming deliveries"
          actionLabel="Track all"
          onActionPress={() => router.push('/supplier/(tabs)/deliveries')}
        />
        {shipments.slice(0, 2).map((shp) => (
          <Pressable
            key={shp.id}
            onPress={() => router.push('/supplier/(tabs)/deliveries')}
            style={({ pressed }) => [styles.listCard, pressed && styles.pressed]}
          >
            <View style={styles.listTop}>
              <Text style={styles.listId}>{shp.id} · {shp.orderId}</Text>
              <StatusBadge
                label={shp.status}
                tone={shp.status === 'DELIVERED' ? 'green' : 'blue'}
              />
            </View>
            <Text style={styles.listTitle}>{shp.buyerName}</Text>
            <Text style={styles.listMeta}>
              {shp.ingredientSummary} · ETA {shp.expectedDate} · Vehicle {shp.vehicleRef}
            </Text>
          </Pressable>
        ))}

        {/* Stock Watch */}
        <SectionTitle
          title="Stock watch"
          actionLabel="Inventory"
          onActionPress={() => router.push('/supplier/(tabs)/inventory')}
        />
        {lowStockItems.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => router.push(`/supplier/stock-update/${item.id}` as any)}
            style={({ pressed }) => [styles.listCard, pressed && styles.pressed]}
          >
            <View style={styles.listTop}>
              <Text style={styles.listTitle}>{item.name}</Text>
              <StatusBadge
                label={item.status}
                tone={item.status === 'Unavailable' ? 'red' : 'amber'}
              />
            </View>
            <Text style={styles.listMeta}>
              {item.lotId} · {formatWeight(item.availableKg, item.unit)} remaining · Tap to adjust stock
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 28 },
  orgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 14,
  },
  orgCopy: { flex: 1, gap: 2 },
  orgTitle: { fontFamily: Fonts.serif, fontSize: 24, color: Colors.ink },
  orgSub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
  heroCard: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pressed: { opacity: 0.88 },
  heroLeft: { flex: 1, gap: 4 },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9,
    letterSpacing: 1,
    color: Colors.goldLight,
  },
  heroValue: { fontFamily: Fonts.serif, fontSize: 32, color: Colors.white },
  heroTrend: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.mintText },
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: Colors.turmericYellow,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPct: { fontFamily: Fonts.sansBold, fontSize: 16, color: Colors.white },
  ringLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Colors.mintText },
  attentionCard: {
    marginTop: 14,
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: '#EAD5A1',
    borderRadius: Radii.lg,
    padding: 14,
  },
  attentionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  attentionTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.turmericText },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EBD9AD',
  },
  attentionRowLast: { borderBottomWidth: 0, paddingBottom: 2 },
  attentionText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink, flex: 1 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickCard: {
    width: '48.4%',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 13,
    gap: 4,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  quickSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 3,
  },
  kpiKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 0.7, color: Colors.muted },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 22, color: Colors.darkGreen },
  kpiSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  listCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 4,
  },
  listTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listId: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  listTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.ink },
  listMeta: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted },
});
