import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { formatINR, formatWeight } from '@/utils/format';
import {
  COMMON_RAW_MATERIALS,
  buildSplitAllocationPlan,
  evaluateFposForRequirement,
} from '@/services/fpoRankingEngine';
import {
  EligibilityStatus,
  FpoRankingResult,
  ProcurementRequirement,
  ProcurementUnit,
  SplitAllocationPlan,
} from '@/types';
import {
  CompareFposModal,
  FpoProfileModal,
  IssuePoModal,
  RequestQuoteModal,
  SplitProcurementModal,
} from '@/components/manufacturer/FpoProcurementModals';
import { translateStatus, useTranslation } from '@/lib/i18n';

function defaultDeliveryDateIso(daysAhead = 5): string {
  const dt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return dt.toISOString().slice(0, 10);
}

export default function QuotationComparisonScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ material?: string }>();

  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const procurementRequests = useAppStore((s) => s.procurementRequests);
  const registeredFpos = useAppStore((s) => s.registeredFpos);
  const fpoRankingsByRequest = useAppStore((s) => s.fpoRankingsByRequest);
  const fpoQuotes = useAppStore((s) => s.fpoQuotes);
  const fpoLoading = useAppStore((s) => s.fpoLoading);
  const fpoDataError = useAppStore((s) => s.fpoDataError);
  const fpoMigrationPending = useAppStore((s) => s.fpoMigrationPending);
  const marketplaceMigrationPending = useAppStore((s) => s.marketplaceMigrationPending);

  const loadRegisteredFpos = useAppStore((s) => s.loadRegisteredFpos);
  const loadMarketplaceData = useAppStore((s) => s.loadMarketplaceData);
  const evaluateAndSaveProcurementRequest = useAppStore((s) => s.evaluateAndSaveProcurementRequest);
  const removeProcurementRequest = useAppStore((s) => s.removeProcurementRequest);
  const requestFpoQuoteAction = useAppStore((s) => s.requestFpoQuoteAction);
  const issueFpoPurchaseOrderAction = useAppStore((s) => s.issueFpoPurchaseOrderAction);
  const issueSplitFpoPurchaseOrdersAction = useAppStore((s) => s.issueSplitFpoPurchaseOrdersAction);
  const setActiveConversation = useAppStore((s) => s.setActiveConversation);
  const showToast = useAppStore((s) => s.showToast);

  const defaultAddress = useMemo(() => {
    if (manufacturerProfile) {
      const addr =
        manufacturerProfile.manufacturingUnitAddress ||
        manufacturerProfile.businessAddress ||
        '';
      const cityState = [
        manufacturerProfile.city || manufacturerProfile.district,
        manufacturerProfile.state,
        manufacturerProfile.pinCode,
      ]
        .filter(Boolean)
        .join(', ');
      return [addr, cityState].filter(Boolean).join(' · ') || 'Jeedimetla Industrial Area, Hyderabad, Telangana';
    }
    return 'Jeedimetla Industrial Area, Hyderabad, Telangana 500055';
  }, [manufacturerProfile]);

  const defaultCityState = useMemo(() => {
    if (manufacturerProfile) {
      return [
        manufacturerProfile.city || manufacturerProfile.district,
        manufacturerProfile.state,
      ]
        .filter(Boolean)
        .join(', ');
    }
    return 'Hyderabad, Telangana';
  }, [manufacturerProfile]);

  // Requirement Form State
  const [editingRequestId, setEditingRequestId] = useState<string | null>(null);
  const [rawMaterial, setRawMaterial] = useState(
    typeof params.material === 'string' && params.material.trim()
      ? params.material.trim()
      : 'Raw Mango'
  );
  const [unit, setUnit] = useState<ProcurementUnit>('kg');
  const [quantityStr, setQuantityStr] = useState('1200');
  const [qualityGrade, setQualityGrade] = useState('Totapuri · Grade A');
  const [maxPriceStr, setMaxPriceStr] = useState('46');
  const [deliveryDate, setDeliveryDate] = useState(defaultDeliveryDateIso(5));
  const [deliveryAddress, setDeliveryAddress] = useState(defaultAddress);
  const [notes, setNotes] = useState('');
  const [formCollapsed, setFormCollapsed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  // Active request selection & filters
  const [activeRequestId, setActiveRequestId] = useState<string | null>(
    procurementRequests[0]?.id ?? null
  );
  const [eligibilityFilter, setEligibilityFilter] = useState<
    'all' | EligibilityStatus
  >('all');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Modals State
  const [profileTarget, setProfileTarget] = useState<FpoRankingResult | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [poTarget, setPoTarget] = useState<FpoRankingResult | null>(null);
  const [quoteTarget, setQuoteTarget] = useState<FpoRankingResult | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    loadRegisteredFpos();
    loadMarketplaceData();
  }, [loadRegisteredFpos, loadMarketplaceData]);

  useEffect(() => {
    if (defaultAddress && !deliveryAddress) {
      setDeliveryAddress(defaultAddress);
    }
  }, [defaultAddress, deliveryAddress]);

  useEffect(() => {
    if (typeof params.material === 'string' && params.material.trim()) {
      const preset = COMMON_RAW_MATERIALS.find(
        (m) => m.name.toLowerCase() === params.material?.trim().toLowerCase()
      );
      setRawMaterial(params.material.trim());
      if (preset) {
        setUnit(preset.defaultUnit);
        setQualityGrade(preset.defaultGrades[0] ?? 'Grade A');
      }
      setFormCollapsed(false);
    }
  }, [params.material]);

  useEffect(() => {
    if (!activeRequestId && procurementRequests.length > 0) {
      setActiveRequestId(procurementRequests[0].id);
    }
  }, [activeRequestId, procurementRequests]);

  const activeRequest: ProcurementRequirement | null = useMemo(() => {
    if (!activeRequestId) return procurementRequests[0] ?? null;
    return procurementRequests.find((r) => r.id === activeRequestId) ?? procurementRequests[0] ?? null;
  }, [activeRequestId, procurementRequests]);

  const activeRankings: FpoRankingResult[] = useMemo(() => {
    if (!activeRequest) return [];
    const stored = fpoRankingsByRequest[activeRequest.id];
    if (stored && stored.length > 0) return stored;
    if (registeredFpos.length > 0) {
      return evaluateFposForRequirement(activeRequest, registeredFpos);
    }
    return [];
  }, [activeRequest, fpoRankingsByRequest, registeredFpos]);

  const counts = useMemo(() => {
    const eligible = activeRankings.filter((r) => r.eligibilityStatus === 'eligible').length;
    const partial = activeRankings.filter((r) => r.eligibilityStatus === 'partially_eligible').length;
    const ineligible = activeRankings.filter((r) => r.eligibilityStatus === 'ineligible').length;
    return { all: activeRankings.length, eligible, partial, ineligible };
  }, [activeRankings]);

  const filteredRankings = useMemo(() => {
    if (eligibilityFilter === 'all') return activeRankings;
    return activeRankings.filter((r) => r.eligibilityStatus === eligibilityFilter);
  }, [activeRankings, eligibilityFilter]);

  const splitPreview = useMemo(() => {
    if (!activeRequest || activeRankings.length === 0) return null;
    return buildSplitAllocationPlan(activeRequest, activeRankings);
  }, [activeRequest, activeRankings]);

  const needsSplitAlert = useMemo(() => {
    if (!activeRequest || activeRankings.length === 0) return false;
    const hasFullEligible = activeRankings.some(
      (r) => r.eligibilityStatus === 'eligible' && r.availableQuantity >= activeRequest.requiredQuantity
    );
    const totalDeliverableStock = activeRankings
      .filter((r) => r.eligibilityStatus !== 'ineligible' && r.availableQuantity > 0)
      .reduce((s, r) => s + r.availableQuantity, 0);
    return !hasFullEligible && totalDeliverableStock > 0;
  }, [activeRequest, activeRankings]);

  const canOfferSplit = useMemo(() => {
    const stockCarriers = activeRankings.filter(
      (r) => r.matchedIngredientId && r.availableQuantity > 0
    );
    return stockCarriers.length >= 2;
  }, [activeRankings]);

  const selectedCompareItems = useMemo(
    () => activeRankings.filter((r) => compareIds.includes(r.fpoId)),
    [activeRankings, compareIds]
  );

  const selectedMaterialPreset = useMemo(
    () =>
      COMMON_RAW_MATERIALS.find(
        (m) => m.name.toLowerCase() === rawMaterial.trim().toLowerCase()
      ),
    [rawMaterial]
  );

  const handleSelectPresetMaterial = (matName: string) => {
    const preset = COMMON_RAW_MATERIALS.find((m) => m.name === matName);
    setRawMaterial(matName);
    if (preset) {
      setUnit(preset.defaultUnit);
      setQualityGrade(preset.defaultGrades[0] ?? 'Grade A');
    }
  };

  const handleLoadRequestIntoForm = (req: ProcurementRequirement) => {
    setEditingRequestId(req.id);
    setRawMaterial(req.rawMaterial);
    setUnit(req.unit);
    setQuantityStr(String(req.requiredQuantity));
    setQualityGrade(req.qualityGrade);
    setMaxPriceStr(String(req.maxPricePerUnit));
    setDeliveryDate(req.requiredDeliveryDate);
    setDeliveryAddress(req.deliveryAddress);
    setNotes(req.notes ?? '');
    setFormCollapsed(false);
    setFormError(null);
  };

  const handleStartNewRequest = () => {
    setEditingRequestId(null);
    setRawMaterial('Green Chilli');
    setUnit('kg');
    setQuantityStr('400');
    setQualityGrade('Guntur Sannam');
    setMaxPriceStr('72');
    setDeliveryDate(defaultDeliveryDateIso(5));
    setDeliveryAddress(defaultAddress);
    setNotes('');
    setFormCollapsed(false);
    setFormError(null);
  };

  const handleEvaluateSubmit = async () => {
    setFormError(null);
    const qty = Math.round(Number(quantityStr) || 0);
    const maxPrice = Math.round(Number(maxPriceStr) || 0);

    if (!rawMaterial.trim()) {
      setFormError('Please select or enter a raw material name.');
      return;
    }
    if (qty <= 0) {
      setFormError('Required quantity must be greater than zero.');
      return;
    }
    if (maxPrice <= 0) {
      setFormError('Maximum budget price per unit must be greater than zero.');
      return;
    }
    if (!deliveryDate.trim()) {
      setFormError('Please specify the required delivery date.');
      return;
    }
    if (deliveryAddress.trim().length < 5) {
      setFormError('Please enter the manufacturing unit delivery address.');
      return;
    }

    setEvaluating(true);
    const reqId = editingRequestId ?? `REQ-${Date.now()}`;
    const res = await evaluateAndSaveProcurementRequest({
      id: reqId,
      rawMaterial: rawMaterial.trim(),
      unit,
      requiredQuantity: qty,
      qualityGrade: qualityGrade.trim() || 'Grade A',
      maxPricePerUnit: maxPrice,
      requiredDeliveryDate: deliveryDate.trim(),
      deliveryAddress: deliveryAddress.trim(),
      deliveryCityState: defaultCityState,
      notes: notes.trim(),
      status: 'EVALUATED',
    });
    setEvaluating(false);

    if (!res.ok || res.error) {
      setFormError(res.error ?? 'Failed to save and dispatch procurement request to FPOs.');
      if (useAppStore.getState().procurementRequests.some((r) => r.id === reqId)) {
        setActiveRequestId(reqId);
      }
      return;
    }

    setActiveRequestId(reqId);
    setEditingRequestId(null);
    setCompareIds([]);
    setEligibilityFilter('all');
    setFormCollapsed(true);
  };

  const toggleCompare = (fpoId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(fpoId)) return prev.filter((id) => id !== fpoId);
      if (prev.length >= 3) {
        showToast('Select up to 3 FPOs to compare side-by-side');
        return prev;
      }
      return [...prev, fpoId];
    });
  };

  const handleConfirmSinglePO = async (params: {
    quantity: number;
    deliveryCharge: number;
    paymentTerms: string;
  }) => {
    if (!activeRequest || !poTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await issueFpoPurchaseOrderAction({
      request: activeRequest,
      ranking: poTarget,
      quantity: params.quantity,
      deliveryCharge: params.deliveryCharge,
      paymentTerms: params.paymentTerms,
    });
    setModalSubmitting(false);
    if (!res.ok) {
      setModalError(res.error ?? 'Failed to issue purchase order');
      return;
    }
    setPoTarget(null);
  };

  const handleConfirmQuote = async (params: { packaging: string; note: string }) => {
    if (!activeRequest || !quoteTarget) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await requestFpoQuoteAction({
      request: activeRequest,
      ranking: quoteTarget,
      packaging: params.packaging,
      note: params.note,
    });
    setModalSubmitting(false);
    if (!res.ok) {
      setModalError(res.error ?? 'Failed to send quote request');
      return;
    }
    setQuoteTarget(null);
  };

  const handleConfirmSplit = async (plan: SplitAllocationPlan, paymentTerms: string) => {
    if (!activeRequest) return;
    setModalSubmitting(true);
    setModalError(null);
    const res = await issueSplitFpoPurchaseOrdersAction({
      request: activeRequest,
      plan,
      paymentTerms,
    });
    setModalSubmitting(false);
    if (!res.ok) {
      setModalError(res.error ?? 'Failed to create split purchase orders');
      return;
    }
    setSplitOpen(false);
  };

  const avatarText =
    manufacturerProfile?.companyName
      ?.split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  return (
    <BurgundyCanvas>
      <TopBar title={t('manufacturer.screens.quotationComparison')} showBack avatarText={avatarText} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header Hero */}
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={28} />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>{t('manufacturer.procurement.rankingHeroKicker')}</Text>
              <Text style={styles.heroTitle}>{t('manufacturer.procurement.rankingHeroTitle')}</Text>
            </View>
            <Pressable
              onPress={() => setFormCollapsed((v) => !v)}
              style={styles.toggleFormBtn}
            >
              <Ionicons
                name={formCollapsed ? 'create-outline' : 'chevron-up'}
                size={16}
                color={Burgundy.goldLight}
              />
              <Text style={styles.toggleFormText}>
                {formCollapsed ? t('manufacturer.procurement.newRequirementBtn') : t('actions.close')}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.heroSub}>
            {t('manufacturer.procurement.qualityScore')} (30%) · {t('manufacturer.procurement.deliveryScore')} (25%) · {t('manufacturer.procurement.priceScore')} (25%) · {t('manufacturer.procurement.availableQty')} (20%)
          </Text>
        </View>

        {/* Saved / Multiple Procurement Requests Bar */}
        {procurementRequests.length > 0 && (
          <View style={styles.requestsBarWrap}>
            <View style={styles.requestsBarHeader}>
              <Text style={styles.sectionKicker}>
                {t('manufacturer.procurement.savedRequirements')} ({procurementRequests.length})
              </Text>
              <Pressable onPress={handleStartNewRequest} style={styles.addReqChip}>
                <Ionicons name="add" size={14} color={Burgundy.goldLight} />
                <Text style={styles.addReqText}>{t('manufacturer.procurement.newRequirementBtn')}</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.requestsScroll}
            >
              {procurementRequests.map((req) => {
                const isSelected = activeRequest?.id === req.id;
                return (
                  <Pressable
                    key={req.id}
                    onPress={() => {
                      setActiveRequestId(req.id);
                      setCompareIds([]);
                    }}
                    style={[styles.reqTab, isSelected && styles.reqTabActive]}
                  >
                    <FrostedBackdrop
                      variant={isSelected ? 'elevated' : 'default'}
                      intensity={isSelected ? 26 : 20}
                    />
                    <View style={styles.reqTabTop}>
                      <Text
                        style={[styles.reqTabTitle, isSelected && styles.reqTabTitleActive]}
                        numberOfLines={1}
                      >
                        {req.rawMaterial}
                      </Text>
                      <StatusBadge
                        label={translateStatus(req.status)}
                        tone={
                          req.status === 'ORDERED'
                            ? 'green'
                            : req.status === 'PARTIALLY_ORDERED' || req.status === 'QUOTED'
                            ? 'blue'
                            : 'amber'
                        }
                      />
                    </View>
                    <Text style={styles.reqTabSub}>
                      {formatWeight(req.requiredQuantity, req.unit)} · ≤ {formatINR(req.maxPricePerUnit)}/{req.unit}
                    </Text>
                    <View style={styles.reqTabActions}>
                      <Pressable
                        onPress={() => handleLoadRequestIntoForm(req)}
                        hitSlop={6}
                        style={styles.miniIconAction}
                      >
                        <Ionicons name="pencil-outline" size={13} color={Burgundy.goldLight} />
                        <Text style={styles.miniActionTxt}>{t('actions.edit')}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeProcurementRequest(req.id)}
                        hitSlop={6}
                        style={styles.miniIconAction}
                      >
                        <Ionicons name="trash-outline" size={13} color={Burgundy.redText} />
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Step 1: Manufacturer Requirement Form */}
        {!formCollapsed && (
          <View style={styles.formCard}>
            <FrostedBackdrop intensity={22} />
            <View style={styles.formHeaderRow}>
              <Text style={styles.formHeading}>
                {editingRequestId ? t('actions.edit') : t('manufacturer.procurement.newRequirementBtn')}
              </Text>
              {editingRequestId && (
                <Pressable onPress={() => setEditingRequestId(null)}>
                  <Text style={styles.cancelEdit}>{t('actions.cancel')}</Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.fieldLabel}>{t('supplier.publishRaw.rawMaterialLabel')}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.presetRow}
            >
              {COMMON_RAW_MATERIALS.map((mat) => {
                const selected = rawMaterial.trim().toLowerCase() === mat.name.toLowerCase();
                return (
                  <Pressable
                    key={mat.name}
                    onPress={() => handleSelectPresetMaterial(mat.name)}
                    style={[styles.presetChip, selected && styles.presetChipActive]}
                  >
                    <Text style={[styles.presetChipText, selected && styles.presetChipTextActive]}>
                      {mat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <TextInput
              value={rawMaterial}
              onChangeText={setRawMaterial}
              placeholder={t('supplier.publishRaw.rawMaterialPlaceholder')}
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <View style={styles.row2}>
              <View style={[styles.fieldWrap, { flex: 1.3 }]}>
                <Text style={styles.fieldLabel}>{t('supplier.incoming.qtyNeededKicker')}</Text>
                <TextInput
                  value={quantityStr}
                  onChangeText={(v) => setQuantityStr(v.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="e.g. 1200"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
              <View style={[styles.fieldWrap, { flex: 0.9 }]}>
                <Text style={styles.fieldLabel}>{t('supplier.publishRaw.unitLabel')}</Text>
                <View style={styles.unitSwitch}>
                  {(['kg', 'L'] as ProcurementUnit[]).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
                    >
                      <Text style={[styles.unitBtnText, unit === u && styles.unitBtnTextActive]}>
                        {u}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{t('supplier.publishRaw.gradeLabel')}</Text>
              {selectedMaterialPreset && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetRow}
                >
                  {selectedMaterialPreset.defaultGrades.map((g) => (
                    <Pressable
                      key={g}
                      onPress={() => setQualityGrade(g)}
                      style={[
                        styles.gradeChip,
                        qualityGrade === g && styles.gradeChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.gradeChipText,
                          qualityGrade === g && styles.gradeChipTextActive,
                        ]}
                      >
                        {g}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
              <TextInput
                value={qualityGrade}
                onChangeText={setQualityGrade}
                placeholder={t('supplier.publishRaw.gradePlaceholder')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>

            <View style={styles.row2}>
              <View style={[styles.fieldWrap, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>
                  {t('supplier.incoming.maxBudgetKicker')} (₹/{unit})
                </Text>
                <TextInput
                  value={maxPriceStr}
                  onChangeText={(v) => setMaxPriceStr(v.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="e.g. 46"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
              <View style={[styles.fieldWrap, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.deliveryByField')}</Text>
                <TextInput
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.deliveryAddressField')}</Text>
              <TextInput
                value={deliveryAddress}
                onChangeText={setDeliveryAddress}
                placeholder={t('manufacturer.procurement.fpoModals.deliveryAddressField')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.notesField')}</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder={t('manufacturer.procurement.fpoModals.notesField')}
                placeholderTextColor={Burgundy.creamMuted}
                style={styles.input}
              />
            </View>

            {formError ? (
              <View style={styles.errBox}>
                <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
                <Text style={styles.errText}>{formError}</Text>
              </View>
            ) : null}

            <Button
              title={
                evaluating
                  ? t('actions.loading')
                  : t('manufacturer.procurement.openRfqRanking')
              }
              loading={evaluating}
              disabled={evaluating}
              fullWidth
              leftIcon={<Ionicons name="analytics-outline" size={17} color={Burgundy.creamBtnText} />}
              onPress={handleEvaluateSubmit}
            />
          </View>
        )}

        {/* Database Status / Migration Notice */}
        {(fpoMigrationPending || marketplaceMigrationPending) && (
          <View style={styles.warnBanner}>
            <FrostedBackdrop intensity={20} />
            <Ionicons name="server-outline" size={18} color={Burgundy.goldLight} />
            <Text style={styles.warnBannerText}>
              Run <Text style={{ fontFamily: Fonts.sansBold }}>supabase/two_way_marketplace_migration.sql</Text> in Supabase SQL Editor to enable live two-way request dispatching, FPO quote responses, and verified atomic PO locking.
            </Text>
          </View>
        )}

        {fpoDataError ? (
          <View style={styles.errBanner}>
            <FrostedBackdrop intensity={20} />
            <Ionicons name="warning-outline" size={18} color={Burgundy.redText} />
            <Text style={styles.errText}>{fpoDataError}</Text>
            <Button title="Retry" compact variant="secondary" onPress={() => loadRegisteredFpos()} />
          </View>
        ) : null}

        {/* Loading indicator */}
        {fpoLoading && activeRankings.length === 0 && (
          <View style={styles.loadingCard}>
            <FrostedBackdrop intensity={20} />
            <ActivityIndicator size="small" color={Burgundy.gold} />
            <Text style={styles.loadingText}>Loading registered FPOs from Supabase...</Text>
          </View>
        )}

        {/* Step 2: Ranking Results */}
        {activeRequest && (
          <View style={styles.resultsSection}>
            <View style={styles.reqSummaryCard}>
              <FrostedBackdrop variant="elevated" intensity={24} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionKicker}>{t('manufacturer.procurement.savedRequirements')}</Text>
                <Text style={styles.reqSummaryTitle}>
                  {activeRequest.rawMaterial} · {formatWeight(activeRequest.requiredQuantity, activeRequest.unit)}
                </Text>
                <Text style={styles.reqSummaryMeta}>
                  {activeRequest.qualityGrade} · ≤ {formatINR(activeRequest.maxPricePerUnit)}/{activeRequest.unit} · {activeRequest.requiredDeliveryDate}
                </Text>
                <Text style={styles.reqSummaryAddr} numberOfLines={1}>
                  {activeRequest.deliveryAddress}
                </Text>
              </View>
              <Button
                title={t('actions.refresh')}
                variant="secondary"
                compact
                onPress={() => loadRegisteredFpos()}
              />
            </View>

            {/* Split Procurement Banner when no single FPO covers full stock OR multiple stock holders exist */}
            {needsSplitAlert && splitPreview && splitPreview.allocations.length > 0 && (
              <View style={styles.splitBanner}>
                <FrostedBackdrop variant="elevated" intensity={24} />
                <View style={styles.splitBannerHead}>
                  <Ionicons name="git-branch-outline" size={18} color={Burgundy.goldLight} />
                  <Text style={styles.splitBannerTitle}>
                    {t('manufacturer.procurement.splitOrderBtn')}
                  </Text>
                </View>
                <Text style={styles.splitBannerBody}>
                  {splitPreview.allocations.length} FPOs · {splitPreview.allocatedQuantity} {activeRequest.unit} · {formatINR(splitPreview.weightedAvgPrice)}/{activeRequest.unit}
                </Text>
                <Button
                  title={t('manufacturer.procurement.splitOrderBtn')}
                  variant="turmeric"
                  compact
                  onPress={() => {
                    setModalError(null);
                    setSplitOpen(true);
                  }}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                />
              </View>
            )}

            {!needsSplitAlert && canOfferSplit && (
              <View style={styles.splitSecondaryRow}>
                <FrostedBackdrop intensity={20} />
                <Text style={styles.splitSecondaryText}>
                  {t('manufacturer.procurement.splitOrderBtn')}
                </Text>
                <Button
                  title={t('manufacturer.procurement.splitOrderBtn')}
                  variant="secondary"
                  compact
                  leftIcon={<Ionicons name="git-branch-outline" size={14} color={Burgundy.cream} />}
                  onPress={() => {
                    setModalError(null);
                    setSplitOpen(true);
                  }}
                />
              </View>
            )}

            {/* Eligibility Filter Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterTabsRow}
            >
              {(
                [
                  ['all', `${t('manufacturer.complaints.filterAll')} (${counts.all})`],
                  ['eligible', `${t('statuses.APPROVED')} (${counts.eligible})`],
                  ['partially_eligible', `${t('statuses.PARTIAL')} (${counts.partial})`],
                  ['ineligible', `${t('statuses.BLOCKED')} (${counts.ineligible})`],
                ] as const
              ).map(([key, label]) => {
                const active = eligibilityFilter === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setEligibilityFilter(key)}
                    style={[styles.filterTab, active && styles.filterTabActive]}
                  >
                    <FrostedBackdrop variant={active ? 'capsule' : 'pill'} intensity={active ? 24 : 16} />
                    <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Compare Drawer Bar */}
            {compareIds.length >= 2 && (
              <View style={styles.compareBar}>
                <FrostedBackdrop variant="elevated" intensity={26} />
                <Text style={styles.compareBarText}>
                  {t('manufacturer.procurement.compareSelected', { count: compareIds.length })}
                </Text>
                <View style={styles.compareBarBtns}>
                  <Pressable onPress={() => setCompareIds([])}>
                    <Text style={styles.clearText}>{t('actions.reset')}</Text>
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

            {/* Empty FPO State */}
            {!fpoLoading && activeRankings.length === 0 && (
              <View style={styles.emptyCard}>
                <FrostedBackdrop intensity={22} />
                <Ionicons name="leaf-outline" size={30} color={Burgundy.creamMuted} />
                <Text style={styles.emptyTitle}>No Registered FPOs Returned</Text>
                <Text style={styles.emptySub}>
                  No registered Farmer Producer Organization profiles were found in Supabase. Ensure FPOs have registered and published inventory, and that the FPO ranking migration has been applied.
                </Text>
              </View>
            )}

            {/* FPO Recommendation Cards */}
            {filteredRankings.map((item) => {
              const isEligible = item.eligibilityStatus === 'eligible';
              const isPartial = item.eligibilityStatus === 'partially_eligible';
              const isIneligible = item.eligibilityStatus === 'ineligible';
              const isCompared = compareIds.includes(item.fpoId);
              const isExpanded = Boolean(expandedCards[item.id]);

              const eligibilityLabel = isEligible
                ? 'Eligible'
                : isPartial
                ? 'Partially Eligible'
                : 'Ineligible';
              const eligibilityTone = isEligible ? 'green' : isPartial ? 'amber' : 'red';

              return (
                <View
                  key={item.id}
                  style={[
                    styles.rankCard,
                    isEligible && item.rankPosition === 1 && styles.topEligibleCard,
                    isIneligible && styles.ineligibleCard,
                  ]}
                >
                  <FrostedBackdrop
                    variant={isEligible && item.rankPosition === 1 ? 'elevated' : isIneligible ? 'dark' : 'default'}
                    intensity={isEligible && item.rankPosition === 1 ? 26 : 22}
                  />
                  {/* Top Row */}
                  <View style={styles.cardTopRow}>
                    <View
                      style={[
                        styles.rankBadge,
                        isIneligible && styles.rankBadgeMuted,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankText,
                          isIneligible && styles.rankTextMuted,
                        ]}
                      >
                        #{item.rankPosition}
                      </Text>
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.nameBadgeRow}>
                        <Text style={styles.fpoName} numberOfLines={1}>
                          {item.fpoName}
                        </Text>
                        <StatusBadge label={eligibilityLabel} tone={eligibilityTone} />
                      </View>
                      <Text style={styles.fpoLoc}>
                        {item.fpoLocation} · {item.fssaiOrRegNo}
                      </Text>
                    </View>

                    <View style={[styles.scorePill, isIneligible && styles.scorePillMuted]}>
                      <Text style={styles.scoreNum}>{item.breakdown.totalScore}</Text>
                      <Text style={styles.scoreLbl}>/100</Text>
                    </View>
                  </View>

                  {/* Commercial & Compliance Strip */}
                  <View style={styles.metricsStrip}>
                    <View style={styles.metricTile}>
                      <Text style={styles.tileLabel}>PRICE</Text>
                      <Text style={styles.tileVal}>
                        {item.pricePerUnit > 0
                          ? `${formatINR(item.pricePerUnit)}/${item.unit}`
                          : 'N/A'}
                      </Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.tileLabel}>{t('manufacturer.procurement.availableQty')}</Text>
                      <Text style={styles.tileVal}>
                        {formatWeight(item.availableQuantity, item.unit)}
                      </Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.tileLabel}>{t('manufacturer.procurement.deliveryWindow')}</Text>
                      <Text style={styles.tileVal} numberOfLines={1}>
                        {item.estimatedDeliveryLabel}
                      </Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.tileLabel}>DOCS</Text>
                      <StatusBadge
                        label={item.docsVerified ? translateStatus('Verified') : translateStatus(item.verificationStatus)}
                        tone={
                          item.docsVerified
                            ? 'green'
                            : item.verificationStatus === 'Rejected'
                            ? 'red'
                            : 'amber'
                        }
                      />
                    </View>
                  </View>

                  {/* 4 Weighted Progress Bars */}
                  <View style={styles.breakdownBox}>
                    {(
                      [
                        [`${t('manufacturer.procurement.qualityScore')} (30%)`, item.breakdown.qualityScore, Burgundy.mintText],
                        [`${t('manufacturer.procurement.deliveryScore')} (25%)`, item.breakdown.deliveryScore, Burgundy.blueText],
                        [`${t('manufacturer.procurement.priceScore')} (25%)`, item.breakdown.priceScore, Burgundy.gold],
                        [`${t('manufacturer.procurement.reliabilityScore')} (20%)`, item.breakdown.availabilityScore, Burgundy.cream],
                      ] as const
                    ).map(([lbl, scoreVal, barColor]) => (
                      <View key={lbl} style={styles.barRow}>
                        <Text style={styles.barLabel}>{lbl}</Text>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              { width: `${scoreVal}%`, backgroundColor: barColor },
                            ]}
                          />
                        </View>
                        <Text style={styles.barNum}>{scoreVal}</Text>
                      </View>
                    ))}
                  </View>

                  {/* Explanation & Eligibility Reason */}
                  <View
                    style={[
                      styles.explainBox,
                      isIneligible && styles.explainBoxRed,
                      isPartial && styles.explainBoxAmber,
                    ]}
                  >
                    <Text style={styles.explainSummary}>{item.eligibilitySummary}</Text>
                    <Pressable
                      onPress={() =>
                        setExpandedCards((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      style={styles.expandBtn}
                    >
                      <Text style={styles.expandBtnText}>
                        {isExpanded ? t('actions.close') : t('manufacturer.procurement.scoreLabel')}
                      </Text>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={Burgundy.goldLight}
                      />
                    </Pressable>

                    {isExpanded && (
                      <View style={styles.expandedDetails}>
                        <Text style={styles.detailSubhead}>{t('manufacturer.procurement.scoreLabel')}</Text>
                        {item.explanationPoints.map((pt) => (
                          <Text key={pt} style={styles.detailPoint}>
                            • {pt}
                          </Text>
                        ))}

                        <Text style={[styles.detailSubhead, { marginTop: 6 }]}>
                          {t('manufacturer.procurement.qualityScore')}
                        </Text>
                        {item.eligibilityChecks.map((chk) => (
                          <View key={chk.key} style={styles.chkRow}>
                            <Ionicons
                              name={
                                chk.status === 'PASS'
                                  ? 'checkmark-circle'
                                  : chk.status === 'PARTIAL'
                                  ? 'alert-circle'
                                  : 'close-circle'
                              }
                              size={15}
                              color={
                                chk.status === 'PASS'
                                  ? Burgundy.mintText
                                  : chk.status === 'PARTIAL'
                                  ? Burgundy.goldLight
                                  : Burgundy.redText
                              }
                            />
                            <Text style={styles.chkLabel}>{chk.label}:</Text>
                            <Text style={styles.chkDetail}>{chk.detail}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>

                  {item.verificationStatus !== 'Verified' && (
                    <Text style={styles.chkDetail}>
                      {t('manufacturer.procurement.blockedUnverifiedTip')}
                    </Text>
                  )}

                  {/* Action Buttons */}
                  <View style={styles.cardActions}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={
                          item.verificationStatus !== 'Verified'
                            ? t('statuses.BLOCKED')
                            : item.availableQuantity > 0 && item.availableQuantity < activeRequest.requiredQuantity
                            ? `${t('manufacturer.procurement.issuePoBtn')} (${item.availableQuantity} ${item.unit})`
                            : t('manufacturer.procurement.issuePoBtn')
                        }
                        compact
                        disabled={
                          !item.matchedIngredientId ||
                          item.availableQuantity <= 0 ||
                          isIneligible ||
                          item.verificationStatus !== 'Verified'
                        }
                        onPress={() => {
                          setModalError(null);
                          setPoTarget(item);
                        }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={t('manufacturer.procurement.requestQuoteBtn')}
                        variant="secondary"
                        compact
                        onPress={() => {
                          setModalError(null);
                          setQuoteTarget(item);
                        }}
                      />
                    </View>
                  </View>

                  <View style={styles.secondaryActions}>
                    <Pressable
                      onPress={() => setProfileTarget(item)}
                      style={styles.textLinkBtn}
                    >
                      <Ionicons name="business-outline" size={14} color={Burgundy.goldLight} />
                      <Text style={styles.textLinkLbl}>{t('manufacturer.procurement.fpoModals.fpoProfileTitle')}</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => toggleCompare(item.fpoId)}
                      style={[styles.compareToggle, isCompared && styles.compareToggleActive]}
                    >
                      <Ionicons
                        name={isCompared ? 'checkbox' : 'square-outline'}
                        size={15}
                        color={isCompared ? Burgundy.cream : Burgundy.goldLight}
                      />
                      <Text
                        style={[
                          styles.compareToggleText,
                          isCompared && styles.compareToggleTextActive,
                        ]}
                      >
                        {t('manufacturer.procurement.compareSelected', { count: compareIds.length })}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setActiveConversation('conv-4');
                        router.push('/shared/chat');
                      }}
                      style={styles.textLinkBtn}
                    >
                      <Ionicons name="chatbubble-outline" size={14} color={Burgundy.goldLight} />
                      <Text style={styles.textLinkLbl}>{t('nav.messages')}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
            {fpoQuotes
              .filter((q) => q.requestId === activeRequest.id)
              .map((q) => (
                <View key={q.id} style={styles.rankCard}>
                  <FrostedBackdrop intensity={22} />
                  <View style={styles.nameBadgeRow}>
                    <Text style={styles.fpoName}>{q.fpoName}</Text>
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
                  <Text style={styles.fpoLoc}>
                    {q.quotedPricePerUnit
                      ? `${formatINR(q.quotedPricePerUnit)}/${q.unit}`
                      : `${formatINR(q.targetPricePerUnit ?? 0)}/${q.unit}`}{' '}
                    · {formatINR(q.deliveryCharge)} · {q.paymentTerms}
                  </Text>
                  {q.notes ? <Text style={styles.detailPoint}>{q.notes}</Text> : null}
                </View>
              ))}
          </View>
        )}
      </ScrollView>

      {/* Modals */}
      <FpoProfileModal
        visible={Boolean(profileTarget)}
        ranking={profileTarget}
        onClose={() => setProfileTarget(null)}
        onIssuePO={(r) => {
          setModalError(null);
          setPoTarget(r);
        }}
        onRequestQuote={(r) => {
          setModalError(null);
          setQuoteTarget(r);
        }}
      />

      <CompareFposModal
        visible={compareOpen}
        items={selectedCompareItems}
        requirement={activeRequest}
        onClose={() => setCompareOpen(false)}
        onIssuePO={(r) => {
          setModalError(null);
          setPoTarget(r);
        }}
      />

      <IssuePoModal
        visible={Boolean(poTarget)}
        ranking={poTarget}
        requirement={activeRequest}
        submitting={modalSubmitting}
        errorText={modalError}
        onClose={() => setPoTarget(null)}
        onSubmit={handleConfirmSinglePO}
      />

      <RequestQuoteModal
        visible={Boolean(quoteTarget)}
        ranking={quoteTarget}
        requirement={activeRequest}
        submitting={modalSubmitting}
        errorText={modalError}
        onClose={() => setQuoteTarget(null)}
        onSubmit={handleConfirmQuote}
      />

      <SplitProcurementModal
        visible={splitOpen}
        requirement={activeRequest}
        rankings={activeRankings}
        submitting={modalSubmitting}
        errorText={modalError}
        onClose={() => setSplitOpen(false)}
        onConfirmSplit={handleConfirmSplit}
      />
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
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(24),
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 23, color: Burgundy.cream, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  toggleFormBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
  },
  toggleFormText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  requestsBarWrap: { marginTop: 14, gap: 8 },
  requestsBarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: Burgundy.goldLight },
  addReqChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.md,
  },
  addReqText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  requestsScroll: { gap: 10, paddingVertical: 2 },
  reqTab: {
    width: 205,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 11,
    gap: 5,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  reqTabActive: { borderColor: Burgundy.gold, borderWidth: 1.5, backgroundColor: Burgundy.glassElevated },
  reqTabTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  reqTabTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, flex: 1 },
  reqTabTitleActive: { color: Burgundy.goldLight },
  reqTabSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  reqTabActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  miniIconAction: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  miniActionTxt: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  formCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 11,
    position: 'relative',
    overflow: 'hidden',
    ...Shadows.card,
    ...WebGlassStyle.card(20),
  },
  formHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  formHeading: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  cancelEdit: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  fieldWrap: { gap: 5 },
  fieldLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  presetRow: { flexDirection: 'row', gap: 7, paddingVertical: 2 },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassInput,
  },
  presetChipActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  presetChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  presetChipTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
  gradeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassInput,
  },
  gradeChipActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  gradeChipText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  gradeChipTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Burgundy.cream,
    backgroundColor: Burgundy.glassInput,
    ...WebGlassStyle.input(14),
  },
  row2: { flexDirection: 'row', gap: 10 },
  unitSwitch: {
    flexDirection: 'row',
    height: 42,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 3,
  },
  unitBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  unitBtnActive: { backgroundColor: Burgundy.chilliRed },
  unitBtnText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamMuted },
  unitBtnTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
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
  errText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.redText, flex: 1 },
  warnBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 12,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  warnBannerText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.goldLight, flex: 1, lineHeight: 17 },
  errBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.md,
    padding: 12,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  loadingCard: {
    marginTop: 16,
    backgroundColor: Burgundy.glass,
    borderRadius: Radii.lg,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  loadingText: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Burgundy.creamMuted },
  resultsSection: { marginTop: 16, gap: 12 },
  reqSummaryCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(20),
  },
  reqSummaryTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream, marginTop: 2 },
  reqSummaryMeta: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight, marginTop: 2 },
  reqSummaryAddr: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  splitBanner: {
    backgroundColor: Burgundy.goldSoft,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  splitBannerHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  splitBannerTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  splitBannerBody: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 17 },
  splitSecondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(16),
  },
  splitSecondaryText: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, flex: 1 },
  filterTabsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterTab: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.input(14),
  },
  filterTabActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  filterTabText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamMuted },
  filterTabTextActive: { color: Burgundy.cream },
  compareBar: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.elevated(22),
  },
  compareBarText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  compareBarBtns: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clearText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.goldLight },
  emptyCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    position: 'relative',
    overflow: 'hidden',
    ...WebGlassStyle.card(18),
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Burgundy.cream },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, textAlign: 'center', lineHeight: 18 },
  rankCard: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 12,
    position: 'relative',
    overflow: 'hidden',
    ...Shadows.card,
    ...WebGlassStyle.card(20),
  },
  topEligibleCard: { borderColor: Burgundy.gold, borderWidth: 1.5 },
  ineligibleCard: { opacity: 0.88, backgroundColor: Burgundy.glassDark },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Burgundy.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeMuted: { backgroundColor: Burgundy.creamSubtle },
  rankText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  rankTextMuted: { color: Burgundy.creamMuted },
  nameBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  fpoName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Burgundy.cream, flexShrink: 1 },
  fpoLoc: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  scorePill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: Burgundy.chilliRed,
    borderWidth: 1,
    borderColor: Burgundy.gold,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
  },
  scorePillMuted: { backgroundColor: Burgundy.glassDark, borderColor: Burgundy.glassBorder },
  scoreNum: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.goldLight },
  scoreLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamSoft },
  metricsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 8,
  },
  metricTile: { minWidth: '21%', gap: 2 },
  tileLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.5 },
  tileVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  breakdownBox: { gap: 6 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, width: 105 },
  barTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Burgundy.glassDark,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3 },
  barNum: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream, width: 26, textAlign: 'right' },
  explainBox: {
    backgroundColor: Burgundy.mintBg,
    borderWidth: 1,
    borderColor: 'rgba(167, 227, 184, 0.25)',
    borderRadius: Radii.md,
    padding: 10,
    gap: 6,
  },
  explainBoxAmber: { backgroundColor: Burgundy.goldSoft, borderColor: Burgundy.glassBorderStrong },
  explainBoxRed: { backgroundColor: Burgundy.redBg, borderColor: 'rgba(255, 180, 172, 0.3)' },
  explainSummary: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  expandBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  expandBtnText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  expandedDetails: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
    gap: 4,
  },
  detailSubhead: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 0.7, color: Burgundy.creamMuted },
  detailPoint: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  chkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  chkLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  chkDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, flex: 1 },
  cardActions: { flexDirection: 'row', gap: 8 },
  secondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  textLinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  textLinkLbl: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  compareToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glassInput,
  },
  compareToggleActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.gold },
  compareToggleText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  compareToggleTextActive: { color: Burgundy.cream },
});
