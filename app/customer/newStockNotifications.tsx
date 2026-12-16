import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { getProductImageSource } from '@/data/mock/images';
import { formatINR } from '@/utils/format';
import {
  CustomerStockSubscription,
  newOutOfStockService,
} from '@/services/newOutOfStockService';

export default function NewCustomerStockNotificationsScreen() {
  const router = useRouter();
  const products = useAppStore((s) => s.customerProducts);
  const stockAlertProductIds = useAppStore((s) => s.stockAlertProductIds);
  const setStockAlertProductIds = useAppStore((s) => s.setStockAlertProductIds);
  const removeStockAlertProductId = useAppStore((s) => s.removeStockAlertProductId);
  const showToast = useAppStore((s) => s.showToast);

  const [subscriptions, setSubscriptions] = useState<CustomerStockSubscription[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    const res = await newOutOfStockService.fetchCustomerSubscriptions();
    if (res.ok) {
      setSubscriptions(res.subscriptions);
      setStockAlertProductIds(
        res.subscriptions.filter((s) => s.status === 'SUBSCRIBED').map((s) => s.productId)
      );
      setLoading(false);
      return;
    }

    // Local demo fallback from store IDs
    const localSubs: CustomerStockSubscription[] = stockAlertProductIds.map((pid) => {
      const prod = products.find((p) => p.id === pid);
      return {
        id: `local-sub-${pid}`,
        userId: 'local-customer',
        productId: pid,
        status: prod?.isAvailable === false ? 'SUBSCRIBED' : 'NOTIFIED',
        productName: prod?.name || pid,
        productPrice: prod?.price || 0,
        productWeight: prod?.weightLabel || '250 g',
        productImage: prod?.image || '',
        productIsAvailable: prod ? prod.isAvailable !== false : false,
      };
    });
    setSubscriptions(localSubs);
    setLoading(false);
  }, [products, setStockAlertProductIds, stockAlertProductIds]);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const handleRemove = async (productId: string, name: string) => {
    await newOutOfStockService.unsubscribeNotifyMe(productId);
    removeStockAlertProductId(productId);
    setSubscriptions((prev) => prev.filter((s) => s.productId !== productId));
    showToast(`Removed restock alert for ${name}`);
  };

  return (
    <NewCustomerThemeCanvas variant="account" style={styles.root}>
      <TopBar title="Restock Alerts" showBack showCart />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.introCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={24} variant="elevated" highlightOpacity={0.22} />
          <Text style={styles.kicker}>NOTIFY ME SUBSCRIPTIONS</Text>
          <Text style={styles.title}>Your Restock Alerts</Text>
          <Text style={styles.sub}>
            We automatically notify you as soon as a manufacturer restores stock for any pickle
            you subscribed to.
          </Text>
        </View>

        {!loading && subscriptions.length === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="notifications-outline"
              title="No restock alerts yet"
              description="When a pickle is marked Out of Stock, tap Notify Me to get alerted as soon as fresh jars return."
              actionLabel="Explore Pickles"
              onAction={() => router.replace('/customer/(tabs)/explore')}
            />
          </View>
        ) : (
          <View style={styles.list}>
            {subscriptions.map((sub) => (
              <Pressable
                key={sub.id}
                onPress={() => router.push(`/customer/product/${sub.productId}` as any)}
                style={[styles.card, WebGlassStyle.card(20)]}
              >
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
                <Image
                  source={getProductImageSource(sub.productImage)}
                  style={styles.thumb}
                  contentFit="cover"
                />
                <View style={styles.copy}>
                  <View style={styles.topRow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {sub.productName}
                    </Text>
                    <StatusBadge
                      label={sub.productIsAvailable ? 'BACK IN STOCK' : sub.status}
                      tone={sub.productIsAvailable ? 'green' : 'amber'}
                    />
                  </View>
                  <Text style={styles.meta}>
                    {sub.productWeight} · {formatINR(sub.productPrice)}
                  </Text>
                  <Text style={styles.statusHint}>
                    {sub.productIsAvailable
                      ? 'Available to order now · Tap to view product'
                      : "Subscribed · We'll notify you when available"}
                  </Text>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    handleRemove(sub.productId, sub.productName);
                  }}
                  hitSlop={8}
                  accessibilityLabel={`Remove alert for ${sub.productName}`}
                >
                  <Ionicons name="trash-outline" size={18} color={Burgundy.creamMuted} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 100,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  introCard: {
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    marginBottom: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  emptyWrap: {
    borderRadius: Radii.xl,
    backgroundColor: CustomerThemePalette.elevatedSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    paddingHorizontal: 8,
  },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: CustomerThemePalette.leafGreen },
  title: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 18, color: Burgundy.creamSoft },
  list: { gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radii.xl,
    backgroundColor: CustomerThemePalette.cardSurface,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    overflow: 'hidden',
    position: 'relative',
  },
  thumb: { width: 58, height: 58, borderRadius: 12, backgroundColor: '#ECFDF5' },
  copy: { flex: 1, gap: 3 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  name: { fontFamily: Fonts.serif, fontSize: 15.5, color: Burgundy.cream, flex: 1 },
  meta: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: Burgundy.goldLight },
  statusHint: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
});
