import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { FilterChips } from '@/components/common/FilterChips';
import { SectionTitle } from '@/components/common/SectionTitle';
import { useAppStore } from '@/store/useAppStore';
import { b2bSupabaseRepository } from '@/data/repositories/b2bSupabaseRepository';
import { pickLocalFile, uploadFpoMarketplaceMedia } from '@/lib/supabaseStorage';
import {
  COMMON_RAW_MATERIALS,
  isListingActiveAndUnexpired,
  matchListingToOpenRequests,
} from '@/services/fpoRankingEngine';
import {
  FpoProductListing,
  MarketplaceMediaAttachment,
  ProcurementRequirement,
} from '@/types';
import { formatINR, formatWeight } from '@/utils/format';

const CATEGORIES = ['Fruit & vegetables', 'Spices', 'Oil', 'Salt & herbs'];
const UNITS: ('kg' | 'quintal' | 'L')[] = ['kg', 'quintal', 'L'];
const SUGGESTED_LOCATIONS = [
  'Hyderabad',
  'Telangana',
  'Chittoor',
  'Guntur',
  'Vijayawada',
  'Andhra Pradesh',
  'Bengaluru',
  'Chennai',
  'All India',
];

function offsetIsoDate(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export default function PublishRawMaterialScreen() {
  const supplierProfile = useAppStore((s) => s.supplierProfile);
  const customerUser = useAppStore((s) => s.customerUser);
  const myFpoListings = useAppStore((s) => s.myFpoListings);
  const marketplaceMigrationPending = useAppStore((s) => s.marketplaceMigrationPending);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);
  const publishFpoListingAction = useAppStore((s) => s.publishFpoListingAction);
  const showToast = useAppStore((s) => s.showToast);

  const defaultOrigin = useMemo(() => {
    const parts = [
      supplierProfile?.city || supplierProfile?.district,
      supplierProfile?.state,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'Chittoor, Andhra Pradesh';
  }, [supplierProfile]);

  const avatarInitials = useMemo(() => {
    const name = supplierProfile?.orgName || customerUser?.fullName || 'FPO';
    return (
      name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('') || 'FP'
    );
  }, [supplierProfile?.orgName, customerUser?.fullName]);

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [rawMaterial, setRawMaterial] = useState('Raw Mango');
  const [category, setCategory] = useState('Fruit & vegetables');
  const [qualityGrade, setQualityGrade] = useState('Totapuri · Grade A');
  const [unit, setUnit] = useState<'kg' | 'quintal' | 'L'>('kg');
  const [availableQtyStr, setAvailableQtyStr] = useState('1500');
  const [minOrderStr, setMinOrderStr] = useState('100');
  const [priceStr, setPriceStr] = useState('42');
  const [harvestDate, setHarvestDate] = useState(offsetIsoDate(0));
  const [expiresAt, setExpiresAt] = useState(offsetIsoDate(21));
  const [deliveryDaysStr, setDeliveryDaysStr] = useState(
    String(supplierProfile?.estimatedLeadDays ?? 3)
  );
  const [deliveryLabel, setDeliveryLabel] = useState('2–3 working days');
  const [origin, setOrigin] = useState(defaultOrigin);
  const [lotId, setLotId] = useState(`LOT-FPO-${Math.floor(1000 + Math.random() * 8999)}`);
  const [locations, setLocations] = useState<string[]>(
    supplierProfile?.serviceableLocations && supplierProfile.serviceableLocations.length > 0
      ? supplierProfile.serviceableLocations
      : ['Hyderabad', 'Telangana', 'Chittoor', 'Andhra Pradesh']
  );
  const [customLocation, setCustomLocation] = useState('');
  const [description, setDescription] = useState('');
  const [productImages, setProductImages] = useState<MarketplaceMediaAttachment[]>([]);
  const [qualityCertificates, setQualityCertificates] = useState<MarketplaceMediaAttachment[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingCert, setUploadingCert] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openRequests, setOpenRequests] = useState<ProcurementRequirement[]>([]);
  const [publishResultBanner, setPublishResultBanner] = useState<string | null>(null);

  useEffect(() => {
    loadMarketplaceData();
    b2bSupabaseRepository
      .fetchOpenRequestsForMatching()
      .then(setOpenRequests)
      .catch(() => {});
  }, [loadMarketplaceData]);

  useEffect(() => {
    setOrigin(defaultOrigin);
  }, [defaultOrigin]);

  const materialPreset = useMemo(
    () =>
      COMMON_RAW_MATERIALS.find(
        (m) => m.name.toLowerCase() === rawMaterial.trim().toLowerCase()
      ),
    [rawMaterial]
  );

  const previewListing: FpoProductListing = useMemo(
    () => ({
      id: editingId || 'lst-preview',
      fpoId: customerUser?.id || 'fpo-self',
      fpoName: supplierProfile?.orgName || 'Registered FPO',
      rawMaterial: rawMaterial.trim() || 'Raw Mango',
      category,
      qualityGrade: qualityGrade.trim() || 'Grade A',
      unit,
      availableQuantity: Math.max(0, Math.round(Number(availableQtyStr) || 0)),
      reservedQuantity: 0,
      minOrderQuantity: Math.max(1, Math.round(Number(minOrderStr) || 25)),
      pricePerUnit: Math.max(1, Math.round(Number(priceStr) || 1)),
      harvestAvailableDate: harvestDate,
      expectedDeliveryDays: Math.max(1, Math.round(Number(deliveryDaysStr) || 3)),
      expectedDeliveryLabel: deliveryLabel.trim() || '2–3 working days',
      pickupDeliveryLocations: locations,
      origin: origin.trim() || defaultOrigin,
      lotId: lotId.trim() || 'LOT-FPO',
      description: description.trim(),
      productImages,
      qualityCertificates,
      expiresAt,
      status: 'ACTIVE',
      verificationStatus: supplierProfile?.verificationStatus ?? 'Pending',
      docsVerified: supplierProfile?.verificationStatus === 'Verified',
    }),
    [
      editingId,
      customerUser?.id,
      supplierProfile,
      rawMaterial,
      category,
      qualityGrade,
      unit,
      availableQtyStr,
      minOrderStr,
      priceStr,
      harvestDate,
      deliveryDaysStr,
      deliveryLabel,
      locations,
      origin,
      defaultOrigin,
      lotId,
      description,
      productImages,
      qualityCertificates,
      expiresAt,
    ]
  );

  const predictedMatches = useMemo(
    () => matchListingToOpenRequests(previewListing, openRequests),
    [previewListing, openRequests]
  );

  const handleSelectMaterial = (name: string) => {
    setRawMaterial(name);
    const preset = COMMON_RAW_MATERIALS.find((m) => m.name === name);
    if (preset) {
      setUnit(preset.defaultUnit);
      setQualityGrade(preset.defaultGrades[0] ?? 'Grade A');
      if (name.includes('Oil')) setCategory('Oil');
      else if (name.includes('Chilli') || name.includes('Mustard') || name.includes('Turmeric'))
        setCategory('Spices');
      else if (name.includes('Salt') || name.includes('Fenugreek') || name.includes('Garlic'))
        setCategory('Salt & herbs');
      else setCategory('Fruit & vegetables');
    }
  };

  const toggleLocation = (loc: string) => {
    setLocations((prev) =>
      prev.includes(loc) ? prev.filter((item) => item !== loc) : [...prev, loc]
    );
  };

  const addCustomLocation = () => {
    const clean = customLocation.trim();
    if (!clean) return;
    if (!locations.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      setLocations((prev) => [...prev, clean]);
    }
    setCustomLocation('');
  };

  const handlePickProductPhoto = async () => {
    setErrorMsg(null);
    const picked = await pickLocalFile('image/jpeg,image/png,image/webp');
    if (!picked) return;
    setUploadingPhoto(true);
    const res = await uploadFpoMarketplaceMedia({
      folder: 'product-photos',
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
    });
    setUploadingPhoto(false);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? 'Failed to upload product photo');
      return;
    }
    setProductImages((prev) => [
      ...prev,
      {
        name: res.data!.name,
        path: res.data!.path,
        url: res.data!.url,
        mimeType: res.data!.mimeType,
      },
    ]);
    showToast(`Uploaded ${res.data.name}`);
  };

  const handlePickCertificate = async () => {
    setErrorMsg(null);
    const picked = await pickLocalFile('application/pdf,image/jpeg,image/png,image/webp');
    if (!picked) return;
    setUploadingCert(true);
    const res = await uploadFpoMarketplaceMedia({
      folder: 'quality-certificates',
      file: picked.blob,
      fileName: picked.name,
      mimeType: picked.mimeType,
    });
    setUploadingCert(false);
    if (res.error || !res.data) {
      setErrorMsg(res.error ?? 'Failed to upload quality certificate');
      return;
    }
    setQualityCertificates((prev) => [
      ...prev,
      {
        name: res.data!.name,
        path: res.data!.path,
        url: res.data!.url,
        mimeType: res.data!.mimeType,
      },
    ]);
    showToast(`Attached certificate ${res.data.name}`);
  };

  const handleEditExisting = (item: FpoProductListing) => {
    setEditingId(item.id);
    setRawMaterial(item.rawMaterial);
    setCategory(item.category);
    setQualityGrade(item.qualityGrade);
    setUnit(item.unit);
    setAvailableQtyStr(String(item.availableQuantity));
    setMinOrderStr(String(item.minOrderQuantity));
    setPriceStr(String(item.pricePerUnit));
    setHarvestDate(item.harvestAvailableDate);
    setExpiresAt(item.expiresAt < offsetIsoDate(0) ? offsetIsoDate(14) : item.expiresAt);
    setDeliveryDaysStr(String(item.expectedDeliveryDays));
    setDeliveryLabel(item.expectedDeliveryLabel);
    setOrigin(item.origin);
    setLotId(item.lotId);
    setLocations(item.pickupDeliveryLocations);
    setDescription(item.description);
    setProductImages(item.productImages);
    setQualityCertificates(item.qualityCertificates);
    setErrorMsg(null);
    showToast(`Loaded ${item.rawMaterial} for editing`);
  };

  const handlePublish = async () => {
    setErrorMsg(null);
    setPublishResultBanner(null);

    const qty = Math.round(Number(availableQtyStr) || 0);
    const minOrder = Math.max(1, Math.round(Number(minOrderStr) || 25));
    const price = Math.round(Number(priceStr) || 0);
    const deliveryDays = Math.max(1, Math.round(Number(deliveryDaysStr) || 3));

    if (rawMaterial.trim().length < 2) {
      setErrorMsg('Please select or enter a raw material name.');
      return;
    }
    if (qualityGrade.trim().length < 2) {
      setErrorMsg('Specify quality grade or cultivar (e.g. Totapuri · Grade A).');
      return;
    }
    if (qty <= 0) {
      setErrorMsg('Available quantity must be greater than zero.');
      return;
    }
    if (price <= 0) {
      setErrorMsg(`Price per ${unit} must be greater than ₹0.`);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt.trim()) || expiresAt.trim() < offsetIsoDate(0)) {
      setErrorMsg('Listing expiry date must be YYYY-MM-DD and today or in the future.');
      return;
    }
    if (locations.length === 0) {
      setErrorMsg('Select at least one pickup or serviceable delivery location.');
      return;
    }

    setSubmitting(true);
    const res = await publishFpoListingAction({
      id: editingId,
      rawMaterial: rawMaterial.trim(),
      category,
      qualityGrade: qualityGrade.trim(),
      unit,
      availableQuantity: qty,
      minOrderQuantity: minOrder,
      pricePerUnit: price,
      harvestAvailableDate: harvestDate.trim() || offsetIsoDate(0),
      expectedDeliveryDays: deliveryDays,
      expectedDeliveryLabel: deliveryLabel.trim() || `${deliveryDays} working days`,
      pickupDeliveryLocations: locations,
      origin: origin.trim() || defaultOrigin,
      lotId: lotId.trim() || `LOT-FPO-${Date.now().toString().slice(-4)}`,
      description: description.trim(),
      productImages,
      qualityCertificates,
      expiresAt: expiresAt.trim(),
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Failed to publish raw material listing');
      return;
    }

    setPublishResultBanner(
      res.notifiedCount > 0
        ? `Listing published to Supabase! Automatically matched and notified ${res.notifiedCount} manufacturer procurement request${res.notifiedCount === 1 ? '' : 's'}.`
        : 'Listing published to Supabase! All active buyers can view it in the Supplier Marketplace, and matching requests will be alerted.'
    );
    setEditingId(undefined);
    setLotId(`LOT-FPO-${Math.floor(1000 + Math.random() * 8999)}`);
  };

  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title="Publish Raw Materials" showBack avatarText={avatarInitials} />
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.heroCard}>
            <FrostedBackdrop variant="elevated" intensity={28} />
            <Text style={styles.heroKicker}>SUPPLIER TO MANUFACTURER MARKETPLACE</Text>
            <Text style={styles.heroTitle}>Broadcast Available FPO Supply</Text>
            <Text style={styles.heroSub}>
              Published listings are saved in Supabase, shown in the Manufacturer Marketplace, and automatically alert matching buyers.
            </Text>
          </View>

          {marketplaceMigrationPending && (
            <View style={styles.warnBanner}>
              <FrostedBackdrop intensity={20} />
              <Ionicons name="server-outline" size={18} color={Burgundy.goldLight} />
              <Text style={styles.warnBannerText}>
                Run <Text style={{ fontFamily: Fonts.sansBold }}>supabase/two_way_marketplace_migration.sql</Text> in Supabase SQL Editor to activate live listing publishing, media uploads, and real-time notifications.
              </Text>
            </View>
          )}

          {publishResultBanner && (
            <View style={styles.successBanner}>
              <FrostedBackdrop intensity={20} />
              <Ionicons name="checkmark-circle" size={18} color={Burgundy.mintText} />
              <Text style={styles.successBannerText}>{publishResultBanner}</Text>
            </View>
          )}

          {errorMsg && (
            <View style={styles.errBanner}>
              <FrostedBackdrop intensity={20} />
              <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
              <Text style={styles.errText}>{errorMsg}</Text>
            </View>
          )}

        <View style={styles.formCard}>
          <FrostedBackdrop intensity={22} />
          <View style={styles.formHeaderRow}>
            <Text style={styles.formTitle}>
              {editingId ? 'Update Published Listing' : 'New Raw Material Offer'}
            </Text>
            {editingId && (
              <Pressable onPress={() => setEditingId(undefined)}>
                <Text style={styles.clearLink}>New listing</Text>
              </Pressable>
            )}
          </View>

          <Text style={styles.label}>Raw material / product name *</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetRow}
          >
            {COMMON_RAW_MATERIALS.map((m) => {
              const active = rawMaterial.trim().toLowerCase() === m.name.toLowerCase();
              return (
                <Pressable
                  key={m.name}
                  onPress={() => handleSelectMaterial(m.name)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{m.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <TextInput
            value={rawMaterial}
            onChangeText={setRawMaterial}
            placeholder="e.g. Raw Mango, Guntur Red Chilli"
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>Category</Text>
          <FilterChips options={CATEGORIES} selected={category} onSelect={setCategory} />

          <Text style={styles.label}>Quality grade *</Text>
          {materialPreset && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetRow}
            >
              {materialPreset.defaultGrades.map((g) => (
                <Pressable
                  key={g}
                  onPress={() => setQualityGrade(g)}
                  style={[styles.chip, qualityGrade === g && styles.chipActive]}
                >
                  <Text style={[styles.chipText, qualityGrade === g && styles.chipTextActive]}>
                    {g}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <TextInput
            value={qualityGrade}
            onChangeText={setQualityGrade}
            placeholder="e.g. Totapuri · Grade A"
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>Measurement unit *</Text>
          <View style={styles.unitRow}>
            {UNITS.map((u) => (
              <Pressable
                key={u}
                onPress={() => setUnit(u)}
                style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
              >
                <Text style={[styles.unitText, unit === u && styles.unitTextActive]}>{u}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Available qty ({unit}) *</Text>
              <TextInput
                value={availableQtyStr}
                onChangeText={(t) => setAvailableQtyStr(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                style={[styles.input, styles.tabular]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Min order ({unit})</Text>
              <TextInput
                value={minOrderStr}
                onChangeText={(t) => setMinOrderStr(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                style={[styles.input, styles.tabular]}
              />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Price per {unit} (₹) *</Text>
              <TextInput
                value={priceStr}
                onChangeText={(t) => setPriceStr(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                style={[styles.input, styles.tabular]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Expected delivery days</Text>
              <TextInput
                value={deliveryDaysStr}
                onChangeText={(t) => setDeliveryDaysStr(t.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
                style={[styles.input, styles.tabular]}
              />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Harvest / stock date *</Text>
              <TextInput
                value={harvestDate}
                onChangeText={setHarvestDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={Burgundy.creamMuted}
                style={[styles.input, styles.tabular]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Listing expiry date *</Text>
              <TextInput
                value={expiresAt}
                onChangeText={setExpiresAt}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={Burgundy.creamMuted}
                style={[styles.input, styles.tabular]}
              />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Delivery window label</Text>
              <TextInput
                value={deliveryLabel}
                onChangeText={setDeliveryLabel}
                placeholder="e.g. 2–3 working days"
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Lot ID</Text>
              <TextInput
                value={lotId}
                onChangeText={setLotId}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>
          </View>

          <Text style={styles.label}>Farm cluster / pickup origin *</Text>
          <TextInput
            value={origin}
            onChangeText={setOrigin}
            placeholderTextColor={Burgundy.creamMuted}
            style={styles.input}
          />

          <Text style={styles.label}>Pickup / delivery serviceable locations *</Text>
          <View style={styles.tagsWrap}>
            {SUGGESTED_LOCATIONS.map((loc) => {
              const selected = locations.includes(loc);
              return (
                <Pressable
                  key={loc}
                  onPress={() => toggleLocation(loc)}
                  style={[styles.locTag, selected && styles.locTagActive]}
                >
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'add-circle-outline'}
                    size={13}
                    color={selected ? Burgundy.cream : Burgundy.goldLight}
                  />
                  <Text style={[styles.locTagText, selected && styles.locTagTextActive]}>
                    {loc}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.customLocRow}>
            <TextInput
              value={customLocation}
              onChangeText={setCustomLocation}
              placeholder="Add custom city, district or pin code"
              placeholderTextColor={Burgundy.creamMuted}
              style={[styles.input, { flex: 1 }]}
            />
            <Button title="Add" compact variant="secondary" onPress={addCustomLocation} />
          </View>
          {locations.some((l) => !SUGGESTED_LOCATIONS.includes(l)) && (
            <View style={styles.tagsWrap}>
              {locations
                .filter((l) => !SUGGESTED_LOCATIONS.includes(l))
                .map((loc) => (
                  <Pressable
                    key={loc}
                    onPress={() => toggleLocation(loc)}
                    style={[styles.locTag, styles.locTagActive]}
                  >
                    <Text style={[styles.locTagText, styles.locTagTextActive]}>{loc} ×</Text>
                  </Pressable>
                ))}
            </View>
          )}

          <Text style={styles.label}>Lot quality & specification notes</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Brix, moisture percentage, aflatoxin compliance, packaging type"
            placeholderTextColor={Burgundy.creamMuted}
            multiline
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
          />

          {/* Product Photos Uploader */}
          <View style={styles.uploadSection}>
            <FrostedBackdrop variant="dark" intensity={18} />
            <View style={styles.uploadHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.uploadTitle}>Product photos ({productImages.length})</Text>
                <Text style={styles.uploadSub}>JPG, PNG, or WEBP up to 10 MB</Text>
              </View>
              <Button
                title={uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                compact
                variant="secondary"
                disabled={uploadingPhoto}
                leftIcon={
                  uploadingPhoto ? (
                    <ActivityIndicator size="small" color={Burgundy.cream} />
                  ) : (
                    <Ionicons name="image-outline" size={15} color={Burgundy.cream} />
                  )
                }
                onPress={handlePickProductPhoto}
              />
            </View>
            {productImages.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.thumbRow}
              >
                {productImages.map((img, idx) => (
                  <View key={`${img.path}-${idx}`} style={styles.thumbCard}>
                    <Image source={{ uri: img.url }} style={styles.thumbImg} />
                    <Pressable
                      onPress={() =>
                        setProductImages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      style={styles.removeChip}
                    >
                      <Ionicons name="close" size={12} color={Burgundy.cream} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>

          {/* Quality Certificates Uploader */}
          <View style={styles.uploadSection}>
            <FrostedBackdrop variant="dark" intensity={18} />
            <View style={styles.uploadHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.uploadTitle}>
                  Quality certificates / COA ({qualityCertificates.length})
                </Text>
                <Text style={styles.uploadSub}>PDF, JPG, or PNG lab/FPO inspection reports</Text>
              </View>
              <Button
                title={uploadingCert ? 'Uploading...' : 'Attach COA'}
                compact
                variant="secondary"
                disabled={uploadingCert}
                leftIcon={
                  uploadingCert ? (
                    <ActivityIndicator size="small" color={Burgundy.cream} />
                  ) : (
                    <Ionicons name="document-attach-outline" size={15} color={Burgundy.cream} />
                  )
                }
                onPress={handlePickCertificate}
              />
            </View>
            {qualityCertificates.map((cert, idx) => (
              <View key={`${cert.path}-${idx}`} style={styles.certPill}>
                <Ionicons name="shield-checkmark" size={16} color={Burgundy.mintText} />
                <Text style={styles.certName} numberOfLines={1}>
                  {cert.name}
                </Text>
                <Pressable
                  onPress={() =>
                    setQualityCertificates((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Ionicons name="trash-outline" size={15} color={Burgundy.redText} />
                </Pressable>
              </View>
            ))}
          </View>

          {/* Auto-Match Preview Box */}
          <View style={styles.matchPreviewBox}>
            <FrostedBackdrop variant="dark" intensity={18} />
            <View style={styles.matchPreviewHead}>
              <Ionicons name="sparkles" size={16} color={Burgundy.goldLight} />
              <Text style={styles.matchPreviewTitle}>
                {predictedMatches.length > 0
                  ? `${predictedMatches.length} active manufacturer request${predictedMatches.length === 1 ? '' : 's'} will be notified immediately`
                  : 'Will appear in Manufacturer Marketplace upon publishing'}
              </Text>
            </View>
            {predictedMatches.slice(0, 3).map((m) => (
              <Text key={m.id} style={styles.matchPreviewItem}>
                • Match Score {m.matchScore}/100 ({m.eligibilityStatus.replace('_', ' ')}) — {m.matchSummary}
              </Text>
            ))}
          </View>

          <Button
            title={
              submitting
                ? 'Publishing & Matching...'
                : editingId
                ? 'Update Raw Material Listing'
                : 'Publish Raw Material Listing'
            }
            loading={submitting}
            disabled={submitting}
            fullWidth
            leftIcon={<Ionicons name="megaphone-outline" size={17} color={Burgundy.creamBtnText} />}
            onPress={handlePublish}
          />
        </View>

        <SectionTitle title={`Your published listings (${myFpoListings.length})`} />
        {myFpoListings.length === 0 ? (
          <View style={styles.emptyBox}>
            <FrostedBackdrop intensity={22} />
            <Ionicons name="leaf-outline" size={28} color={Burgundy.creamMuted} />
            <Text style={styles.emptyTitle}>No marketplace listings published yet</Text>
            <Text style={styles.emptySub}>
              Publish your first raw material offer above to showcase verified supply to manufacturers.
            </Text>
          </View>
        ) : (
          myFpoListings.map((item) => {
            const active = isListingActiveAndUnexpired(item);
            return (
              <View key={item.id} style={styles.listingCard}>
                <FrostedBackdrop intensity={22} />
                <View style={styles.listingTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listingTitle}>
                      {item.rawMaterial} · {item.qualityGrade}
                    </Text>
                    <Text style={styles.listingMeta}>
                      Lot {item.lotId} · Harvest {item.harvestAvailableDate} · Expires {item.expiresAt}
                    </Text>
                  </View>
                  <StatusBadge
                    label={active ? item.status : 'EXPIRED / CLOSED'}
                    tone={active ? (item.status === 'LOW_STOCK' ? 'amber' : 'green') : 'red'}
                  />
                </View>

                <View style={styles.listingStats}>
                  <Text style={styles.statText}>
                    {formatWeight(item.availableQuantity, item.unit)} ready
                  </Text>
                  <Text style={styles.statPrice}>
                    {formatINR(item.pricePerUnit)}/{item.unit}
                  </Text>
                  <Text style={styles.statMeta}>
                    {item.productImages.length} photos · {item.qualityCertificates.length} certs
                  </Text>
                </View>

                <View style={styles.listingFooter}>
                  <Text style={styles.locSummary} numberOfLines={1}>
                    Covers: {item.pickupDeliveryLocations.join(', ') || item.origin}
                  </Text>
                  <Button
                    title="Edit / Renew"
                    compact
                    variant="secondary"
                    onPress={() => handleEditExisting(item)}
                  />
                </View>
              </View>
            );
          })
        )}
        </ScrollView>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
    gap: 5,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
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
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  warnBannerText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.goldLight, lineHeight: 16 },
  successBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.35)',
    borderRadius: Radii.md,
    padding: 11,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  successBannerText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.mintText, lineHeight: 17 },
  errBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.30)',
    borderRadius: Radii.md,
    padding: 11,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  errText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  formCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(20),
  },
  formHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  formTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  clearLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 4 },
  presetRow: { gap: 7, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  chipActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  chipText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft },
  chipTextActive: { color: Burgundy.cream },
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
  tabular: { fontVariant: ['tabular-nums'] },
  row2: { flexDirection: 'row', gap: 10 },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBtnActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  unitText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  unitTextActive: { color: Burgundy.cream },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 2 },
  locTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  locTagActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  locTagText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  locTagTextActive: { color: Burgundy.cream },
  customLocRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 },
  uploadSection: {
    marginTop: 6,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 11,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  uploadHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  uploadTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  uploadSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  thumbRow: { gap: 8 },
  thumbCard: { position: 'relative' },
  thumbImg: { width: 64, height: 64, borderRadius: Radii.md, backgroundColor: Burgundy.glassDark },
  removeChip: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Burgundy.chilliRed,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  certName: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.cream },
  matchPreviewBox: {
    marginTop: 4,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    gap: 4,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  matchPreviewHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  matchPreviewTitle: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  matchPreviewItem: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft },
  emptyBox: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 20,
    alignItems: 'center',
    gap: 6,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  emptyTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center' },
  listingCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    marginBottom: 10,
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  listingTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  listingTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  listingMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  listingStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  statText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  statPrice: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.goldLight, fontVariant: ['tabular-nums'] },
  statMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  listingFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  locSummary: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
