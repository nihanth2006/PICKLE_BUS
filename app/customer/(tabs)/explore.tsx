import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { FilterChips } from '@/components/common/FilterChips';
import { EmptyState } from '@/components/common/EmptyState';
import { ProductTile } from '@/components/cards/ProductTile';
import { projectCustomerProductAvailability } from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';

const FILTER_OPTIONS = [
  'All',
  'Mango',
  'Lemon',
  'Chilli',
  'Vegetable',
  'Gongura',
  'Fruit',
  'Non-Veg',
  'Special',
  'Spicy',
  'Under ₹200',
];
const SORT_OPTIONS = ['Popular', 'Price: Low', 'Rating'] as const;

export default function CustomerExploreScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const rawProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const products = useMemo(
    () => projectCustomerProductAvailability(rawProducts, finishedInventoryLots),
    [rawProducts, finishedInventoryLots]
  );

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [sortBy, setSortBy] = useState<(typeof SORT_OPTIONS)[number]>('Popular');

  useEffect(() => {
    if (params.category && FILTER_OPTIONS.includes(params.category)) {
      setFilter(params.category);
    }
  }, [params.category]);

  const filtered = products
    .filter((p) => {
      const matchesQ = (p.name + p.subtitle + p.maker + p.category)
        .toLowerCase()
        .includes(query.toLowerCase());
      if (!matchesQ) return false;
      if (filter === 'All') return true;
      if (filter === 'Spicy') return p.spiceLevel === 'Spicy' || p.spiceLevel === 'Extra spicy';
      if (filter === 'Under ₹200') return p.price < 200;
      return p.category === filter;
    })
    .sort((a, b) => {
      if (sortBy === 'Price: Low') return a.price - b.price;
      if (sortBy === 'Rating') return b.rating - a.rating;
      return b.reviewsCount - a.reviewsCount;
    });

  return (
    <BurgundyCanvas themeKey="explore">
      <TopBar title="Explore" showCart />
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.columnWrapper}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View>
            <View style={styles.lead}>
              <Text style={styles.kicker}>DISCOVER YOUR NEXT FAVOURITE</Text>
              <Text style={styles.title}>Pickles for every palate.</Text>
            </View>

            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder="Search by product, flavour or maker"
            />

            <FilterChips options={FILTER_OPTIONS} selected={filter} onSelect={setFilter} />

            <View style={styles.sortRow}>
              <Text style={styles.countText}>{filtered.length} pickles found</Text>
              <Pressable
                onPress={() => {
                  const idx = SORT_OPTIONS.indexOf(sortBy);
                  setSortBy(SORT_OPTIONS[(idx + 1) % SORT_OPTIONS.length]);
                }}
                style={styles.sortBtn}
              >
                <Ionicons name="swap-vertical" size={14} color={Burgundy.goldLight} />
                <Text style={styles.sortText}>Sort: {sortBy}</Text>
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            title="No matching pickles"
            description="Try a different spice level, ingredient, or clear filters."
            actionLabel="Reset filters"
            onAction={() => {
              setQuery('');
              setFilter('All');
            }}
          />
        }
        renderItem={({ item }) => (
          <View style={styles.gridCell}>
            <ProductTile product={item} />
          </View>
        )}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 118 },
  lead: { paddingTop: 14, paddingBottom: 4 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 27, color: Burgundy.cream, marginTop: 4 },
  sortRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 10,
  },
  countText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  gridCell: {
    width: '48.5%',
  },
});
