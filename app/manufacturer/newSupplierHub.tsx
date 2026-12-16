import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { SearchBar } from '@/components/common/SearchBar';
import { FilterChips } from '@/components/common/FilterChips';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { SectionTitle } from '@/components/common/SectionTitle';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { newSupplierHubService } from '@/services/newSupplierHubService';
import {
  computeStockLeft,
  getIngredientUnitMeta,
  INGREDIENT_CATEGORIES,
  QUALITY_GRADE_OPTIONS,
  SupplierHubIngredient,
  buildLocationComparison,
  filterAndSortHubIngredients,
} from '@/services/newSupplierHubRules';
import { formatINR } from '@/utils/format';

export default function NewManufacturerSupplierHubScreen() {
  const router = useRouter();

  const [listings, setListings] = useState<SupplierHubIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [migrationMessage, setMigrationMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [qualityGrade, setQualityGrade] = useState('All');
  const [minAvailableKgText, setMinAvailableKgText] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [maxPriceText, setMaxPriceText] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'lowest_price' | 'highest_stock'>('newest');
  const [includeSoldOut, setIncludeSoldOut] = useState(true);

  const loadMarketplace = useCallback(async () => {
    setErrorMsg(null);
    const res = await newSupplierHubService.getMarketplace({ includeSoldOut: true });
    if (res.migrationPending) {
      setMigrationPending(true);
      setMigrationMessage(
        res.error || 'Execute supabase/new_supplier_hub_migration.sql in Supabase Dashboard SQL Editor.'
      );
      setLoading(false);
      return;
    }
    setMigrationPending(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to load Supplier Hub marketplace.');
      setLoading(false);
      return;
    }
    setListings(res.listings ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMarketplace();
  }, [loadMarketplace]);

  useFocusEffect(
    useCallback(() => {
      loadMarketplace();
    }, [loadMarketplace])
  );

  const filteredListings = useMemo(
    () =>
      filterAndSortHubIngredients(listings, {
        search,
        category,
        qualityGrade,
        minAvailableKg: minAvailableKgText ? Number(minAvailableKgText) : 0,
        city: cityFilter,
        state: stateFilter,
        maxPricePerKg: maxPriceText ? Number(maxPriceText) : undefined,
        sortBy,
        includeSoldOut,
      }),
    [
      listings,
      search,
      category,
      qualityGrade,
      minAvailableKgText,
      cityFilter,
      stateFilter,
      maxPriceText,
      sortBy,
      includeSoldOut,
    ]
  );

  const locationComparison = useMemo(
    () => buildLocationComparison(filteredListings),
    [filteredListings]
  );

  const openChatWithSupplier = (item: SupplierHubIngredient) => {
    const stockLeft = computeStockLeft(item.availableQuantityKg, item.soldQuantityKg);
    router.push({
      pathname: '/manufacturer/newManufacturerChatConversation',
      params: {
        listingId: item.id,
        supplierId: item.supplierUserId,
        ingredientName: item.ingredientName,
        requestedQty: String(stockLeft),
        godownName: item.godownName,
        supplierCity: item.city,
        supplierState: item.state,
      },
    });
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="1. Supplier Request" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <NewWorkflowStepTopBanner stepNumber={1} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.26} />
          <Text style={styles.heroKicker}>VERIFIED SUPPLIER & FPO RAW MATERIALS</Text>
          <Text style={styles.heroTitle}>Discover Ingredients by Location & Stock</Text>
          <Text style={styles.heroSub}>
            Compare real-time godown availability across cities and states, submit procurement enquiries, or open a private 1-to-1 Business Chat.
          </Text>
          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <Button
                title="My Requests"
                compact
                leftIcon={<Ionicons name="list-outline" size={16} color={Burgundy.creamBtnText} />}
                onPress={() => router.push('/manufacturer/newMyIngredientRequests')}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title="Business Chat"
                variant="secondary"
                compact
                leftIcon={<Ionicons name="chatbubbles-outline" size={16} color={Burgundy.cream} />}
                onPress={() => router.push('/manufacturer/newManufacturerChatInbox')}
              />
            </View>
          </View>
        </View>

        {migrationPending && (
          <View style={styles.noticeCard}>
            <Ionicons name="construct-outline" size={20} color={Burgundy.goldLight} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeTitle}>Supabase Schema Setup Required</Text>
              <Text style={styles.noticeBody}>{migrationMessage}</Text>
            </View>
          </View>
        )}

        {errorMsg && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search ingredient, supplier, godown, city, state..."
          rightLabel="Clear"
          onRightPress={() => {
            setSearch('');
            setCategory('All');
            setQualityGrade('All');
            setMinAvailableKgText('');
            setCityFilter('');
            setStateFilter('');
            setMaxPriceText('');
          }}
        />

        <View style={[styles.filterCard, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" />
          <Text style={styles.filterLabel}>Category</Text>
          <FilterChips
            options={['All', ...INGREDIENT_CATEGORIES]}
            selected={category}
            onSelect={setCategory}
          />
          <Text style={styles.filterLabel}>Quality Grade</Text>
          <FilterChips
            options={['All', ...QUALITY_GRADE_OPTIONS]}
            selected={qualityGrade}
            onSelect={setQualityGrade}
          />

          <View style={styles.filterRow2}>
            <View style={{ flex: 1, minWidth: 130 }}>
              <Input
                label="City Filter"
                value={cityFilter}
                onChangeText={setCityFilter}
                placeholder="e.g. Chittoor"
              />
            </View>
            <View style={{ flex: 1, minWidth: 130 }}>
              <Input
                label="State Filter"
                value={stateFilter}
                onChangeText={setStateFilter}
                placeholder="e.g. Andhra Pradesh"
              />
            </View>
          </View>

          <View style={styles.filterRow2}>
            <View style={{ flex: 1, minWidth: 130 }}>
              <Input
                label="Min Available (KG)"
                value={minAvailableKgText}
                onChangeText={setMinAvailableKgText}
                keyboardType="numeric"
                placeholder="e.g. 500"
              />
            </View>
            <View style={{ flex: 1, minWidth: 130 }}>
              <Input
                label="Max Price / KG (INR)"
                value={maxPriceText}
                onChangeText={setMaxPriceText}
                keyboardType="numeric"
                placeholder="e.g. 85"
              />
            </View>
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.filterLabel}>Sort Order</Text>
            <Pressable
              onPress={() => setIncludeSoldOut((v) => !v)}
              style={styles.togglePill}
            >
              <Text style={styles.toggleText}>
                {includeSoldOut ? 'Showing Sold Out' : 'Available Only'}
              </Text>
            </Pressable>
          </View>
          <FilterChips
            options={['newest', 'lowest_price', 'highest_stock']}
            selected={sortBy}
            onSelect={(v) => setSortBy(v as any)}
            getLabel={(opt) =>
              opt === 'lowest_price'
                ? 'Lowest Price'
                : opt === 'highest_stock'
                ? 'Highest Stock'
                : 'Newest'
            }
          />
        </View>

        {/* Multi-location availability comparison strip */}
        {locationComparison.length > 0 && (
          <>
            <SectionTitle title="Multi-Location Availability Comparison" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {locationComparison.map((loc) => (
                <Pressable
                  key={`${loc.city}-${loc.state}`}
                  onPress={() => {
                    setCityFilter(loc.city);
                    setStateFilter(loc.state);
                  }}
                  style={[styles.locCompareCard, WebGlassStyle.card(18)]}
                >
                  <FrostedBackdrop intensity={22} variant="default" />
                  <Text style={styles.locTitle}>{loc.city}</Text>
                  <Text style={styles.locState}>{loc.state}</Text>
                  <Text style={styles.locKg}>{loc.totalAvailableKg.toLocaleString('en-IN')} kg</Text>
                  <Text style={styles.locMeta}>
                    {loc.suppliersCount} supplier{loc.suppliersCount === 1 ? '' : 's'} ·{' '}
                    {loc.lowestPricePerKg != null ? `From ${formatINR(loc.lowestPricePerKg)}/kg` : 'Negotiable'}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        )}

        <SectionTitle title={`Available Raw Materials (${filteredListings.length})`} />

        {loading ? (
          <Text style={styles.loadingText}>Loading Supplier Hub inventory...</Text>
        ) : filteredListings.length === 0 ? (
          <EmptyState
            icon="leaf-outline"
            title="No matching ingredients found"
            description="Try adjusting your City, State, minimum KG, or category filters."
          />
        ) : (
          <View style={styles.grid}>
            {filteredListings.map((item) => {
              const thumb = item.imageUrls[0]?.url;
              const unitMeta = getIngredientUnitMeta(item.ingredientCategory);
              const stockLeft = computeStockLeft(item.availableQuantityKg, item.soldQuantityKg);
              const isSoldOut = item.stockStatus === 'Sold Out' || stockLeft <= 0;
              const tone = isSoldOut
                ? 'red'
                : item.stockStatus === 'Reserved'
                ? 'amber'
                : 'green';
              return (
                <View key={item.id} style={[styles.listingCard, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={22} variant="default" />
                  <View style={styles.cardTop}>
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
                    ) : (
                      <View style={styles.thumbPlaceholder}>
                        <Ionicons name="leaf-outline" size={24} color={Burgundy.goldLight} />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.catText}>{item.ingredientCategory}</Text>
                        <StatusBadge
                          label={isSoldOut ? 'SOLD OUT' : item.stockStatus.toUpperCase()}
                          tone={tone}
                        />
                      </View>
                      <Text style={styles.itemTitle}>{item.ingredientName}</Text>
                      <Text style={styles.supplierText}>{item.supplierBusinessName}</Text>
                    </View>
                  </View>

                  <View style={styles.metricsRow}>
                    <View style={styles.metricBox}>
                      <Text style={styles.metricLabel}>STOCK LEFT</Text>
                      <Text style={styles.metricVal}>
                        {stockLeft.toLocaleString('en-IN')} {unitMeta.shortUnit}
                      </Text>
                    </View>
                    <View style={styles.metricBox}>
                      <Text style={styles.metricLabel}>GRADE</Text>
                      <Text style={styles.metricVal}>{item.qualityGrade}</Text>
                    </View>
                    <View style={styles.metricBox}>
                      <Text style={styles.metricLabel}>PRICE</Text>
                      <Text style={styles.metricVal}>
                        {item.pricePerKg != null
                          ? `${formatINR(item.pricePerKg)}/${unitMeta.shortUnit}`
                          : 'Negotiable'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.stockLeftNotice, isSoldOut && styles.stockLeftNoticeSoldOut]}>
                    <Ionicons
                      name={isSoldOut ? 'alert-circle-outline' : 'information-circle-outline'}
                      size={15}
                      color={isSoldOut ? Burgundy.redText : Burgundy.goldLight}
                    />
                    <Text style={styles.stockLeftNoticeText}>
                      {isSoldOut
                        ? `No stock left (0 ${unitMeta.shortUnit}) · Available ${item.availableQuantityKg.toLocaleString('en-IN')} ${unitMeta.shortUnit} − Sold ${item.soldQuantityKg.toLocaleString('en-IN')} ${unitMeta.shortUnit}`
                        : `Stock Left: ${stockLeft.toLocaleString('en-IN')} ${unitMeta.shortUnit} (Available ${item.availableQuantityKg.toLocaleString('en-IN')} ${unitMeta.shortUnit} − Sold ${item.soldQuantityKg.toLocaleString('en-IN')} ${unitMeta.shortUnit})`}
                    </Text>
                  </View>

                  <View style={styles.godownBox}>
                    <Ionicons name="business-outline" size={14} color={Burgundy.goldLight} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.godownTitle}>{item.godownName}</Text>
                      <Text style={styles.godownAddr}>
                        {item.godownAddress} · {item.city}, {item.state}
                      </Text>
                      <Text style={styles.availDate}>Available from {item.availableFromDate}</Text>
                    </View>
                  </View>

                  <View style={styles.btnRow}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={isSoldOut ? 'View Details' : 'View Details & Request'}
                        compact
                        onPress={() =>
                          router.push({
                            pathname: '/manufacturer/newSupplierIngredientDetails',
                            params: { listingId: item.id },
                          })
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Contact Supplier"
                        variant="chilli"
                        compact
                        leftIcon={<Ionicons name="chatbubble-outline" size={14} color={Burgundy.cream} />}
                        onPress={() => openChatWithSupplier(item)}
                      />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <NewWorkflowStepFooter stepNumber={1} continueLabel="Next: Material Receiving" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 1020,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 90,
    gap: 14,
  },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  noticeCard: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glassDark,
  },
  noticeTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  noticeBody: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.35)',
  },
  errorText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  filterCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  filterLabel: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  filterRow2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  togglePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glassDark,
  },
  toggleText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  locCompareCard: {
    minWidth: 170,
    padding: 12,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glassElevated,
    gap: 3,
    overflow: 'hidden',
    position: 'relative',
  },
  locTitle: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream },
  locState: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  locKg: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight, marginTop: 2 },
  locMeta: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 24 },
  grid: { gap: 12 },
  listingCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: Burgundy.glassDark },
  thumbPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catText: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  itemTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  supplierText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  metricBox: { flex: 1, alignItems: 'center', gap: 2 },
  metricLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted },
  metricVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  stockLeftNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.goldSoft,
  },
  stockLeftNoticeSoldOut: {
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(140, 20, 20, 0.28)',
  },
  stockLeftNoticeText: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: Burgundy.cream,
    lineHeight: 16,
  },
  godownBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  godownTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  godownAddr: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  availDate: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
