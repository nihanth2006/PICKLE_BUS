import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { getProductImageSource } from '@/data/mock/images';
import { translateProductName, useTranslation } from '@/lib/i18n';

export default function CustomerOrdersScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const orders = useAppStore((s) => s.customerOrders);
  const [tab, setTab] = useState('active');

  const filtered = orders.filter((o) => {
    if (tab === 'active') return o.status === 'IN TRANSIT' || o.status === 'DISPATCHED' || o.status === 'CONFIRMED';
    if (tab === 'delivered') return o.status === 'DELIVERED';
    return o.status === 'CANCELLED';
  });

  const tabLabel =
    tab === 'active'
      ? t('customer.orders.active', 'Active')
      : tab === 'delivered'
      ? t('customer.orders.delivered', 'Delivered')
      : t('customer.orders.cancelled', 'Cancelled');

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={t('customer.orders.title', 'My orders')} showBack showCart />
      <ScrollView contentContainerStyle={styles.scroll}>
        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'active', label: t('customer.orders.active', 'Active') },
            { key: 'delivered', label: t('customer.orders.delivered', 'Delivered') },
            { key: 'cancelled', label: t('customer.orders.cancelled', 'Cancelled') },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title={t('customer.orders.emptyTabTitle', 'No {{tab}} orders', { tab: tabLabel })}
            description={t('customer.orders.emptyDesc', 'Your pickle orders and live status timelines will appear here.')}
            actionLabel={t('customer.orders.explorePickles', 'Browse pickles')}
            onAction={() => router.push('/customer/(tabs)/explore')}
          />
        ) : (
          filtered.map((order) => {
            const firstItem = order.items[0];
            const isDelivered = order.status === 'DELIVERED';
            const isCancelled = order.status === 'CANCELLED';
            return (
              <Pressable
                key={order.id}
                onPress={() => router.push(`/customer/order/${order.id}`)}
                style={styles.card}
              >
                <FrostedBackdrop />
                <View style={styles.cardTop}>
                  <Text style={styles.orderId}>
                    {t('customer.orders.orderPrefix', 'ORDER #{{id}}', { id: order.id })}
                  </Text>
                  <StatusBadge
                    label={order.status}
                    tone={isDelivered ? 'green' : isCancelled ? 'red' : 'blue'}
                  />
                </View>

                <Text style={styles.headline}>
                  {isDelivered
                    ? t('customer.orders.deliveredDate', 'Delivered {{date}}', { date: order.expectedDate })
                    : isCancelled
                    ? t('customer.orders.cancelledDate', 'Order cancelled · {{date}}', { date: order.date })
                    : t('customer.orders.arrivingDate', 'Arriving {{date}}', { date: order.expectedDate })}
                </Text>

                <View style={styles.itemRow}>
                  {firstItem && (
                    <Image source={getProductImageSource(firstItem.image)} style={styles.thumb} contentFit="cover" />
                  )}
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemName}>
                      {order.items.length > 1
                        ? t('customer.orders.itemsCount', '{{count}} items', { count: order.items.length })
                        : translateProductName(firstItem?.name || '', language)}
                    </Text>
                    <Text style={styles.itemSub}>
                      {formatINR(order.total)} · {order.paymentMethod}
                    </Text>
                  </View>
                </View>

                {isDelivered ? (
                  <View style={{ gap: 8 }}>
                    <Button
                      title={t('customer.orders.shareTasteFeedback', 'Share Taste Feedback')}
                      variant="turmeric"
                      compact
                      fullWidth
                      onPress={() =>
                        router.push({
                          pathname: '/customer/taste-feedback',
                          params: { orderId: order.id },
                        })
                      }
                    />
                    <View style={styles.btnRow}>
                      <View style={styles.halfBtn}>
                        <Button
                          title={t('customer.orders.requestReturn', 'Return / refund')}
                          variant="secondary"
                          compact
                          onPress={() =>
                            router.push({
                              pathname: '/customer/returns',
                              params: { orderId: order.id },
                            })
                          }
                        />
                      </View>
                      <View style={styles.halfBtn}>
                        <Button
                          title={t('customer.orders.reportIssue', 'Report issue')}
                          variant="secondary"
                          compact
                          onPress={() =>
                            router.push({
                              pathname: '/customer/complaints',
                              params: { orderId: order.id },
                            })
                          }
                        />
                      </View>
                    </View>
                  </View>
                ) : isCancelled ? (
                  <Button
                    title={t('customer.orders.viewDetails', 'View details')}
                    variant="secondary"
                    fullWidth
                    compact
                    onPress={() => router.push(`/customer/order/${order.id}`)}
                  />
                ) : (
                  <Button
                    title={t('customer.orders.track', 'Track order')}
                    fullWidth
                    compact
                    onPress={() => router.push(`/customer/tracking/${order.id}`)}
                  />
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 28 },
  card: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 14,
    marginBottom: 12,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.7 },
  headline: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream, marginTop: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 12 },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: Burgundy.wineDeep },
  itemCopy: { flex: 1, gap: 3 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  btnRow: { flexDirection: 'row', gap: 8 },
  halfBtn: { flex: 1 },
});
