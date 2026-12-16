import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SearchBar } from '@/components/common/SearchBar';
import { EmptyState } from '@/components/common/EmptyState';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { formatINR } from '@/utils/format';
import { supabase } from '@/lib/supabase';

export default function NewCustomerExploreStockScreen() {
  const [products, setProducts] = useState<any[]>([]);
  const [releasedJarsByProduct, setReleasedJarsByProduct] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const loadProducts = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data: userRes } = await supabase.auth.getUser();
    const userId = userRes.user?.id;

    const [prodRes, lotsRes] = await Promise.all([
      supabase.from('customer_products').select('*').order('name', { ascending: true }),
      userId
        ? supabase
            .from('finished_inventory_lots')
            .select('product_id, accepted_jars, sold_jars, reserved_jars')
            .eq('owner_id', userId)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (!prodRes.error && prodRes.data) {
      setProducts(prodRes.data);
    }

    const jarTotals: Record<string, number> = {};
    for (const lot of (lotsRes.data as any[]) ?? []) {
      const pid = String(lot.product_id || '');
      const avail = Math.max(
        0,
        Number(lot.accepted_jars ?? 0) - Number(lot.sold_jars ?? 0) - Number(lot.reserved_jars ?? 0)
      );
      jarTotals[pid] = (jarTotals[pid] ?? 0) + avail;
    }
    setReleasedJarsByProduct(jarTotals);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useFocusEffect(
    useCallback(() => {
      loadProducts();
    }, [loadProducts])
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const statusText = p.is_available ? 'available' : 'out of stock';
      const haystack = [
        p.name,
        p.subtitle,
        p.category,
        p.weight_label,
        statusText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [products, searchQuery]);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="8. Customer Explore Stock Update" showBack />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <NewWorkflowStepTopBanner stepNumber={8} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>CUSTOMER EXPLORE · STEP 8</Text>
          <Text style={styles.heroTitle}>Customer Explore Stock Update</Text>
          <Text style={styles.heroSub}>
            Finished quality-approved pickle stock automatically synchronizes with the customer exploration catalog in real-time.
          </Text>
        </View>

        <View style={styles.searchWrap}>
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search pickle name, category, or status..."
          />
        </View>

        {products.length === 0 && !loading ? (
          <EmptyState
            icon="basket-outline"
            title="No customer products found"
            description="Explore catalog products will appear here once synchronized."
          />
        ) : filteredProducts.length === 0 && !loading ? (
          <EmptyState
            icon="search-outline"
            title="No matching pickles found"
            description={`No products matched "${searchQuery.trim()}". Try another pickle name or clear your search.`}
            actionLabel="Clear Search"
            onAction={() => setSearchQuery('')}
          />
        ) : (
          <View style={styles.list}>
            {filteredProducts.map((p) => {
              const isAvailable = Boolean(p.is_available);
              const myReleasedJars = releasedJarsByProduct[String(p.id)] ?? 0;
              return (
                <View key={p.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                  <View style={styles.row}>
                    {p.image ? (
                      <Image source={{ uri: p.image }} style={styles.img} contentFit="cover" />
                    ) : (
                      <View style={[styles.img, styles.imgPlaceholder]}>
                        <Ionicons name="basket" size={24} color={Burgundy.goldLight} />
                      </View>
                    )}
                    <View style={styles.info}>
                      <View style={styles.topInfoRow}>
                        <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                        <StatusBadge label={isAvailable ? 'AVAILABLE' : 'OUT OF STOCK'} tone={isAvailable ? 'green' : 'red'} />
                      </View>
                      <Text style={styles.subtitle} numberOfLines={1}>
                        {p.subtitle || p.category}
                        {myReleasedJars > 0 ? ` · ${myReleasedJars} QA jars released` : ''}
                      </Text>
                      <View style={styles.priceRow}>
                        <Text style={styles.price}>{formatINR(p.price)}</Text>
                        <Text style={styles.weight}>{p.weight_label || '500 g'}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <NewWorkflowStepFooter stepNumber={8} continueLabel="Finish · Return Home" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  searchWrap: { marginBottom: 8 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  img: { width: 64, height: 64, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  imgPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  info: { flex: 1, gap: 4 },
  topInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream, flex: 1, marginRight: 8 },
  subtitle: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  price: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.goldLight },
  weight: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
