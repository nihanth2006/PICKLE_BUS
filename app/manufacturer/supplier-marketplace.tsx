import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import { evaluateMarketplaceListingsForBuyer } from '@/services/fpoRankingEngine';
import { FpoProductListing, MarketplaceListingMatchEvaluation } from '@/types';
import { formatINR, formatWeight } from '@/utils/format';
import { translateCategory, translateStatus, useTranslation } from '@/lib/i18n';

type SortKey = 'match' | 'price_asc' | 'verified' | 'stock_desc';
const CATEGORIES = ['All', 'Fruit & vegetables', 'Spices', 'Oil', 'Salt & herbs'];

function defaultDeliveryDateIso(days = 5): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function SupplierMarketplaceScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const procurementRequests = useAppStore((s) => s.procurementRequests);
  const marketplaceListings = useAppStore((s) => s.marketplaceListings);
  const listingMatches = useAppStore((s) => s.listingMatches);
  const fpoQuotes = useAppStore((s) => s.fpoQuotes);
  const marketplaceLoading = useAppStore((s) => s.marketplaceLoading);
  const marketplaceDataError = useAppStore((s) => s.marketplaceDataError);
  const marketplaceMigrationPending = useAppStore((s) => s.marketplaceMigrationPending);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);
  const requestSupplyFromListingAction = useAppStore((s) => s.requestSupplyFromListingAction);
  const createPoFromListingAction = useAppStore((s) => s.createPoFromListingAction);
  const showToast = useAppStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('match');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Modals
  const [inspectTarget, setInspectTarget] = useState<MarketplaceListingMatchEvaluation | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [quoteTarget, setQuoteTarget] = useState<MarketplaceListingMatchEvaluation | null>(null);
  const [poTarget, setPoTarget] = useState<MarketplaceListingMatchEvaluation | null>(null);

  // Modal Form States
  const [qtyStr, setQtyStr] = useState('500');
  const [targetPriceStr, setTargetPriceStr] = useState('42');
  const [deliveryDate, setDeliveryDate] = useState(defaultDeliveryDateIso(5));
  const [deliveryAddress, setDeliveryAddress] = useState(
    manufacturerProfile?.manufacturingUnitAddress ||
      manufacturerProfile?.businessAddress ||
      'Jeedimetla Industrial Area, Hyderabad, Telangana'
  );
  const [freightStr, setFreightStr] = useState('2500');
  const [paymentTerms, setPaymentTerms] = useState('50% advance · Balance within 15 days');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    loadMarketplaceData();
  }, [loadMarketplaceData, customerUser?.id, manufacturerProfile?.status]);

  const avatarText = useMemo(() => {
    const name = manufacturerProfile?.companyName || 'SL';
    return (
      name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'SL'
    );
  }, [manufacturerProfile?.companyName]);

  const evaluatedListings = useMemo(
    () => evaluateMarketplaceListingsForBuyer(marketplaceListings, procurementRequests),
    [marketplaceListings, procurementRequests]
  );

  const filteredListings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = evaluatedListings.filter((ev) => {
      if (selectedCategory !== 'All' && ev.listing.category !== selectedCategory) return false;
      if (onlyMatched && !ev.isMatch) return false;
      if (!q) return true;
      return (
        ev.listing.rawMaterial.toLowerCase().includes(q) ||
        ev.listing.qualityGrade.toLowerCase().includes(q) ||
        ev.listing.fpoName.toLowerCase().includes(q) ||
        ev.listing.origin.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.listing.pricePerUnit - b.listing.pricePerUnit;
      if (sortBy === 'stock_desc') return b.listing.availableQuantity - a.listing.availableQuantity;
      if (sortBy === 'verified') {
        const av = a.listing.verificationStatus === 'Verified' ? 1 : 0;
        const bv = b.listing.verificationStatus === 'Verified' ? 1 : 0;
        if (av !== bv) return bv - av;
      }
      if (a.isMatch !== b.isMatch) return a.isMatch ? -1 : 1;
      return b.score - a.score;
    });
  }, [evaluatedListings, selectedCategory, onlyMatched, query, sortBy]);

  const compareItems = useMemo(
    () => evaluatedListings.filter((ev) => compareIds.includes(ev.listing.id)),
    [evaluatedListings, compareIds]
  );

  const toggleCompare = (listingId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(listingId)) return prev.filter((id) => id !== listingId);
      if (prev.length >= 3) {
        showToast('Select up to 3 listings to compare side-by-side');
        return prev;
      }
      return [...prev, listingId];
    });
  };

  const openQuoteModal = (ev: MarketplaceListingMatchEvaluation) => {
    const suggestedQty = ev.matchedRequest
      ? Math.min(ev.matchedRequest.requiredQuantity, ev.listing.availableQuantity)
      : Math.min(500, ev.listing.availableQuantity);
    setQtyStr(String(Math.max(ev.listing.minOrderQuantity, suggestedQty)));
    setTargetPriceStr(
      String(ev.matchedRequest?.maxPricePerUnit ?? ev.listing.pricePerUnit)
    );
    setDeliveryDate(ev.matchedRequest?.requiredDeliveryDate || defaultDeliveryDateIso(5));
    setPaymentTerms('50% advance · Balance within 15 days');
    setNote(
      `Inquiry for ${ev.listing.rawMaterial} (${ev.listing.qualityGrade}) lot ${ev.listing.lotId}.`
    );
    setModalError(null);
    setQuoteTarget(ev);
  };

  const openPoModal = (ev: MarketplaceListingMatchEvaluation) => {
    if (ev.listing.verificationStatus !== 'Verified') {
      showToast('Direct POs are blocked until FPO is verified. Use Request Supply instead.');
      return;
    }
    const suggestedQty = ev.matchedRequest
      ? Math.min(ev.matchedRequest.requiredQuantity, ev.listing.availableQuantity)
      : Math.min(500, ev.listing.availableQuantity);
    setQtyStr(String(Math.max(1, suggestedQty)));
    setDeliveryDate(ev.matchedRequest?.requiredDeliveryDate || defaultDeliveryDateIso(5));
    setDeliveryAddress(
      ev.matchedRequest?.deliveryAddress ||
        manufacturerProfile?.manufacturingUnitAddress ||
        'Jeedimetla Industrial Area, Hyderabad, Telangana'
    );
    setFreightStr('2500');
    setPaymentTerms('50% advance · Balance within 15 days');
    setModalError(null);
    setPoTarget(ev);
  };

  const handleConfirmQuote = async () => {
    if (!quoteTarget) return;
    setModalError(null);
    const qty = Math.round(Number(qtyStr) || 0);
    const price = Math.round(Number(targetPriceStr) || 0);
    if (qty <= 0 || price <= 0) {
      setModalError('Enter a valid quantity and target price above zero.');
      return;
    }
    setSubmitting(true);
    const res = await requestSupplyFromListingAction({
      listing: quoteTarget.listing,
      quantity: qty,
      targetPrice: price,
      deliveryBy: deliveryDate,
      paymentTerms,
      notes: note,
      requestId: quoteTarget.matchedRequest?.id,
    });
    setSubmitting(false);
    if (!res.ok) {
      setModalError(res.error ?? 'Failed to send supply request');
      return;
    }
    setQuoteTarget(null);
  };

  const handleConfirmPO = async () => {
    if (!poTarget) return;
    setModalError(null);
    const qty = Math.round(Number(qtyStr) || 0);
    const freight = Math.max(0, Math.round(Number(freightStr) || 0));
    if (qty <= 0) {
      setModalError('Order quantity must be greater than zero.');
      return;
    }
    if (qty > poTarget.listing.availableQuantity) {
      setModalError(
        `Requested quantity (${qty}) exceeds available stock (${poTarget.listing.availableQuantity} ${poTarget.listing.unit}).`
      );
      return;
    }
    if (deliveryAddress.trim().length < 5) {
      setModalError('Enter a valid plant delivery address.');
      return;
    }
    setSubmitting(true);
    const res = await createPoFromListingAction({
      listing: poTarget.listing,
      quantity: qty,
      deliveryBy: deliveryDate,
      deliveryAddress: deliveryAddress.trim(),
      deliveryCharge: freight,
      paymentTerms,
      requestId: poTarget.matchedRequest?.id,
    });
    setSubmitting(false);
    if (!res.ok) {
      setModalError(res.error ?? 'Unable to issue purchase order');
      return;
    }
    setPoTarget(null);
  };

  const openMediaUrl = (url: string) => {
    if (!url) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    Linking.openURL(url).catch(() => {});
  };

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.supplierMarketplace')} showBack avatarText={avatarText} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={30} />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>{t('manufacturer.procurement.marketplaceHeroKicker')}</Text>
              <Text style={styles.heroTitle}>{t('manufacturer.procurement.marketplaceHeroTitle')}</Text>
            </View>
            <Button
              title={t('actions.refresh')}
              compact
              variant="secondary"
              onPress={() => loadMarketplaceData()}
            />
          </View>
          <Text style={styles.heroSub}>
            {t('manufacturer.dashboard.browseMarketplaceFallback')}
          </Text>
        </View>

        {marketplaceMigrationPending && (
          <View style={styles.warnBanner}>
            <Ionicons name="server-outline" size={18} color={Burgundy.goldLight} />
            <Text style={styles.warnBannerText}>
              Run <Text style={{ fontFamily: Fonts.sansBold }}>supabase/two_way_marketplace_migration.sql</Text> in Supabase SQL Editor to load live marketplace listings and atomic POs.
            </Text>
          </View>
        )}

        {marketplaceDataError && !marketplaceMigrationPending && (
          <View style={[styles.errBox, { marginTop: 12, justifyContent: 'space-between' }]}>
            <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
            <Text style={styles.errText}>
              Unable to load live marketplace listings: {marketplaceDataError}
            </Text>
            <Button
              title="Retry"
              compact
              variant="secondary"
              onPress={() => loadMarketplaceData()}
            />
          </View>
        )}

        {/* Targeted Match Alerts Banner */}
        {listingMatches.length > 0 && (
          <View style={styles.matchBanner}>
            <FrostedBackdrop variant="elevated" intensity={26} />
            <Ionicons name="sparkles" size={18} color={Burgundy.goldLight} />
            <View style={{ flex: 1 }}>
              <Text style={styles.matchBannerTitle}>
                {listingMatches.length} FPO offer{listingMatches.length === 1 ? '' : 's'} matched your open procurement requests
              </Text>
              <Text style={styles.matchBannerSub} numberOfLines={2}>
                Latest: {listingMatches[0].fpoName} · {listingMatches[0].rawMaterial} (Score{' '}
                {listingMatches[0].matchScore}/100)
              </Text>
            </View>
            <Pressable
              onPress={() => setOnlyMatched((v) => !v)}
              style={styles.matchFilterChip}
            >
              <Text style={styles.matchFilterText}>
                {onlyMatched ? 'Show All' : 'Filter Matched'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Search & Filters */}
        <View style={styles.searchWrap}>
          <FrostedBackdrop variant="input" intensity={20} />
          <Ionicons name="search-outline" size={18} color={Burgundy.creamMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('manufacturer.procurement.searchMarketplace')}
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.searchInput}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={17} color={Burgundy.creamMuted} />
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                  {translateCategory(cat)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.sortRow}>
          <Pressable
            onPress={() => setOnlyMatched((v) => !v)}
            style={[styles.matchToggleBtn, onlyMatched && styles.matchToggleBtnActive]}
          >
            <Ionicons
              name={onlyMatched ? 'checkbox' : 'square-outline'}
              size={14}
              color={onlyMatched ? Burgundy.cream : Burgundy.goldLight}
            />
            <Text style={[styles.matchToggleText, onlyMatched && { color: Burgundy.cream }]}>
              {t('manufacturer.procurement.scoreLabel')}
            </Text>
          </Pressable>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}
          >
            {(
              [
                ['match', t('manufacturer.procurement.scoreLabel')],
                ['price_asc', t('manufacturer.procurement.priceScore')],
                ['verified', t('manufacturer.procurement.qualityScore')],
                ['stock_desc', t('manufacturer.procurement.availableQty')],
              ] as const
            ).map(([k, lbl]) => (
              <Pressable
                key={k}
                onPress={() => setSortBy(k)}
                style={[styles.sortChip, sortBy === k && styles.sortChipActive]}
              >
                <Text style={[styles.sortChipText, sortBy === k && styles.sortChipTextActive]}>
                  {lbl}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Compare Bar */}
        {compareIds.length >= 2 && (
          <View style={styles.compareBar}>
            <FrostedBackdrop variant="elevated" intensity={26} />
            <Text style={styles.compareBarText}>
              {t('manufacturer.procurement.compareSelected', { count: compareIds.length })}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Pressable onPress={() => setCompareIds([])}>
                <Text style={styles.clearLink}>{t('actions.reset')}</Text>
              </Pressable>
              <Button
                title={t('manufacturer.procurement.compareSelected', { count: compareIds.length })}
                variant="turmeric"
                compact
                onPress={() => setCompareOpen(true)}
              />
            </View>
          </View>
        )}

        {/* Loading */}
        {marketplaceLoading && evaluatedListings.length === 0 && (
          <View style={styles.loadingCard}>
            <FrostedBackdrop />
            <ActivityIndicator size="small" color={Burgundy.gold} />
            <Text style={styles.loadingText}>{t('actions.loading')}</Text>
          </View>
        )}

        {/* Empty State */}
        {!marketplaceLoading && !marketplaceDataError && filteredListings.length === 0 && (
          <EmptyState
            icon="storefront-outline"
            title={t('supplier.inventory.emptyTitle')}
            description={t('manufacturer.dashboard.browseMarketplaceFallback')}
            actionLabel={t('manufacturer.procurement.openRfqRanking')}
            onAction={() => router.push('/manufacturer/quotation-comparison')}
          />
        )}

        {/* Active Listings */}
        {filteredListings.map((ev) => {
          const item: FpoProductListing = ev.listing;
          const isVerified = item.verificationStatus === 'Verified';
          const isCompared = compareIds.includes(item.id);
          const photoUrl = item.productImages[0]?.url;

          return (
            <View
              key={item.id}
              style={[styles.offerCard, ev.isMatch && styles.offerCardMatched]}
            >
              <FrostedBackdrop />
              <View style={styles.offerTop}>
                {photoUrl ? (
                  <Image source={{ uri: photoUrl }} style={styles.thumb} />
                ) : (
                  <View style={styles.thumbFallback}>
                    <Ionicons name="leaf" size={22} color={Burgundy.goldLight} />
                  </View>
                )}

                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.materialTitle} numberOfLines={1}>
                      {item.rawMaterial}
                    </Text>
                    {ev.isMatch && (
                      <StatusBadge label={`MATCH ${ev.score}/100`} tone="green" />
                    )}
                  </View>
                  <Text style={styles.gradeSub} numberOfLines={1}>
                    {item.qualityGrade} · {item.category}
                  </Text>
                  <View style={styles.fpoRow}>
                    <Text style={styles.fpoName} numberOfLines={1}>
                      {item.fpoName}
                    </Text>
                    <StatusBadge
                      label={translateStatus(item.verificationStatus || 'Pending')}
                      tone={isVerified ? 'green' : 'amber'}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.metricsGrid}>
                <View style={styles.metricTile}>
                  <Text style={styles.mLbl}>{t('supplier.inventory.rate')}</Text>
                  <Text style={styles.mPrice}>
                    {formatINR(item.pricePerUnit)}/{item.unit}
                  </Text>
                </View>
                <View style={styles.metricTile}>
                  <Text style={styles.mLbl}>{t('manufacturer.procurement.availableQty')}</Text>
                  <Text style={styles.mVal}>
                    {formatWeight(item.availableQuantity, item.unit)}
                  </Text>
                </View>
                <View style={styles.metricTile}>
                  <Text style={styles.mLbl}>{t('manufacturer.procurement.deliveryWindow')}</Text>
                  <Text style={styles.mVal} numberOfLines={1}>
                    {item.expectedDeliveryLabel}
                  </Text>
                </View>
                <View style={styles.metricTile}>
                  <Text style={styles.mLbl}>{t('manufacturer.procurement.minOrder')}</Text>
                  <Text style={styles.mVal}>{item.expiresAt}</Text>
                </View>
              </View>

              <Text style={styles.metaText} numberOfLines={2}>
                {item.origin} · {item.pickupDeliveryLocations.join(', ') || item.origin} · {item.qualityCertificates.length} COA
              </Text>

              {ev.matchedRequest && (
                <View style={styles.matchNote}>
                  <Ionicons name="checkmark-circle" size={14} color={Burgundy.mintText} />
                  <Text style={styles.matchNoteText} numberOfLines={2}>
                    {formatWeight(ev.matchedRequest.requiredQuantity, ev.matchedRequest.unit)} {ev.matchedRequest.rawMaterial} — {ev.summary}
                  </Text>
                </View>
              )}

              {!isVerified && (
                <View style={styles.unverifiedGateNote}>
                  <Ionicons name="lock-closed-outline" size={14} color={Burgundy.goldLight} />
                  <Text style={styles.unverifiedGateText}>
                    {t('manufacturer.procurement.blockedUnverifiedTip')}
                  </Text>
                </View>
              )}

              <View style={styles.cardActions}>
                <View style={{ flex: 1 }}>
                  <Button
                    title={t('manufacturer.procurement.requestQuoteBtn')}
                    compact
                    variant="secondary"
                    onPress={() => openQuoteModal(ev)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title={isVerified ? t('manufacturer.procurement.issuePoBtn') : t('statuses.BLOCKED')}
                    compact
                    disabled={!isVerified || item.availableQuantity <= 0}
                    onPress={() => openPoModal(ev)}
                  />
                </View>
              </View>

              <View style={styles.cardSecondaryRow}>
                <Pressable onPress={() => setInspectTarget(ev)} style={styles.linkBtn}>
                  <Ionicons name="document-text-outline" size={14} color={Burgundy.goldLight} />
                  <Text style={styles.linkText}>{t('manufacturer.procurement.fpoModals.fpoProfileTitle')}</Text>
                </Pressable>

                <Pressable
                  onPress={() => toggleCompare(item.id)}
                  style={[styles.cmpBtn, isCompared && styles.cmpBtnActive]}
                >
                  <Ionicons
                    name={isCompared ? 'checkbox' : 'square-outline'}
                    size={14}
                    color={isCompared ? Burgundy.cream : Burgundy.goldLight}
                  />
                  <Text style={[styles.cmpText, isCompared && styles.cmpTextActive]}>
                    {t('manufacturer.procurement.compareSelected', { count: compareIds.length })}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        {/* Active Quote Negotiations Section */}
        {fpoQuotes.length > 0 && (
          <>
            <SectionTitle title={`${t('manufacturer.screens.quotationComparison')} (${fpoQuotes.length})`} />
            {fpoQuotes.slice(0, 8).map((q) => {
              const linkedListing = marketplaceListings.find((l) => l.id === q.listingId);
              const linkedEval = evaluatedListings.find((e) => e.listing.id === q.listingId);
              const canConvertToPo =
                (q.status === 'QUOTED' || q.status === 'ACCEPTED') &&
                linkedListing &&
                linkedListing.verificationStatus === 'Verified';
              return (
                <View key={q.id} style={styles.quoteCard}>
                  <FrostedBackdrop />
                  <View style={styles.quoteTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fpoName}>{q.fpoName}</Text>
                      <Text style={styles.materialTitle}>
                        {q.rawMaterial} · {formatWeight(q.quantity, q.unit)}
                      </Text>
                    </View>
                    <StatusBadge
                      label={translateStatus(q.status)}
                      tone={
                        q.status === 'ACCEPTED' || q.status === 'CONVERTED_TO_PO'
                          ? 'green'
                          : q.status === 'DECLINED'
                          ? 'red'
                          : 'blue'
                      }
                    />
                  </View>
                  <Text style={styles.metaText}>
                    {q.quotedPricePerUnit
                      ? `${formatINR(q.quotedPricePerUnit)}/${q.unit}`
                      : `${formatINR(q.targetPricePerUnit ?? 0)}/${q.unit}`}{' '}
                    · {q.deliveryBy}
                  </Text>
                  {q.notes ? <Text style={styles.metaText}>{q.notes}</Text> : null}
                  {canConvertToPo && linkedEval && (
                    <Button
                      title={t('manufacturer.procurement.issuePoBtn')}
                      compact
                      onPress={() => openPoModal(linkedEval)}
                    />
                  )}
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      {/* Inspect Profile, Photos & Certificates Modal */}
      <Modal
        visible={Boolean(inspectTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setInspectTarget(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setInspectTarget(null)}>
          <Pressable style={styles.sheetLarge} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            {inspectTarget && (
              <>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalKicker}>FPO LISTING & QUALITY DOSSIER</Text>
                    <Text style={styles.modalTitle}>
                      {inspectTarget.listing.rawMaterial} · {inspectTarget.listing.fpoName}
                    </Text>
                    <Text style={styles.modalSub}>
                      Lot {inspectTarget.listing.lotId} · {inspectTarget.listing.origin}
                    </Text>
                  </View>
                  <Pressable onPress={() => setInspectTarget(null)} style={styles.closeBtn}>
                    <Ionicons name="close" size={20} color={Burgundy.cream} />
                  </Pressable>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {inspectTarget.listing.productImages.length > 0 && (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      {inspectTarget.listing.productImages.map((img, i) => (
                        <Pressable key={`${img.path}-${i}`} onPress={() => openMediaUrl(img.url)}>
                          <Image source={{ uri: img.url }} style={styles.galleryImg} />
                        </Pressable>
                      ))}
                    </ScrollView>
                  )}

                  <View style={styles.detailBox}>
                    <FrostedBackdrop />
                    <Text style={styles.detailHead}>Commercial & Harvest Terms</Text>
                    <Text style={styles.detailText}>
                      Grade: {inspectTarget.listing.qualityGrade}{'\n'}
                      Rate: {formatINR(inspectTarget.listing.pricePerUnit)}/{inspectTarget.listing.unit}{'\n'}
                      Available: {formatWeight(inspectTarget.listing.availableQuantity, inspectTarget.listing.unit)} (MOQ {inspectTarget.listing.minOrderQuantity} {inspectTarget.listing.unit}){'\n'}
                      Harvest Available: {inspectTarget.listing.harvestAvailableDate} · Expires: {inspectTarget.listing.expiresAt}{'\n'}
                      Delivery: {inspectTarget.listing.expectedDeliveryLabel} · Serves: {inspectTarget.listing.pickupDeliveryLocations.join(', ')}
                    </Text>
                    {inspectTarget.listing.description ? (
                      <Text style={[styles.detailText, { marginTop: 4 }]}>
                        {inspectTarget.listing.description}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.detailBox}>
                    <FrostedBackdrop />
                    <Text style={styles.detailHead}>
                      Quality Certificates ({inspectTarget.listing.qualityCertificates.length})
                    </Text>
                    {inspectTarget.listing.qualityCertificates.length === 0 ? (
                      <Text style={styles.metaText}>No certificate attachments uploaded with this lot.</Text>
                    ) : (
                      inspectTarget.listing.qualityCertificates.map((cert, i) => (
                        <Pressable
                          key={`${cert.path}-${i}`}
                          onPress={() => openMediaUrl(cert.url)}
                          style={styles.certRow}
                        >
                          <Ionicons name="shield-checkmark" size={16} color={Burgundy.goldLight} />
                          <Text style={styles.certLink} numberOfLines={1}>
                            {cert.name}
                          </Text>
                          <Ionicons name="open-outline" size={14} color={Burgundy.goldLight} />
                        </Pressable>
                      ))
                    )}
                  </View>
                </ScrollView>

                <View style={styles.cardActions}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Request Supply"
                      variant="secondary"
                      compact
                      onPress={() => {
                        const target = inspectTarget;
                        setInspectTarget(null);
                        openQuoteModal(target);
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      title={
                        inspectTarget.listing.verificationStatus === 'Verified'
                          ? 'Issue Direct PO'
                          : 'PO Blocked'
                      }
                      compact
                      disabled={inspectTarget.listing.verificationStatus !== 'Verified'}
                      onPress={() => {
                        const target = inspectTarget;
                        setInspectTarget(null);
                        openPoModal(target);
                      }}
                    />
                  </View>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Compare Modal */}
      <Modal
        visible={compareOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCompareOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setCompareOpen(false)}>
          <Pressable style={styles.sheetLarge} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalKicker}>SIDE-BY-SIDE MARKETPLACE COMPARE</Text>
                <Text style={styles.modalTitle}>Comparing {compareItems.length} FPO Offers</Text>
              </View>
              <Pressable onPress={() => setCompareOpen(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={Burgundy.cream} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.compareRow}>
                {compareItems.map((ev) => (
                  <View key={ev.listing.id} style={styles.compareCol}>
                    <FrostedBackdrop />
                    <Text style={styles.fpoName}>{ev.listing.fpoName}</Text>
                    <Text style={styles.materialTitle}>{ev.listing.rawMaterial}</Text>
                    {[
                      ['Price', `${formatINR(ev.listing.pricePerUnit)}/${ev.listing.unit}`],
                      ['Available', formatWeight(ev.listing.availableQuantity, ev.listing.unit)],
                      ['Grade', ev.listing.qualityGrade],
                      ['Delivery', ev.listing.expectedDeliveryLabel],
                      ['Verified', ev.listing.verificationStatus || 'Pending'],
                      ['Certificates', String(ev.listing.qualityCertificates.length)],
                      ['Match Score', `${ev.score}/100`],
                    ].map(([lbl, val]) => (
                      <View key={lbl} style={styles.cmpLine}>
                        <Text style={styles.mLbl}>{lbl}</Text>
                        <Text style={styles.mVal}>{val}</Text>
                      </View>
                    ))}
                    <Button
                      title="Request Supply"
                      compact
                      variant="secondary"
                      onPress={() => {
                        setCompareOpen(false);
                        openQuoteModal(ev);
                      }}
                      style={{ marginTop: 8 }}
                    />
                  </View>
                ))}
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Request Supply / Quote Negotiation Modal */}
      <Modal
        visible={Boolean(quoteTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setQuoteTarget(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setQuoteTarget(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            {quoteTarget && (
              <>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.supplyInquiryTitle')}</Text>
                    <Text style={styles.modalTitle}>{quoteTarget.listing.fpoName}</Text>
                    <Text style={styles.modalSub}>
                      {quoteTarget.listing.rawMaterial} · {formatINR(quoteTarget.listing.pricePerUnit)}/{quoteTarget.listing.unit}
                    </Text>
                  </View>
                  <Pressable onPress={() => setQuoteTarget(null)} style={styles.closeBtn}>
                    <Ionicons name="close" size={20} color={Burgundy.cream} />
                  </Pressable>
                </View>

                {modalError ? (
                  <View style={styles.errBox}>
                    <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
                    <Text style={styles.errText}>{modalError}</Text>
                  </View>
                ) : null}

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>
                      {t('manufacturer.procurement.fpoModals.qtyField', { unit: quoteTarget.listing.unit })}
                    </Text>
                    <TextInput
                      value={qtyStr}
                      onChangeText={(v) => setQtyStr(v.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>
                      {t('manufacturer.procurement.fpoModals.targetPriceField', { unit: quoteTarget.listing.unit })}
                    </Text>
                    <TextInput
                      value={targetPriceStr}
                      onChangeText={(v) => setTargetPriceStr(v.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.deliveryByField')}</Text>
                    <TextInput
                      value={deliveryDate}
                      onChangeText={setDeliveryDate}
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.paymentTermsField')}</Text>
                    <TextInput
                      value={paymentTerms}
                      onChangeText={setPaymentTerms}
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View>
                  <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.notesField')}</Text>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    multiline
                    placeholderTextColor={Burgundy.creamMuted}
                    style={[styles.input, { height: 74, textAlignVertical: 'top', paddingTop: 10 }]}
                  />
                </View>

                <Button
                  title={submitting ? t('actions.loading') : t('manufacturer.procurement.fpoModals.sendSupplyReqBtn')}
                  loading={submitting}
                  disabled={submitting}
                  fullWidth
                  onPress={handleConfirmQuote}
                />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Direct PO Modal (Verified FPOs only) */}
      <Modal
        visible={Boolean(poTarget)}
        transparent
        animationType="slide"
        onRequestClose={() => setPoTarget(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setPoTarget(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            {poTarget && (
              <>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.issuePoTitle')}</Text>
                    <Text style={styles.modalTitle}>{poTarget.listing.fpoName}</Text>
                    <Text style={styles.modalSub}>
                      {poTarget.listing.rawMaterial} · {formatINR(poTarget.listing.pricePerUnit)}/{poTarget.listing.unit}
                    </Text>
                  </View>
                  <Pressable onPress={() => setPoTarget(null)} style={styles.closeBtn}>
                    <Ionicons name="close" size={20} color={Burgundy.cream} />
                  </Pressable>
                </View>

                {modalError ? (
                  <View style={styles.errBox}>
                    <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
                    <Text style={styles.errText}>{modalError}</Text>
                  </View>
                ) : null}

                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>
                      {t('manufacturer.procurement.fpoModals.qtyField', { unit: poTarget.listing.unit })} ({poTarget.listing.availableQuantity})
                    </Text>
                    <TextInput
                      value={qtyStr}
                      onChangeText={(v) => setQtyStr(v.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>{t('supplier.quotations.freightField')}</Text>
                    <TextInput
                      value={freightStr}
                      onChangeText={(v) => setFreightStr(v.replace(/[^0-9]/g, ''))}
                      keyboardType="numeric"
                      placeholderTextColor={Burgundy.creamMuted}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View>
                  <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.deliveryAddressField')}</Text>
                  <TextInput
                    value={deliveryAddress}
                    onChangeText={setDeliveryAddress}
                    placeholderTextColor={Burgundy.creamMuted}
                    style={styles.input}
                  />
                </View>

                <View style={styles.summaryStrip}>
                  <FrostedBackdrop variant="elevated" intensity={24} />
                  <View>
                    <Text style={styles.mLbl}>{t('manufacturer.procurement.fpoModals.estimatedTotal')}</Text>
                    <Text style={styles.metaText}>{deliveryDate}</Text>
                  </View>
                  <Text style={styles.summaryVal}>
                    {formatINR(
                      (Math.round(Number(qtyStr) || 0) * poTarget.listing.pricePerUnit) +
                        Math.max(0, Math.round(Number(freightStr) || 0))
                    )}
                  </Text>
                </View>

                <Button
                  title={submitting ? t('actions.loading') : t('manufacturer.procurement.fpoModals.confirmPoBtn')}
                  loading={submitting}
                  disabled={submitting}
                  fullWidth
                  onPress={handleConfirmPO}
                />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 40,
  },
  heroCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(24),
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  warnBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
  },
  warnBannerText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, lineHeight: 16 },
  matchBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(20),
  },
  matchBannerTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  matchBannerSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, marginTop: 2 },
  matchFilterChip: {
    backgroundColor: Burgundy.chilliRed,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
  },
  matchFilterText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  searchWrap: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.input(18),
  },
  searchInput: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 13, color: Burgundy.cream },
  chipsRow: { gap: 8, paddingVertical: 10 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(14),
  },
  filterPillActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  filterPillText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamSoft },
  filterPillTextActive: { color: Burgundy.cream },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  matchToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(14),
  },
  matchToggleBtnActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  matchToggleText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(14),
  },
  sortChipActive: { backgroundColor: Burgundy.goldSoft, borderColor: Burgundy.gold },
  sortChipText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamMuted },
  sortChipTextActive: { color: Burgundy.goldLight },
  compareBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 10,
    marginBottom: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(20),
  },
  compareBarText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  clearLink: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  loadingCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  loadingText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamMuted },
  offerCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 12,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  offerCardMatched: { borderColor: Burgundy.gold, borderWidth: 1.5 },
  offerTop: { flexDirection: 'row', gap: 11, alignItems: 'flex-start' },
  thumb: { width: 58, height: 58, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  thumbFallback: {
    width: 58,
    height: 58,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  materialTitle: { flex: 1, fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  gradeSub: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  fpoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  fpoName: { flexShrink: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
  },
  metricTile: { width: '47%', gap: 2 },
  mLbl: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.5 },
  mPrice: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.goldLight, fontVariant: ['tabular-nums'] },
  mVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  metaText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, lineHeight: 16 },
  matchNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.3)',
    borderRadius: Radii.sm,
    padding: 8,
  },
  matchNoteText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.mintText },
  unverifiedGateNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.sm,
    padding: 8,
  },
  unverifiedGateText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.goldLight },
  cardActions: { flexDirection: 'row', gap: 8 },
  cardSecondaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  cmpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  cmpBtnActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  cmpText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  cmpTextActive: { color: Burgundy.cream },
  quoteCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 13,
    marginBottom: 10,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  quoteTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.72)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    maxHeight: '88%',
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(28),
  },
  sheetLarge: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    maxHeight: '90%',
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(28),
  },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  modalKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: Burgundy.goldLight },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream, marginTop: 2 },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryImg: { width: 120, height: 96, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  detailBox: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  detailHead: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  detailText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  certRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    padding: 8,
  },
  certLink: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  compareRow: { flexDirection: 'row', gap: 12, paddingBottom: 8 },
  compareCol: {
    width: 195,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  cmpLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.md,
    padding: 10,
  },
  errText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  row2: { flexDirection: 'row', gap: 10 },
  fieldLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.cream, marginBottom: 4 },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 11,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  summaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 12,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(20),
  },
  summaryVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.goldLight, fontVariant: ['tabular-nums'] },
});
