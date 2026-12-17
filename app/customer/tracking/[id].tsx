import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { NewOrderInvoiceModal } from '@/components/orders/newOrderInvoiceModal';
import { createUniqueRealtimeTopic, supabase } from '@/lib/supabase';
import {
  getOrderStatusLabel,
  type AuthoritativeInvoiceSnapshot,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';
import { fetchCustomerOrderById } from '@/services/newCustomerOrderService';

export default function CustomerOrderTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<ManagedCustomerOrder | null>(null);
  const [invoice, setInvoice] = useState<AuthoritativeInvoiceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invoiceOpen, setInvoiceOpen] = useState(false);

  const loadOrder = useCallback(async () => {
    const orderId = String(id ?? '').trim();
    if (!orderId) {
      setError('Missing order tracking reference.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCustomerOrderById(orderId);
      setOrder(res.order);
      setInvoice(res.invoice);
    } catch (err: any) {
      setError(err?.message || 'Unable to load live order tracking.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        loadOrder();
      }
    });
    return () => {
      sub.remove();
    };
  }, [loadOrder]);

  useEffect(() => {
    const orderId = String(id ?? '').trim();
    if (!supabase || !orderId) return;
    const channel = supabase
      .channel(createUniqueRealtimeTopic(`customer-tracking-${orderId}`))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'customer_orders', filter: `id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'order_items', filter: `order_id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'new_order_status_history', filter: `order_id=eq.${orderId}` },
        () => {
          loadOrder();
        }
      )
      .subscribe();
    return () => {
      try {
        supabase?.removeChannel(channel)?.catch?.(() => {});
      } catch {
        // Ignore teardown race during unmount
      }
    };
  }, [id, loadOrder]);

  if (loading) {
    return (
      <NewCustomerThemeCanvas variant="orders" style={styles.root}>
        <TopBar title="Track order" showBack />
        <View style={styles.centerBox}>
          <ActivityIndicator color={Burgundy.goldLight} size="large" />
          <Text style={styles.centerText}>Loading live delivery status...</Text>
        </View>
      </NewCustomerThemeCanvas>
    );
  }

  if (error || !order) {
    return (
      <NewCustomerThemeCanvas variant="orders" style={styles.root}>
        <TopBar title="Track order" showBack />
        <EmptyState
          icon="car-outline"
          title="Tracking unavailable"
          description={error || 'No matching order was found for this tracking reference.'}
          actionLabel="View my orders"
          onAction={() => router.replace('/customer/orders')}
        />
      </NewCustomerThemeCanvas>
    );
  }

  const isDelivered = order.status === 'DELIVERED';
  const isCancelled = ['CANCELLED', 'REJECTED', 'RETURNED'].includes(order.status);

  return (
    <NewCustomerThemeCanvas variant="orders" style={styles.root}>
      <TopBar
        title="Track order"
        showBack
        rightAction={
          <Pressable
            onPress={loadOrder}
            accessibilityRole="button"
            accessibilityLabel="Refresh tracking"
            style={styles.refreshBtn}
          >
            <Ionicons name="refresh" size={18} color={Burgundy.cream} />
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <Text style={styles.kicker}>ORDER #{order.orderNumber} · LIVE TRACKING</Text>
          <Text style={styles.heroTitle}>
            {isDelivered
              ? `Delivered ${order.deliveredAt ? order.deliveredAt.slice(0, 10) : ''}`
              : isCancelled
              ? getOrderStatusLabel(order.status)
              : `Expected ${order.expectedDate || order.dateLabel}`}
          </Text>
          <StatusBadge
            label={getOrderStatusLabel(order.status)}
            tone={isDelivered ? 'green' : isCancelled ? 'red' : 'amber'}
          />
          <Text style={styles.heroNote}>
            Fulfilled by {order.manufacturerName} · Status updates sync live from the manufacturer.
          </Text>
          {Boolean(order.courierPartner || order.trackingId) && (
            <View style={styles.courierBox}>
              {Boolean(order.courierPartner) && (
                <Text style={styles.courierText}>Courier: {order.courierPartner}</Text>
              )}
              {Boolean(order.trackingId) && (
                <Text style={styles.courierText}>Tracking ID: {order.trackingId}</Text>
              )}
            </View>
          )}
        </View>

        <View style={styles.timeline}>
          {order.timeline.map((step, idx) => {
            const isLast = idx === order.timeline.length - 1;
            return (
              <View key={`${step.key || step.label || 'step'}-${idx}`} style={styles.stepRow}>
                <View style={styles.railCol}>
                  <View
                    style={[
                      styles.dot,
                      step.completed && styles.dotDone,
                      step.current && styles.dotCurrent,
                    ]}
                  >
                    {step.completed && (
                      <Ionicons name="checkmark" size={11} color={Burgundy.cream} />
                    )}
                  </View>
                  {!isLast && (
                    <View style={[styles.line, step.completed && styles.lineDone]} />
                  )}
                </View>
                <View style={styles.stepCopy}>
                  <Text style={styles.stepLabel}>{step.label}</Text>
                  <Text style={styles.stepTime}>{step.timestamp}</Text>
                  {step.note && (
                    <View style={styles.noteBox}>
                      <Text style={styles.noteText}>{step.note}</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.actionStack}>
          <Button
            title={`View & Download Invoice (${order.invoiceNumber})`}
            variant="turmeric"
            fullWidth
            onPress={() => setInvoiceOpen(true)}
          />
          <Button
            title="View Full Order Details"
            variant="secondary"
            fullWidth
            onPress={() => router.push(`/customer/order/${order.id}`)}
          />
        </View>

        <Pressable onPress={() => router.push('/customer/support')} style={styles.issueBtn}>
          <FrostedBackdrop />
          <Ionicons name="warning-outline" size={20} color={Burgundy.goldLight} />
          <View style={styles.issueCopy}>
            <Text style={styles.issueTitle}>Need help with this order?</Text>
            <Text style={styles.issueSub}>
              Return, replacement, complaint or delivery issue
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={Burgundy.goldLight} />
        </Pressable>
      </ScrollView>

      <NewOrderInvoiceModal
        visible={invoiceOpen}
        onClose={() => setInvoiceOpen(false)}
        invoice={invoice}
      />
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 32 },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Burgundy.glassCapsule,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 },
  centerText: { fontFamily: Fonts.sans, fontSize: 13.5, color: Burgundy.creamSoft },
  heroCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 18,
    marginBottom: 16,
    gap: 8,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.9, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 25, color: Burgundy.cream },
  heroNote: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamSoft, marginTop: 2 },
  courierBox: {
    marginTop: 4,
    backgroundColor: 'rgba(242, 181, 58, 0.14)',
    borderRadius: 10,
    padding: 9,
    borderWidth: 1,
    borderColor: 'rgba(242, 181, 58, 0.34)',
    gap: 2,
  },
  courierText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  timeline: {
    marginBottom: 18,
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 16,
  },
  stepRow: { flexDirection: 'row', gap: 12, minHeight: 62 },
  railCol: { alignItems: 'center', width: 24 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.wineDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: Burgundy.chilliRed,
    borderColor: Burgundy.goldLight,
  },
  dotCurrent: {
    borderWidth: 3,
    borderColor: Burgundy.gold,
  },
  line: {
    flex: 1,
    width: 1.5,
    backgroundColor: Burgundy.glassBorder,
    marginVertical: 2,
  },
  lineDone: {
    backgroundColor: Burgundy.chilliRed,
  },
  stepCopy: { flex: 1, paddingBottom: 14, gap: 2 },
  stepLabel: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  stepTime: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  noteBox: {
    marginTop: 6,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: 10,
    padding: 9,
    ...WebGlassStyle.card(10),
  },
  noteText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  actionStack: { gap: 10, marginBottom: 14 },
  issueBtn: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 13,
    ...WebGlassStyle.card(Radii.md),
  },
  issueCopy: { flex: 1, gap: 2 },
  issueTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  issueSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
