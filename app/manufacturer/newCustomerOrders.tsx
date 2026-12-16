import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';
import {
  filterManufacturerCustomerOrders,
  getOrderStatusLabel,
  type CanonicalOrderStatus,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';
import { fetchManufacturerCustomerOrders } from '@/services/newCustomerOrderService';

const STATUS_FILTERS: Array<{ key: 'ALL' | CanonicalOrderStatus; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'NEW_ORDER', label: 'New Order' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'READY_FOR_DISPATCH', label: 'Ready for Dispatch' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
  { key: 'CANCELLED', label: 'Cancelled' },
  { key: 'RETURNED', label: 'Returned' },
];

function statusTone(status: CanonicalOrderStatus): 'green' | 'amber' | 'red' | 'blue' {
  switch (status) {
    case 'DELIVERED':
      return 'green';
    case 'NEW_ORDER':
    case 'CONFIRMED':
    case 'PREPARING':
    case 'READY_FOR_DISPATCH':
    case 'DISPATCHED':
    case 'OUT_FOR_DELIVERY':
      return 'amber';
    case 'CANCELLED':
    case 'REJECTED':
    case 'DELIVERY_FAILED':
    case 'RETURNED':
    case 'RETURN_REQUESTED':
      return 'red';
    default:
      return 'blue';
  }
}

export default function ManufacturerCustomerOrdersScreen() {
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const [allOrders, setAllOrders] = useState<ManagedCustomerOrder[]>([]);
  const [pickleOptions, setPickleOptions] = useState<
    Array<{ productId: string; name: string; orderCount: number }>
  >([]);
  const [customerOptions, setCustomerOptions] = useState<
    Array<{ customerId: string; name: string; phone: string; orderCount: number }>
  >([]);
  const [summary, setSummary] = useState({
    totalOrders: 0,
    newOrders: 0,
    inProgress: 0,
    inTransit: 0,
    delivered: 0,
  });

  // Filters: Status + EXACTLY TWO primary sorting/filtering controls (Sort by Pickle & Sort by Customer)
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | CanonicalOrderStatus>('ALL');
  const [selectedPickle, setSelectedPickle] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [picklePickerOpen, setPicklePickerOpen] = useState(false);
  const [pickleSearch, setPickleSearch] = useState('');
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(async (isPull = false) => {
    if (isPull) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetchManufacturerCustomerOrders();
      setAllOrders(res.orders || []);
      setPickleOptions(res.pickleOptions || []);
      setCustomerOptions(res.customerOptions || []);
      if (res.summary) setSummary(res.summary);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Customer Orders.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadOrders(false);
    }, [loadOrders])
  );

  // Supabase Realtime subscription so newly placed Customer orders appear immediately
  useEffect(() => {
    if (!supabase || !customerUser?.id) return;
    const channel = supabase
      .channel(`mfg-customer-orders-${customerUser.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customer_orders' },
        () => {
          loadOrders(true);
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [customerUser?.id, loadOrders]);

  const filteredOrders = useMemo(
    () =>
      filterManufacturerCustomerOrders(allOrders, {
        status: selectedStatus,
        pickleFilter: selectedPickle,
        customerFilter: customerSearch,
      }),
    [allOrders, selectedStatus, selectedPickle, customerSearch]
  );

  const filteredPickleOptions = useMemo(() => {
    const q = pickleSearch.trim().toLowerCase();
    if (!q) return pickleOptions;
    return pickleOptions.filter((p) => p.name.toLowerCase().includes(q));
  }, [pickleOptions, pickleSearch]);

  const hasActiveSortFilters = Boolean(selectedPickle || customerSearch.trim() || selectedStatus !== 'ALL');

  const clearAllFilters = () => {
    setSelectedStatus('ALL');
    setSelectedPickle('');
    setCustomerSearch('');
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar
        title="Customer Orders"
        showBack
        rightAction={
          <Pressable
            onPress={() => loadOrders(true)}
            accessibilityRole="button"
            accessibilityLabel="Refresh customer orders"
            testID="mfg-orders-refresh-btn"
            style={styles.refreshIconBtn}
          >
            <Ionicons name="refresh" size={18} color={BrandPalette.white} />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadOrders(true)}
            tintColor={Burgundy.goldLight}
          />
        }
      >
        {/* Summary KPI Strip */}
        <View style={styles.kpiRow}>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiVal}>{summary.newOrders}</Text>
            <Text style={styles.kpiLabel}>New</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiVal}>{summary.inProgress}</Text>
            <Text style={styles.kpiLabel}>Preparing</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiVal}>{summary.inTransit}</Text>
            <Text style={styles.kpiLabel}>In Transit</Text>
          </View>
          <View style={[styles.kpiCard, WebGlassStyle.card(16)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Text style={styles.kpiVal}>{summary.delivered}</Text>
            <Text style={styles.kpiLabel}>Delivered</Text>
          </View>
        </View>

        {/* EXACTLY TWO Primary Sorting & Filtering Controls: Sort by Pickle + Sort by Customer */}
        <View style={[styles.filterPanel, WebGlassStyle.elevated(20)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.filterPanelHead}>
            <Text style={styles.filterPanelTitle}>Order Sorting & Filters</Text>
            {hasActiveSortFilters && (
              <Pressable
                onPress={clearAllFilters}
                accessibilityRole="button"
                testID="clear-order-filters-btn"
                style={styles.clearAllBtn}
              >
                <Text style={styles.clearAllText}>All Orders</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.twoSortRow}>
            {/* Control 1: Sort by Pickle */}
            <Pressable
              onPress={() => setPicklePickerOpen(true)}
              accessibilityRole="button"
              testID="sort-by-pickle-btn"
              style={[
                styles.sortControlBtn,
                Boolean(selectedPickle) && styles.sortControlBtnActive,
              ]}
            >
              <Ionicons
                name="restaurant-outline"
                size={16}
                color={selectedPickle ? BrandPalette.white : BrandPalette.blue}
              />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sortControlKicker,
                    Boolean(selectedPickle) && { color: 'rgba(255,255,255,0.85)' },
                  ]}
                >
                  SORT BY PICKLE
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sortControlVal,
                    Boolean(selectedPickle) && { color: BrandPalette.white },
                  ]}
                >
                  {selectedPickle || 'All Pickles'}
                </Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={16}
                color={selectedPickle ? BrandPalette.white : BrandPalette.textMuted}
              />
            </Pressable>

            {/* Control 2: Sort by Customer */}
            <Pressable
              onPress={() => setCustomerPickerOpen(true)}
              accessibilityRole="button"
              testID="sort-by-customer-btn"
              style={[
                styles.sortControlBtn,
                Boolean(customerSearch.trim()) && styles.sortControlBtnActive,
              ]}
            >
              <Ionicons
                name="person-outline"
                size={16}
                color={customerSearch.trim() ? BrandPalette.white : BrandPalette.blue}
              />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sortControlKicker,
                    Boolean(customerSearch.trim()) && { color: 'rgba(255,255,255,0.85)' },
                  ]}
                >
                  SORT BY CUSTOMER
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sortControlVal,
                    Boolean(customerSearch.trim()) && { color: BrandPalette.white },
                  ]}
                >
                  {customerSearch.trim() || 'All Customers'}
                </Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={16}
                color={customerSearch.trim() ? BrandPalette.white : BrandPalette.textMuted}
              />
            </Pressable>
          </View>

          {/* Inline quick Customer Name search bar for fast Sort by Customer typing */}
          <View style={styles.customerSearchWrap}>
            <Ionicons name="search-outline" size={16} color={BrandPalette.textMuted} />
            <TextInput
              value={customerSearch}
              onChangeText={setCustomerSearch}
              placeholder="Search customer profile name or order #"
              placeholderTextColor={BrandPalette.textMuted}
              style={styles.customerSearchInput}
              accessibilityLabel="Search orders by customer name"
              testID="sort-by-customer-input"
            />
            {Boolean(customerSearch) && (
              <Pressable
                onPress={() => setCustomerSearch('')}
                accessibilityRole="button"
                accessibilityLabel="Clear customer search"
              >
                <Ionicons name="close-circle" size={17} color={BrandPalette.textMuted} />
              </Pressable>
            )}
          </View>
        </View>

        {/* Status Filter Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusRow}
        >
          {STATUS_FILTERS.map((st) => {
            const active = selectedStatus === st.key;
            return (
              <Pressable
                key={st.key}
                onPress={() => setSelectedStatus(st.key)}
                accessibilityRole="button"
                style={[styles.statusChip, active && styles.statusChipActive]}
              >
                <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                  {st.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Order List */}
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Burgundy.goldLight} size="large" />
            <Text style={styles.centerText}>Loading live customer orders...</Text>
          </View>
        ) : error ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(18)]}>
            <Ionicons name="alert-circle-outline" size={32} color={Burgundy.goldLight} />
            <Text style={styles.emptyTitle}>Unable to load orders</Text>
            <Text style={styles.emptySub}>{error}</Text>
            <Pressable onPress={() => loadOrders(false)} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>Try Again</Text>
            </Pressable>
          </View>
        ) : filteredOrders.length === 0 ? (
          <View style={[styles.emptyCard, WebGlassStyle.card(18)]}>
            <Ionicons name="receipt-outline" size={34} color={Burgundy.goldLight} />
            <Text style={styles.emptyTitle}>
              {hasActiveSortFilters ? 'No Matching Orders' : 'No Customer Orders Yet'}
            </Text>
            <Text style={styles.emptySub}>
              {hasActiveSortFilters
                ? 'Try clearing the pickle, customer, or status filters to see all incoming orders.'
                : 'When customers order your pickles, they will appear here in real time.'}
            </Text>
            {hasActiveSortFilters && (
              <Pressable onPress={clearAllFilters} style={styles.retryBtn}>
                <Text style={styles.retryBtnText}>Show All Orders</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.orderList}>
            {filteredOrders.map((order) => (
              <Pressable
                key={order.id}
                onPress={() =>
                  router.push({
                    pathname: '/manufacturer/newCustomerOrderDetails',
                    params: { orderId: order.id },
                  })
                }
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.orderCard,
                  WebGlassStyle.card(20),
                  pressed && { opacity: 0.92 },
                ]}
              >
                <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.22} />

                <View style={styles.orderTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.orderNum}>Order #{order.orderNumber}</Text>
                    <Text style={styles.orderDate}>
                      {order.dateLabel} · {order.items.length}{' '}
                      {order.items.length === 1 ? 'product' : 'products'} · {order.totalWeightLabel}
                    </Text>
                  </View>
                  <StatusBadge label={getOrderStatusLabel(order.status)} tone={statusTone(order.status)} />
                </View>

                <View style={styles.customerBlock}>
                  <View style={styles.customerLine}>
                    <Ionicons name="person-circle-outline" size={16} color={Burgundy.goldLight} />
                    <Text style={styles.customerName}>{order.customerName}</Text>
                    {Boolean(order.customerPhone) && (
                      <Text style={styles.customerPhone}>· {order.customerPhone}</Text>
                    )}
                  </View>
                  <Text style={styles.addressText} numberOfLines={2}>
                    {order.deliveryAddress}
                  </Text>
                </View>

                {/* Pickle items summary */}
                <View style={styles.itemsBox}>
                  {order.items.map((item, idx) => (
                    <Text
                      key={`${order.id}-${item.productId}-${idx}`}
                      style={styles.itemLine}
                      numberOfLines={1}
                    >
                      • {item.name} ({item.sizeLabel}) × {item.quantity}
                    </Text>
                  ))}
                  {Array.isArray(order.batchAllocations) && order.batchAllocations.length > 0 && (
                    <View style={styles.fifoChipRow}>
                      {order.batchAllocations.map((alloc) => (
                        <View key={alloc.id} style={styles.fifoChip}>
                          <Text style={styles.fifoChipText}>
                            {alloc.batchCode} ({alloc.allocatedQuantityKg} {alloc.unit || 'kg'})
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                <View style={styles.orderFootRow}>
                  <View>
                    <Text style={styles.totalVal}>₹{order.total.toLocaleString('en-IN')}</Text>
                    <Text style={styles.payMeta}>
                      {order.paymentMethod} · {order.paymentStatus}
                    </Text>
                  </View>
                  <View style={styles.openCta}>
                    <Text style={styles.openCtaText}>Manage & Invoice</Text>
                    <Ionicons name="chevron-forward" size={15} color={Burgundy.goldLight} />
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Modal 1: Sort by Pickle Selector */}
      <Modal
        visible={picklePickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPicklePickerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPicklePickerOpen(false)}
        >
          <Pressable
            style={styles.modalSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Sort by Pickle</Text>
              <Pressable
                onPress={() => setPicklePickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close Sort by Pickle"
                style={styles.modalClose}
              >
                <Ionicons name="close" size={20} color={BrandPalette.textDark} />
              </Pressable>
            </View>
            <View style={styles.modalSearchBox}>
              <Ionicons name="search-outline" size={16} color={BrandPalette.textMuted} />
              <TextInput
                value={pickleSearch}
                onChangeText={setPickleSearch}
                placeholder="Filter pickle varieties..."
                placeholderTextColor={BrandPalette.textMuted}
                style={styles.modalSearchInput}
              />
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Pressable
                onPress={() => {
                  setSelectedPickle('');
                  setPicklePickerOpen(false);
                }}
                style={[styles.optionRow, !selectedPickle && styles.optionRowActive]}
              >
                <Text style={styles.optionName}>All Pickles (Clear Pickle Filter)</Text>
                <Text style={styles.optionCount}>{allOrders.length} orders</Text>
              </Pressable>
              {filteredPickleOptions.map((opt) => {
                const active = selectedPickle.toLowerCase() === opt.name.toLowerCase();
                return (
                  <Pressable
                    key={`${opt.productId}-${opt.name}`}
                    onPress={() => {
                      setSelectedPickle(opt.name);
                      setPicklePickerOpen(false);
                    }}
                    style={[styles.optionRow, active && styles.optionRowActive]}
                  >
                    <Text style={styles.optionName}>{opt.name}</Text>
                    <Text style={styles.optionCount}>
                      {opt.orderCount} {opt.orderCount === 1 ? 'order' : 'orders'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal 2: Sort by Customer Selector */}
      <Modal
        visible={customerPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCustomerPickerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCustomerPickerOpen(false)}
        >
          <Pressable
            style={styles.modalSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Sort by Customer</Text>
              <Pressable
                onPress={() => setCustomerPickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close Sort by Customer"
                style={styles.modalClose}
              >
                <Ionicons name="close" size={20} color={BrandPalette.textDark} />
              </Pressable>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <Pressable
                onPress={() => {
                  setCustomerSearch('');
                  setCustomerPickerOpen(false);
                }}
                style={[styles.optionRow, !customerSearch.trim() && styles.optionRowActive]}
              >
                <Text style={styles.optionName}>All Customers (Clear Customer Filter)</Text>
                <Text style={styles.optionCount}>{allOrders.length} orders</Text>
              </Pressable>
              {customerOptions.map((c) => {
                const active = customerSearch.trim().toLowerCase() === c.name.toLowerCase();
                return (
                  <Pressable
                    key={`${c.customerId}-${c.name}`}
                    onPress={() => {
                      setCustomerSearch(c.name);
                      setCustomerPickerOpen(false);
                    }}
                    style={[styles.optionRow, active && styles.optionRowActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.optionName}>{c.name}</Text>
                      {Boolean(c.phone) && <Text style={styles.optionSub}>{c.phone}</Text>}
                    </View>
                    <Text style={styles.optionCount}>
                      {c.orderCount} {c.orderCount === 1 ? 'order' : 'orders'}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 110, gap: 12 },
  refreshIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiCard: {
    flex: 1,
    backgroundColor: BrandPalette.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  kpiVal: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.blue },
  kpiLabel: { fontFamily: Fonts.sans, fontSize: 10.5, color: BrandPalette.textSecondary, marginTop: 2 },
  filterPanel: {
    backgroundColor: BrandPalette.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  filterPanelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterPanelTitle: { fontFamily: Fonts.serif, fontSize: 16, color: BrandPalette.textDark },
  clearAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.borderBlue,
  },
  clearAllText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.blueDark },
  twoSortRow: { flexDirection: 'row', gap: 8 },
  sortControlBtn: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  sortControlBtnActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  sortControlKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 8.5,
    letterSpacing: 0.4,
    color: BrandPalette.blue,
  },
  sortControlVal: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: BrandPalette.textDark,
    marginTop: 1,
  },
  customerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  customerSearchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textDark,
  },
  statusRow: { gap: 8, paddingVertical: 2 },
  statusChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
  },
  statusChipActive: {
    backgroundColor: BrandPalette.blue,
    borderColor: BrandPalette.blue,
  },
  statusChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.textSecondary },
  statusChipTextActive: { fontFamily: Fonts.sansBold, color: BrandPalette.white },
  centerBox: { padding: 36, alignItems: 'center', gap: 10 },
  centerText: { fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textSecondary },
  emptyCard: {
    backgroundColor: BrandPalette.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12.5, color: BrandPalette.textSecondary, textAlign: 'center', lineHeight: 18 },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
  },
  retryBtnText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.white },
  orderList: { gap: 12 },
  orderCard: {
    backgroundColor: BrandPalette.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    padding: 15,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  orderTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  orderNum: { fontFamily: Fonts.serif, fontSize: 17, color: BrandPalette.textDark },
  orderDate: { fontFamily: Fonts.sans, fontSize: 11.5, color: BrandPalette.textMuted, marginTop: 2 },
  customerBlock: { gap: 3 },
  customerLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  customerName: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.textDark },
  customerPhone: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  addressText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, lineHeight: 17 },
  itemsBox: {
    backgroundColor: BrandPalette.warmCream,
    borderRadius: 12,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: BrandPalette.borderCream,
  },
  itemLine: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: BrandPalette.textDark },
  fifoChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 5,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: 'rgba(15, 23, 42, 0.08)',
  },
  fifoChip: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: Radii.pill,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  fifoChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    color: '#065F46',
  },
  orderFootRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: BrandPalette.borderLight,
    paddingTop: 10,
  },
  totalVal: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.blue },
  payMeta: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textMuted },
  openCta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  openCtaText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.purple },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    maxHeight: '72%',
    backgroundColor: BrandPalette.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: BrandPalette.borderBlue,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 10,
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalScroll: {
    maxHeight: 360,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 19, color: BrandPalette.textDark },
  modalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BrandPalette.borderLight,
    paddingHorizontal: 12,
    height: 40,
  },
  modalSearchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textDark },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: BrandPalette.borderLight,
    borderRadius: 10,
  },
  optionRowActive: {
    backgroundColor: BrandPalette.blueSoft,
  },
  optionName: { fontFamily: Fonts.sansBold, fontSize: 13.5, color: BrandPalette.textDark },
  optionSub: { fontFamily: Fonts.sans, fontSize: 11.5, color: BrandPalette.textMuted },
  optionCount: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.blue },
});
