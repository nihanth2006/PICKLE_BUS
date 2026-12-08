import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Burgundy, Fonts } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { EmptyState } from '@/components/common/EmptyState';
import { ProductTile } from '@/components/cards/ProductTile';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';

export default function CustomerWishlistScreen() {
  const router = useRouter();
  const rawProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const products = useMemo(
    () => projectCustomerProductAvailability(rawProducts, finishedInventoryLots),
    [rawProducts, finishedInventoryLots]
  );
  const wishlistIds = useAppStore((s) => s.wishlistIds);

  const saved = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Wishlist" showBack showCart />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.lead}>
          <Text style={styles.kicker}>{saved.length} SAVED JARS</Text>
          <Text style={styles.title}>Your saved favourites.</Text>
        </View>

        {saved.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title="Your wishlist is empty"
            description="Tap the heart icon on any pickle to save it for later."
            actionLabel="Explore pickles"
            onAction={() => router.push('/customer/(tabs)/explore')}
          />
        ) : (
          <View style={styles.grid}>
            {saved.map((item) => (
              <View key={item.id} style={styles.cell}>
                <ProductTile product={item} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 28 },
  lead: { paddingTop: 14, paddingBottom: 14 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 27, color: Burgundy.cream, marginTop: 4 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  cell: { width: '48.5%' },
});
