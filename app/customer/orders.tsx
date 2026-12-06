import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Colors, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { TabBar } from '@/components/common/TabBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { getProductImageSource } from '@/data/mock/images';

export default function CustomerOrdersScreen() {
  const router = useRouter();
  const orders = useAppStore((s) => s.customerOrders);
  const [tab, setTab] = useState('active');

  const filtered = orders.filter((o) => {
    if (tab === 'active') return o.status === 'IN TRANSIT' || o.status === 'DISPATCHED' || o.status === 'CONFIRMED';
    if (tab === 'delivered') return o.status === 'DELIVERED';
    return o.status === 'CANCELLED';
  });

  return (
    <View style={styles.root}>
      <TopBar title="My orders" showCart />
      <ScrollView contentContainerStyle={styles.scroll}>
        <TabBar
          activeKey={tab}
          onSelect={setTab}
          tabs={[
            { key: 'active', label: 'Active' },
            { key: 'delivered', label: 'Delivered' },
            { key: 'cancelled', label: 'Cancelled' },
          ]}
        />

        {filtered.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title={`No ${tab} orders`}
            description="Your pickle orders and live status timelines will appear here."
            actionLabel="Browse pickles"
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
                <View style={styles.cardTop}>
                  <Text style={styles.orderId}>ORDER #{order.id}</Text>
                  <StatusBadge
                    label={order.status}
                    tone={isDelivered ? 'green' : isCancelled ? 'red' : 'blue'}
                  />
                </View>

                <Text style={styles.headline}>
                  {isDelivered
                    ? `Delivered ${order.expectedDate}`
                    : isCancelled
                    ? `Order cancelled · ${order.date}`
                    : `Arriving ${order.expectedDate}`}
                </Text>

                <View style={styles.itemRow}>
                  {firstItem && (
                    <Image source={getProductImageSource(firstItem.image)} style={styles.thumb} contentFit="cover" />
                  )}
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemName}>
                      {order.items.length > 1
                        ? `${order.items.length} items`
                        : firstItem?.name}
                    </Text>
                    <Text style={styles.itemSub}>
                      {formatINR(order.total)} · {order.paymentMethod}
                    </Text>
                  </View>
                </View>

                {isDelivered ? (
                  <View style={{ gap: 8 }}>
                    <Button
                      title="Share Taste Feedback"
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
                          title="Return / refund"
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
                          title="Report issue"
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
                    title="View details"
                    variant="secondary"
                    fullWidth
                    compact
                    onPress={() => router.push(`/customer/order/${order.id}`)}
                  />
                ) : (
                  <Button
                    title="Track order"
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 28 },
  card: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontFamily: Fonts.sansBold, fontSize: 10, color: Colors.muted },
  headline: { fontFamily: Fonts.serif, fontSize: 19, color: Colors.ink, marginTop: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 12 },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  itemCopy: { flex: 1, gap: 3 },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  btnRow: { flexDirection: 'row', gap: 8 },
  halfBtn: { flex: 1 },
});
