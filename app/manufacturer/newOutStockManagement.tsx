import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { getProductImageSource } from '@/data/mock/images';
import { formatINR } from '@/utils/format';
import {
  LiveStockProductSummary,
  newOutOfStockService,
} from '@/services/newOutOfStockService';
import { orderCatalogToExact56 } from '@/services/exploreCarouselEngine';

type PendingConfirmation = {
  targetAvailable: boolean;
};

export default function NewOutStockManagementScreen() {
  const storeProducts = useAppStore((s) => s.customerProducts);
  const finishedInventoryLots = useAppStore((s) => s.finishedInventoryLots);
  const localAvailabilityOverrides = useAppStore((s) => s.localAvailabilityOverrides);
  const setProductAvailabilityLocal = useAppStore((s) => s.setProductAvailabilityLocal);
  const syncLiveProductAvailability = useAppStore((s) => s.syncLiveProductAvailability);
  const showToast = useAppStore((s) => s.showToast);

  const [liveProducts, setLiveProducts] = useState<LiveStockProductSummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const loadLiveAvailability = useCallback(async () => {
    setLoading(true);
    const res = await newOutOfStockService.fetchLiveProducts();
    if (res.ok && res.products.length > 0) {
      setLiveProducts(res.products);
      syncLiveProductAvailability(
        res.products.map((p) => ({
          id: p.id,
          isAvailable: p.isAvailable,
          manualOutOfStock: p.manualOutOfStock,
        }))
      );
    }
    setLoading(false);
  }, [syncLiveProductAvailability]);

  useEffect(() => {
    loadLiveAvailability();
  }, [loadLiveAvailability]);

  // Merge exact 56 canonical products with live Supabase metrics so all 56 products are always available
  const allProducts: LiveStockProductSummary[] = useMemo(() => {
    const canonical56 = orderCatalogToExact56(storeProducts);
    const liveById = new Map<string, LiveStockProductSummary>();
    for (const lp of liveProducts ?? []) {
      liveById.set(lp.id, lp);
    }

    return canonical56.map((prod) => {
      const live = liveById.get(prod.id);
      const localOverride = localAvailabilityOverrides?.[prod.id];
      if (live) {
        const effAvail = localOverride ? localOverride.isAvailable : live.isAvailable;
        const effManual = localOverride ? localOverride.manualOutOfStock : live.manualOutOfStock;
        return {
          ...live,
          isAvailable: effAvail,
          manualOutOfStock: effManual,
          availabilityReason: effAvail ? 'AVAILABLE' : 'MANUAL_OUT_OF_STOCK',
          image: prod.image || live.image,
          weightLabel: prod.weightLabel || live.weightLabel,
          price: prod.price || live.price,
        };
      }
      const lotsForProd = finishedInventoryLots.filter((l) => l.productId === prod.id);
      const sellableJars = lotsForProd.reduce(
        (sum, l) => sum + Math.max(0, l.acceptedJars - l.reservedJars - l.soldJars),
        0
      );
      const isAvail = prod.isAvailable !== false && prod.manualOutOfStock !== true;
      return {
        id: prod.id,
        name: prod.name,
        subtitle: prod.subtitle,
        category: prod.category,
        price: prod.price,
        weightLabel: prod.weightLabel,
        image: prod.image,
        isAvailable: isAvail,
        manualOutOfStock: Boolean(prod.manualOutOfStock || !isAvail),
        availabilityReason: isAvail ? 'AVAILABLE' : 'MANUAL_OUT_OF_STOCK',
        hasTrackedFinishedLots: lotsForProd.length > 0,
        saleableFinishedJars: sellableJars,
        subscriberCount: 0,
      };
    });
  }, [storeProducts, liveProducts, finishedInventoryLots, localAvailabilityOverrides]);

  const selectedProduct = useMemo(
    () => allProducts.find((p) => p.id === selectedProductId) ?? null,
    [allProducts, selectedProductId]
  );

  const outOfStockProducts = useMemo(
    () => allProducts.filter((p) => !p.isAvailable),
    [allProducts]
  );

  const availableCount = allProducts.length - outOfStockProducts.length;
  const totalWaitingSubscribers = useMemo(
    () => allProducts.reduce((sum, p) => sum + (p.subscriberCount || 0), 0),
    [allProducts]
  );

  const filteredPickerProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allProducts;
    return allProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    );
  }, [allProducts, searchQuery]);

  const handleConfirmStatusUpdate = async () => {
    if (!selectedProduct || !pendingConfirm || saving) return;
    const targetAvailable = pendingConfirm.targetAvailable;
    setSaving(true);
    setStatusBanner(null);

    const res = await newOutOfStockService.updateProductAvailability({
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      isAvailable: targetAvailable,
      hasTrackedFinishedLots: selectedProduct.hasTrackedFinishedLots,
      saleableFinishedJars: selectedProduct.saleableFinishedJars,
    });

    setSaving(false);
    setPendingConfirm(null);

    if (!res.ok) {
      setStatusBanner({
        tone: 'error',
        text: res.error || res.message || 'Unable to update stock status.',
      });
      showToast(res.error || res.message);
      return;
    }

    // Immediately sync local Zustand store so Customer Explore reflects the change without delay
    setProductAvailabilityLocal(
      selectedProduct.id,
      targetAvailable,
      !targetAvailable,
      !res.persistedToSupabase
    );
    setLiveProducts((prev) =>
      prev
        ? prev.map((p) =>
            p.id === selectedProduct.id
              ? {
                  ...p,
                  isAvailable: targetAvailable,
                  manualOutOfStock: !targetAvailable,
                  availabilityReason: targetAvailable ? 'AVAILABLE' : 'MANUAL_OUT_OF_STOCK',
                  subscriberCount: targetAvailable ? 0 : p.subscriberCount,
                }
              : p
          )
        : null
    );

    setStatusBanner({
      tone: targetAvailable ? 'success' : 'warning',
      text: res.message,
    });
    showToast(res.message);
    if (res.persistedToSupabase) {
      loadLiveAvailability();
    }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Out of Stock Management" showBack />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header Card with + ADD PRODUCT CTA */}
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>CUSTOMER SHOP AVAILABILITY</Text>
          <Text style={styles.heroTitle} testID="out-of-stock-heading">
            MANAGE PICKLE AVAILABILITY
          </Text>
          <Text style={styles.heroSub}>
            Select any existing pickle product to mark it Out of Stock or restore it to Available.
            Products remain visible to customers with a Notify Me button while unavailable.
          </Text>

          <Pressable
            onPress={() => {
              setSearchQuery('');
              setPickerOpen(true);
            }}
            testID="mfg-add-product-btn"
            accessibilityRole="button"
            style={({ pressed }) => [styles.addProductBtn, pressed && styles.pressed]}
          >
            <Ionicons name="add-circle-outline" size={19} color={BrandPalette.white} />
            <Text style={styles.addProductBtnText}>+ ADD PRODUCT</Text>
          </Pressable>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{availableCount}</Text>
              <Text style={styles.statLabel}>Available</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={[styles.statNumber, outOfStockProducts.length > 0 && styles.statRed]}>
                {outOfStockProducts.length}
              </Text>
              <Text style={styles.statLabel}>Out of Stock</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statNumber}>{totalWaitingSubscribers}</Text>
              <Text style={styles.statLabel}>Notify Alerts</Text>
            </View>
          </View>
        </View>

        {/* Live Confirmation / Feedback Banner */}
        {statusBanner ? (
          <View
            style={[
              styles.feedbackBanner,
              statusBanner.tone === 'error'
                ? styles.feedbackError
                : statusBanner.tone === 'warning'
                ? styles.feedbackWarning
                : styles.feedbackSuccess,
            ]}
            testID="mfg-stock-feedback-banner"
          >
            <Ionicons
              name={
                statusBanner.tone === 'error'
                  ? 'alert-circle'
                  : statusBanner.tone === 'warning'
                  ? 'ban-outline'
                  : 'checkmark-circle'
              }
              size={20}
              color={
                statusBanner.tone === 'error'
                  ? '#DC2626'
                  : statusBanner.tone === 'warning'
                  ? '#D97706'
                  : BrandPalette.emeraldDark
              }
            />
            <Text style={styles.feedbackText}>{statusBanner.text}</Text>
          </View>
        ) : null}

        {/* Selected Product Action Card */}
        {selectedProduct ? (
          <View
            style={[styles.selectedCard, WebGlassStyle.elevated(24)]}
            testID="mfg-selected-product-card"
          >
            <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.26} />
            <View style={styles.selectedHeaderRow}>
              <Text style={styles.selectedKicker}>SELECTED PRODUCT</Text>
              <Pressable
                onPress={() => {
                  setSelectedProductId(null);
                  setPendingConfirm(null);
                }}
                hitSlop={8}
              >
                <Text style={styles.changeLink}>Change Product</Text>
              </Pressable>
            </View>

            <View style={styles.selectedRow}>
              <Image
                source={getProductImageSource(selectedProduct.image)}
                style={styles.selectedImg}
                contentFit="cover"
              />
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={styles.selectedName} testID="mfg-selected-product-name">
                  Selected Product: {selectedProduct.name}
                </Text>
                <Text style={styles.selectedSub}>
                  {selectedProduct.category} · {selectedProduct.weightLabel} ·{' '}
                  {formatINR(selectedProduct.price)}
                </Text>
                <View style={styles.statusInlineRow}>
                  <Text style={styles.currentStatusLabel}>Current Status:</Text>
                  <StatusBadge
                    label={selectedProduct.isAvailable ? 'AVAILABLE' : 'OUT OF STOCK'}
                    tone={selectedProduct.isAvailable ? 'green' : 'red'}
                  />
                </View>
                {selectedProduct.subscriberCount > 0 ? (
                  <Text style={styles.subscriberHint}>
                    {selectedProduct.subscriberCount} customer
                    {selectedProduct.subscriberCount === 1 ? '' : 's'} waiting for restock alert
                  </Text>
                ) : null}
              </View>
            </View>

            {/* In-App Confirmation Step */}
            {pendingConfirm ? (
              <View style={styles.confirmBox} testID="mfg-confirm-action-box">
                <Text style={styles.confirmTitle}>
                  {pendingConfirm.targetAvailable
                    ? `Confirm: Mark ${selectedProduct.name} Available?`
                    : `Confirm: Mark ${selectedProduct.name} Out of Stock?`}
                </Text>
                <Text style={styles.confirmBody}>
                  {pendingConfirm.targetAvailable
                    ? 'Customers will be able to purchase this pickle immediately, and subscribed customers will be notified.'
                    : 'Customers will still see this pickle in Explore, but Add to Cart and checkout will be disabled with a [Notify Me] button.'}
                </Text>
                <View style={styles.confirmBtnRow}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Cancel"
                      variant="secondary"
                      compact
                      fullWidth
                      disabled={saving}
                      onPress={() => setPendingConfirm(null)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={saving ? 'Saving...' : 'Confirm Action'}
                      compact
                      fullWidth
                      loading={saving}
                      onPress={handleConfirmStatusUpdate}
                      testID="mfg-confirm-submit-btn"
                    />
                  </View>
                </View>
              </View>
            ) : (
              <View style={styles.dualActionRow}>
                <Pressable
                  onPress={() => setPendingConfirm({ targetAvailable: false })}
                  disabled={!selectedProduct.isAvailable}
                  testID="mfg-mark-out-of-stock-btn"
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.markOutBtn,
                    !selectedProduct.isAvailable && styles.actionDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="ban-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.markOutBtnText}>MARK OUT OF STOCK</Text>
                </Pressable>

                <Pressable
                  onPress={() => setPendingConfirm({ targetAvailable: true })}
                  disabled={selectedProduct.isAvailable}
                  testID="mfg-mark-available-btn"
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.markAvailBtn,
                    selectedProduct.isAvailable && styles.actionDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="checkmark-circle-outline" size={16} color={BrandPalette.white} />
                  <Text style={styles.markAvailBtnText}>MARK AVAILABLE</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        {/* Currently Out of Stock Products List */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Currently Out of Stock ({outOfStockProducts.length})</Text>
          <Text style={styles.sectionSub}>Tap any product to restore availability</Text>
        </View>

        {outOfStockProducts.length === 0 ? (
          <View style={[styles.allAvailableCard, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
            <Ionicons name="checkmark-done-circle-outline" size={28} color={BrandPalette.emerald} />
            <Text style={styles.allAvailableTitle}>All 56 Pickle Products Are Available</Text>
            <Text style={styles.allAvailableSub}>
              Click + ADD PRODUCT above whenever you run out of stock for a pickle variety.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {outOfStockProducts.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => {
                  setSelectedProductId(p.id);
                  setPendingConfirm(null);
                }}
                testID={`out-of-stock-row-${p.id}`}
                style={({ pressed }) => [styles.card, WebGlassStyle.card(20), pressed && styles.pressed]}
              >
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.18} />
                <View style={styles.row}>
                  <Image
                    source={getProductImageSource(p.image)}
                    style={styles.img}
                    contentFit="cover"
                  />
                  <View style={styles.info}>
                    <View style={styles.topInfoRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <StatusBadge label="OUT OF STOCK" tone="red" />
                    </View>
                    <Text style={styles.subtitle} numberOfLines={1}>
                      {p.category} · {p.weightLabel} · {formatINR(p.price)}
                    </Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.notifyCountText}>
                        {p.subscriberCount > 0
                          ? `${p.subscriberCount} customer alert(s) waiting`
                          : 'Visible with [Notify Me] in Customer Explore'}
                      </Text>
                      <Text style={styles.actionHint}>Manage →</Text>
                    </View>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Product Selector Modal (+ ADD PRODUCT) showing all 56 existing pickle products */}
      <Modal
        visible={pickerOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalKicker}>SELECT EXISTING PICKLE ({allProducts.length})</Text>
                <Text style={styles.modalTitle}>Select Pickle Product</Text>
              </View>
              <Pressable
                onPress={() => setPickerOpen(false)}
                testID="mfg-close-picker-btn"
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close product selector"
              >
                <Ionicons name="close" size={20} color={Burgundy.cream} />
              </Pressable>
            </View>

            <View style={styles.modalSearchWrap}>
              <Ionicons name="search" size={16} color={Burgundy.creamMuted} />
              <TextInput
                style={styles.modalSearchInput}
                placeholder="Search by pickle name (e.g. Chicken Pickle, Avakaya)..."
                placeholderTextColor={BrandPalette.textMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                testID="mfg-product-search-input"
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={17} color={Burgundy.creamMuted} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {filteredPickerProducts.length === 0 && !loading ? (
                <EmptyState
                  icon="search-outline"
                  title="No matching pickle found"
                  description="Try searching Chicken Pickle, Guntur Mirchi, Andhra Avakaya, Mango, Lemon, or Gongura."
                />
              ) : (
                filteredPickerProducts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setSelectedProductId(p.id);
                      setPendingConfirm(null);
                      setPickerOpen(false);
                    }}
                    testID={`mfg-picker-item-${p.id}`}
                    style={({ pressed }) => [styles.pickerRow, pressed && styles.pressed]}
                  >
                    <Image
                      source={getProductImageSource(p.image)}
                      style={styles.pickerImg}
                      contentFit="cover"
                    />
                    <View style={styles.pickerInfo}>
                      <Text style={styles.pickerName} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Text style={styles.pickerMeta} numberOfLines={1}>
                        {p.category} · {p.weightLabel} · {formatINR(p.price)}
                      </Text>
                    </View>
                    <StatusBadge
                      label={p.isAvailable ? 'AVAILABLE' : 'OUT OF STOCK'}
                      tone={p.isAvailable ? 'green' : 'red'}
                    />
                  </Pressable>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 112,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1.1,
    color: Burgundy.goldLight,
  },
  heroTitle: {
    fontFamily: Fonts.serif,
    fontSize: 23,
    color: Burgundy.cream,
  },
  heroSub: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    color: Burgundy.creamSoft,
    lineHeight: 18,
  },
  addProductBtn: {
    marginTop: 4,
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  addProductBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    letterSpacing: 0.5,
    color: BrandPalette.white,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statNumber: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: BrandPalette.blue,
  },
  statRed: {
    color: '#DC2626',
  },
  statLabel: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10.5,
    color: BrandPalette.textSecondary,
    marginTop: 2,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: Radii.lg,
    borderWidth: 1,
    marginBottom: 14,
  },
  feedbackSuccess: {
    backgroundColor: BrandPalette.emeraldSoft,
    borderColor: BrandPalette.emerald,
  },
  feedbackWarning: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  feedbackError: {
    backgroundColor: '#FEE2E2',
    borderColor: '#EF4444',
  },
  feedbackText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: BrandPalette.textDark,
  },
  selectedCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 14,
    borderWidth: 1.5,
    borderColor: Burgundy.gold,
    marginBottom: 18,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  selectedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectedKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: Burgundy.goldLight,
    letterSpacing: 1,
  },
  changeLink: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.goldLight,
    textDecorationLine: 'underline',
  },
  selectedRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  selectedImg: {
    width: 68,
    height: 68,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassDark,
  },
  selectedName: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: Burgundy.cream,
  },
  selectedSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: Burgundy.creamSoft,
  },
  statusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  currentStatusLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
  },
  subscriberHint: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#B45309',
  },
  dualActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  markOutBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.pill,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#B91C1C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  markOutBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.white,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  markAvailBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.pill,
    backgroundColor: BrandPalette.emerald,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  markAvailBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: BrandPalette.white,
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  actionDisabled: {
    opacity: 0.38,
  },
  confirmBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: BrandPalette.blue,
    padding: 14,
    gap: 8,
  },
  confirmTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: BrandPalette.blue,
  },
  confirmBody: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: BrandPalette.textSecondary,
  },
  confirmBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  sectionHeader: {
    marginBottom: 10,
    gap: 2,
  },
  sectionTitle: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    color: Burgundy.cream,
  },
  sectionSub: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: Burgundy.creamMuted,
  },
  allAvailableCard: {
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    padding: 22,
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  allAvailableTitle: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    color: Burgundy.cream,
    textAlign: 'center',
  },
  allAvailableSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.creamSoft,
    textAlign: 'center',
    lineHeight: 18,
  },
  list: { gap: 10 },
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
  img: { width: 58, height: 58, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  info: { flex: 1, gap: 4 },
  topInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontFamily: Fonts.serif, fontSize: 16, color: Burgundy.cream, flex: 1 },
  subtitle: { fontFamily: Fonts.sans, fontSize: 11.5, color: Burgundy.creamSoft },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  notifyCountText: { fontFamily: Fonts.sansMedium, fontSize: 11, color: '#B45309', flex: 1 },
  actionHint: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: BrandPalette.blue },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    backgroundColor: BrandPalette.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 2,
    borderColor: BrandPalette.blue,
    maxHeight: '88%',
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 24,
    ...Shadows.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: BrandPalette.blue,
  },
  modalTitle: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    color: BrandPalette.textDark,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  modalSearchInput: {
    flex: 1,
    color: BrandPalette.textDark,
    fontFamily: Fonts.sans,
    fontSize: 13.5,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}),
  },
  modalScroll: {
    maxHeight: 520,
  },
  modalScrollContent: {
    gap: 8,
    paddingBottom: 16,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: Radii.lg,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  pickerImg: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: BrandPalette.warmCream,
  },
  pickerInfo: {
    flex: 1,
    gap: 2,
  },
  pickerName: {
    fontFamily: Fonts.serif,
    fontSize: 15,
    color: BrandPalette.textDark,
  },
  pickerMeta: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: BrandPalette.textSecondary,
  },
});
