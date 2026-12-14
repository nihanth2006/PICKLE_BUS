import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Input } from '@/components/common/Input';
import { Button } from '@/components/common/Button';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import {
  computeStockLeft,
  getIngredientUnitMeta,
  ManufacturerHubRequirement,
  SupplierHubIngredient,
  validateRequirementInput,
} from '@/services/newSupplierHubRules';
import { newSupplierHubService } from '@/services/newSupplierHubService';
import { formatINR } from '@/utils/format';

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function NewSupplierIngredientDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ listingId?: string }>();
  const listingId = typeof params.listingId === 'string' ? params.listingId : '';
  const showToast = useAppStore((s) => s.showToast);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  const [listing, setListing] = useState<SupplierHubIngredient | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedReq, setSubmittedReq] = useState<ManufacturerHubRequirement | null>(null);

  const [requiredQuantityKg, setRequiredQuantityKg] = useState('');
  const [desiredPurchaseDate, setDesiredPurchaseDate] = useState(addDaysIso(1));
  const [desiredDeliveryDate, setDesiredDeliveryDate] = useState(addDaysIso(5));
  const [requiredQualityGrade, setRequiredQualityGrade] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState(
    [
      manufacturerProfile?.manufacturingUnitAddress || manufacturerProfile?.businessAddress,
      manufacturerProfile?.city,
      manufacturerProfile?.state,
    ]
      .filter(Boolean)
      .join(', ')
  );
  const [additionalRequirements, setAdditionalRequirements] = useState('');

  const loadListing = useCallback(async () => {
    if (!listingId) {
      setErrorMsg('Missing ingredient listing ID.');
      setLoading(false);
      return;
    }
    const res = await newSupplierHubService.getListingById(listingId);
    if (!res.ok || !res.listing) {
      setErrorMsg(res.error || 'Unable to load ingredient listing.');
      setLoading(false);
      return;
    }
    setListing(res.listing);
    setRequiredQualityGrade((prev) => prev || res.listing!.qualityGrade);
    setLoading(false);
  }, [listingId]);

  useEffect(() => {
    loadListing();
  }, [loadListing]);

  const unitMeta = getIngredientUnitMeta(listing?.ingredientCategory);
  const stockLeft = listing
    ? computeStockLeft(listing.availableQuantityKg, listing.soldQuantityKg)
    : 0;
  const isSoldOut =
    !listing || !listing.isActive || listing.stockStatus === 'Sold Out' || stockLeft <= 0;

  const handleSubmitRequirement = async () => {
    if (!listing) return;
    setErrorMsg(null);
    const check = validateRequirementInput(
      {
        ingredientListingId: listing.id,
        requiredQuantityKg: Number(requiredQuantityKg),
        desiredPurchaseDate,
        desiredDeliveryDate,
        requiredQualityGrade,
        manufacturerDeliveryLocation: deliveryLocation,
        additionalRequirements,
      },
      listing
    );

    if (!check.ok) {
      setErrorMsg(check.error);
      showToast(check.error);
      return;
    }

    setSubmitting(true);
    const res = await newSupplierHubService.submitRequirement({
      ...check.data,
      selectedSupplierUserId: listing.supplierUserId,
    });
    setSubmitting(false);
    if (!res.ok || !res.requirement) {
      setErrorMsg(res.error || 'Unable to submit ingredient requirement.');
      showToast(res.error || 'Unable to submit ingredient requirement.');
      return;
    }

    setSubmittedReq(res.requirement);
    showToast(`Private requirement sent directly to ${listing.supplierBusinessName}.`);
  };

  const openChat = (req?: ManufacturerHubRequirement | null) => {
    if (!listing) return;
    router.push({
      pathname: '/manufacturer/newManufacturerChatConversation',
      params: {
        listingId: listing.id,
        requirementId: req?.id || '',
        requestId: req?.id || '',
        supplierId: listing.supplierUserId,
        ingredientName: listing.ingredientName,
        requestedQty: String(req?.requiredQuantityKg ?? stockLeft),
        purchaseDate: req?.desiredPurchaseDate || '',
        deliveryDate: req?.desiredDeliveryDate || '',
        godownName: listing.godownName,
        supplierCity: listing.city,
        supplierState: listing.state,
      },
    });
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={listing?.ingredientName || 'Ingredient Details'} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <Text style={styles.loadingText}>Loading raw ingredient listing...</Text>
        ) : !listing ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errorText}>{errorMsg || 'Listing not found.'}</Text>
          </View>
        ) : (
          <>
            {listing.imageUrls.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {listing.imageUrls.map((img) => (
                  <Image key={img.url} source={{ uri: img.url }} style={styles.heroImg} resizeMode="cover" />
                ))}
              </ScrollView>
            )}

            <View style={[styles.card, WebGlassStyle.elevated(24)]}>
              <FrostedBackdrop intensity={28} variant="elevated" />
              <View style={styles.rowBetween}>
                <Text style={styles.kicker}>{listing.ingredientCategory}</Text>
                <StatusBadge
                  label={isSoldOut ? 'SOLD OUT' : listing.stockStatus.toUpperCase()}
                  tone={isSoldOut ? 'red' : listing.stockStatus === 'Reserved' ? 'amber' : 'green'}
                />
              </View>
              <Text style={styles.title}>{listing.ingredientName}</Text>
              <Text style={styles.supplierTitle}>{listing.supplierBusinessName}</Text>

              <View style={styles.metricsRow}>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>AVAILABLE</Text>
                  <Text style={styles.metricVal}>
                    {listing.availableQuantityKg.toLocaleString('en-IN')} {unitMeta.shortUnit}
                  </Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>STOCK LEFT</Text>
                  <Text style={styles.metricVal}>
                    {stockLeft.toLocaleString('en-IN')} {unitMeta.shortUnit}
                  </Text>
                </View>
                <View style={styles.metricBox}>
                  <Text style={styles.metricLabel}>PRICE</Text>
                  <Text style={styles.metricVal}>
                    {listing.pricePerKg != null
                      ? `${formatINR(listing.pricePerKg)}/${unitMeta.shortUnit}`
                      : 'Negotiable'}
                  </Text>
                </View>
              </View>

              <Text style={styles.metaText}>Quality Grade: {listing.qualityGrade}</Text>
              {listing.customQualitySpecs ? (
                <Text style={styles.metaText}>Specifications: {listing.customQualitySpecs}</Text>
              ) : null}
              <Text style={styles.metaText}>Available From: {listing.availableFromDate}</Text>
              {listing.description ? <Text style={styles.descText}>{listing.description}</Text> : null}
            </View>

            <SectionTitle title="Physical Godown / Warehouse Location" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" />
              <Text style={styles.godownName}>{listing.godownName}</Text>
              <Text style={styles.metaText}>{listing.godownAddress}</Text>
              <Text style={styles.locHighlight}>
                {listing.city}, {listing.state} {listing.postalCode ? `· ${listing.postalCode}` : ''}
              </Text>
              <Button
                title="Contact Supplier in Private Business Chat"
                variant="chilli"
                compact
                leftIcon={<Ionicons name="chatbubbles-outline" size={16} color={Burgundy.cream} />}
                onPress={() => openChat(submittedReq)}
              />
            </View>

            <SectionTitle title="Submit Ingredient Requirement / Enquiry" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" />
              {errorMsg && (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={18} color={Burgundy.redText} />
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              )}

              {isSoldOut ? (
                <View style={styles.soldOutBanner}>
                  <Ionicons name="close-circle-outline" size={18} color={Burgundy.redText} />
                  <Text style={styles.soldOutText}>
                    This listing is Sold Out / inactive and cannot accept procurement enquiries. You can still message the supplier to ask about the next harvest schedule.
                  </Text>
                </View>
              ) : submittedReq ? (
                <View style={styles.successBox}>
                  <Ionicons name="checkmark-circle-outline" size={20} color={Burgundy.goldLight} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.successTitle}>Requirement Sent to Supplier</Text>
                    <Text style={styles.metaText}>
                      Requested {submittedReq.requiredQuantityKg}{' '}
                      {getIngredientUnitMeta(listing.ingredientCategory).shortUnit} · Status:{' '}
                      {submittedReq.status.toUpperCase()}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <Button
                        title="Open Chat With Supplier"
                        variant="chilli"
                        compact
                        onPress={() => openChat(submittedReq)}
                      />
                      <Button
                        title="View My Requests"
                        variant="secondary"
                        compact
                        onPress={() => router.push('/manufacturer/newMyIngredientRequests')}
                      />
                    </View>
                  </View>
                </View>
              ) : (
                <>
                  <View style={styles.stockLeftCallout}>
                    <Ionicons name="information-circle-outline" size={18} color={Burgundy.goldLight} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.stockLeftCalloutTitle}>
                        {stockLeft.toLocaleString('en-IN')} {unitMeta.shortUnit} Stock Left
                      </Text>
                      <Text style={styles.stockLeftCalloutSub}>
                        Before choosing your quantity, note that only {stockLeft.toLocaleString('en-IN')} {unitMeta.shortUnit} is left (Available {listing.availableQuantityKg.toLocaleString('en-IN')} {unitMeta.shortUnit} − Sold {listing.soldQuantityKg.toLocaleString('en-IN')} {unitMeta.shortUnit}).
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.noteInfo}>
                    Submitting an enquiry will not deduct supplier stock. Stock is updated only after explicit Supplier confirmation.
                  </Text>
                  <Input
                    label={`Required Quantity (${unitMeta.pluralLabel}) * (Max ${stockLeft} ${unitMeta.shortUnit})`}
                    value={requiredQuantityKg}
                    onChangeText={setRequiredQuantityKg}
                    keyboardType="decimal-pad"
                    placeholder={`Enter up to ${stockLeft} ${unitMeta.shortUnit}`}
                  />
                  <View style={styles.row2}>
                    <View style={{ flex: 1 }}>
                      <Input
                        label="Desired Purchase Date (YYYY-MM-DD) *"
                        value={desiredPurchaseDate}
                        onChangeText={setDesiredPurchaseDate}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Input
                        label="Desired Delivery Date (YYYY-MM-DD) *"
                        value={desiredDeliveryDate}
                        onChangeText={setDesiredDeliveryDate}
                      />
                    </View>
                  </View>
                  <Input
                    label="Required Quality Grade"
                    value={requiredQualityGrade}
                    onChangeText={setRequiredQualityGrade}
                    placeholder="e.g. Grade A"
                  />
                  <Input
                    label="Manufacturer Delivery Location *"
                    value={deliveryLocation}
                    onChangeText={setDeliveryLocation}
                    placeholder="Plant address, city, state"
                  />
                  <Input
                    label="Additional Requirements (optional)"
                    value={additionalRequirements}
                    onChangeText={setAdditionalRequirements}
                    multiline
                    placeholder="Moisture tolerance, crates/gunny bags, unloading window..."
                  />
                  <Button
                    title="Submit Ingredient Requirement"
                    loading={submitting}
                    onPress={handleSubmitRequirement}
                  />
                </>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 90,
    gap: 14,
  },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.creamMuted, textAlign: 'center', padding: 28 },
  heroImg: { width: 220, height: 150, borderRadius: 16, backgroundColor: Burgundy.glassDark },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.7 },
  title: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream },
  supplierTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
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
  metricVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  metaText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  descText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream, lineHeight: 18 },
  godownName: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  locHighlight: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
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
  soldOutBanner: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.redText,
    backgroundColor: 'rgba(120, 18, 18, 0.45)',
  },
  soldOutText: { flex: 1, fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream, lineHeight: 17 },
  successBox: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.glassDark,
  },
  successTitle: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  stockLeftCallout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    backgroundColor: Burgundy.goldSoft,
  },
  stockLeftCalloutTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
  },
  stockLeftCalloutSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: Burgundy.creamSoft,
    lineHeight: 16,
  },
  noteInfo: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, lineHeight: 16 },
});
