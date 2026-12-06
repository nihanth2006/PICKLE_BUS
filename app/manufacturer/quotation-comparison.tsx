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
import { Colors, Fonts, Radii, Shadows } from '@/constants/theme';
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

function defaultDeliveryDateIso(daysAhead = 5): string {
  const dt = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return dt.toISOString().slice(0, 10);
}

export default function QuotationComparisonScreen() {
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
    <View style={styles.root}>
      <TopBar title="FPO Ranking & Sourcing" showBack avatarText={avatarText} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header Hero */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroKicker}>RULE-BASED PROCUREMENT ENGINE</Text>
              <Text style={styles.heroTitle}>Raw Material FPO Matching</Text>
            </View>
            <Pressable
              onPress={() => setFormCollapsed((v) => !v)}
              style={styles.toggleFormBtn}
            >
              <Ionicons
                name={formCollapsed ? 'create-outline' : 'chevron-up'}
                size={16}
                color={Colors.goldLight}
              />
              <Text style={styles.toggleFormText}>
                {formCollapsed ? 'Edit / Add Request' : 'Collapse Form'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.heroSub}>
            Deterministic weighted scoring: Quality (30%) · Delivery (25%) · Price (25%) · Stock Availability (20%)
          </Text>
        </View>

        {/* Saved / Multiple Procurement Requests Bar */}
        {procurementRequests.length > 0 && (
          <View style={styles.requestsBarWrap}>
            <View style={styles.requestsBarHeader}>
              <Text style={styles.sectionKicker}>
                PROCUREMENT REQUESTS ({procurementRequests.length})
              </Text>
              <Pressable onPress={handleStartNewRequest} style={styles.addReqChip}>
                <Ionicons name="add" size={14} color={Colors.primaryGreen} />
                <Text style={styles.addReqText}>Add another material</Text>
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
                    <View style={styles.reqTabTop}>
                      <Text
                        style={[styles.reqTabTitle, isSelected && styles.reqTabTitleActive]}
                        numberOfLines={1}
                      >
                        {req.rawMaterial}
                      </Text>
                      <StatusBadge
                        label={req.status}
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
                        <Ionicons name="pencil-outline" size={13} color={Colors.primaryGreen} />
                        <Text style={styles.miniActionTxt}>Edit</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => removeProcurementRequest(req.id)}
                        hitSlop={6}
                        style={styles.miniIconAction}
                      >
                        <Ionicons name="trash-outline" size={13} color={Colors.chiliRedDark} />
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
            <View style={styles.formHeaderRow}>
              <Text style={styles.formHeading}>
                {editingRequestId ? 'Update Procurement Requirement' : 'Enter Raw Material Requirement'}
              </Text>
              {editingRequestId && (
                <Pressable onPress={() => setEditingRequestId(null)}>
                  <Text style={styles.cancelEdit}>Cancel edit</Text>
                </Pressable>
              )}
            </View>

            <Text style={styles.fieldLabel}>Select Raw Material / Product</Text>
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
              placeholder="Or type custom raw material name"
              style={styles.input}
            />

            <View style={styles.row2}>
              <View style={[styles.fieldWrap, { flex: 1.3 }]}>
                <Text style={styles.fieldLabel}>Required Quantity</Text>
                <TextInput
                  value={quantityStr}
                  onChangeText={(t) => setQuantityStr(t.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="e.g. 1200"
                  style={styles.input}
                />
              </View>
              <View style={[styles.fieldWrap, { flex: 0.9 }]}>
                <Text style={styles.fieldLabel}>Unit</Text>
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
              <Text style={styles.fieldLabel}>Required Quality Grade</Text>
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
                placeholder="e.g. Totapuri · Grade A"
                style={styles.input}
              />
            </View>

            <View style={styles.row2}>
              <View style={[styles.fieldWrap, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>Max Budget (₹/{unit})</Text>
                <TextInput
                  value={maxPriceStr}
                  onChangeText={(t) => setMaxPriceStr(t.replace(/[^0-9]/g, ''))}
                  keyboardType="numeric"
                  placeholder="e.g. 46"
                  style={styles.input}
                />
              </View>
              <View style={[styles.fieldWrap, { flex: 1 }]}>
                <Text style={styles.fieldLabel}>Required Delivery Date</Text>
                <TextInput
                  value={deliveryDate}
                  onChangeText={setDeliveryDate}
                  placeholder="YYYY-MM-DD"
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>Manufacturing Unit Delivery Address</Text>
              <TextInput
                value={deliveryAddress}
                onChangeText={setDeliveryAddress}
                placeholder="Plant address, city, state, pin code"
                style={styles.input}
              />
            </View>

            <View style={styles.fieldWrap}>
              <Text style={styles.fieldLabel}>Procurement Notes (Optional)</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Packaging, moisture tolerance, or split preference"
                style={styles.input}
              />
            </View>

            {formError ? (
              <View style={styles.errBox}>
                <Ionicons name="alert-circle" size={16} color={Colors.chiliRedDark} />
                <Text style={styles.errText}>{formError}</Text>
              </View>
            ) : null}

            <Button
              title={
                evaluating
                  ? 'Evaluating Registered FPOs...'
                  : editingRequestId
                  ? 'Update & Re-Rank FPOs'
                  : 'Search & Rank Registered FPOs'
              }
              loading={evaluating}
              disabled={evaluating}
              fullWidth
              leftIcon={<Ionicons name="analytics-outline" size={17} color={Colors.white} />}
              onPress={handleEvaluateSubmit}
            />
          </View>
        )}

        {/* Database Status / Migration Notice */}
        {(fpoMigrationPending || marketplaceMigrationPending) && (
          <View style={styles.warnBanner}>
            <Ionicons name="server-outline" size={18} color={Colors.turmericText} />
            <Text style={styles.warnBannerText}>
              Run <Text style={{ fontFamily: Fonts.sansBold }}>supabase/two_way_marketplace_migration.sql</Text> in Supabase SQL Editor to enable live two-way request dispatching, FPO quote responses, and verified atomic PO locking.
            </Text>
          </View>
        )}

        {fpoDataError ? (
          <View style={styles.errBanner}>
            <Ionicons name="warning-outline" size={18} color={Colors.chiliRedDark} />
            <Text style={styles.errText}>{fpoDataError}</Text>
            <Button title="Retry" compact variant="secondary" onPress={() => loadRegisteredFpos()} />
          </View>
        ) : null}

        {/* Loading indicator */}
        {fpoLoading && activeRankings.length === 0 && (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={Colors.primaryGreen} />
            <Text style={styles.loadingText}>Loading registered FPOs from Supabase...</Text>
          </View>
        )}

        {/* Step 2: Ranking Results */}
        {activeRequest && (
          <View style={styles.resultsSection}>
            <View style={styles.reqSummaryCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionKicker}>ACTIVE REQUIREMENT EVALUATION</Text>
                <Text style={styles.reqSummaryTitle}>
                  {activeRequest.rawMaterial} · {formatWeight(activeRequest.requiredQuantity, activeRequest.unit)}
                </Text>
                <Text style={styles.reqSummaryMeta}>
                  Grade: {activeRequest.qualityGrade} · Max {formatINR(activeRequest.maxPricePerUnit)}/{activeRequest.unit} · By {activeRequest.requiredDeliveryDate}
                </Text>
                <Text style={styles.reqSummaryAddr} numberOfLines={1}>
                  Deliver to: {activeRequest.deliveryAddress}
                </Text>
              </View>
              <Button
                title="Refresh FPOs"
                variant="secondary"
                compact
                onPress={() => loadRegisteredFpos()}
              />
            </View>

            {/* Split Procurement Banner when no single FPO covers full stock OR multiple stock holders exist */}
            {needsSplitAlert && splitPreview && splitPreview.allocations.length > 0 && (
              <View style={styles.splitBanner}>
                <View style={styles.splitBannerHead}>
                  <Ionicons name="git-branch-outline" size={18} color={Colors.turmericText} />
                  <Text style={styles.splitBannerTitle}>
                    Split Procurement Recommended
                  </Text>
                </View>
                <Text style={styles.splitBannerBody}>
                  No single fully eligible FPO holds all {activeRequest.requiredQuantity} {activeRequest.unit}. You can split this order across {splitPreview.allocations.length} FPOs to cover{' '}
                  {splitPreview.allocatedQuantity} {activeRequest.unit} at an average rate of{' '}
                  {formatINR(splitPreview.weightedAvgPrice)}/{activeRequest.unit}.
                </Text>
                <Button
                  title="Open Split Order Planner"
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
                <Text style={styles.splitSecondaryText}>
                  Want to diversify supply risk across multiple FPOs?
                </Text>
                <Button
                  title="Split Order"
                  variant="secondary"
                  compact
                  leftIcon={<Ionicons name="git-branch-outline" size={14} color={Colors.primaryGreen} />}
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
                  ['all', `All (${counts.all})`],
                  ['eligible', `Eligible (${counts.eligible})`],
                  ['partially_eligible', `Partial (${counts.partial})`],
                  ['ineligible', `Ineligible (${counts.ineligible})`],
                ] as const
              ).map(([key, label]) => {
                const active = eligibilityFilter === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setEligibilityFilter(key)}
                    style={[styles.filterTab, active && styles.filterTabActive]}
                  >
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
                <Text style={styles.compareBarText}>
                  {compareIds.length} FPOs selected for comparison
                </Text>
                <View style={styles.compareBarBtns}>
                  <Pressable onPress={() => setCompareIds([])}>
                    <Text style={styles.clearText}>Clear</Text>
                  </Pressable>
                  <Button
                    title="Compare Now"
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
                <Ionicons name="leaf-outline" size={30} color={Colors.muted} />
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
                      <Text style={styles.tileLabel}>AVAILABLE</Text>
                      <Text style={styles.tileVal}>
                        {formatWeight(item.availableQuantity, item.unit)}
                      </Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.tileLabel}>DELIVERY</Text>
                      <Text style={styles.tileVal} numberOfLines={1}>
                        {item.estimatedDeliveryLabel}
                      </Text>
                    </View>
                    <View style={styles.metricTile}>
                      <Text style={styles.tileLabel}>DOCS</Text>
                      <StatusBadge
                        label={item.docsVerified ? 'Verified' : item.verificationStatus}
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
                        ['Quality (30%)', item.breakdown.qualityScore, Colors.primaryGreen],
                        ['Delivery (25%)', item.breakdown.deliveryScore, Colors.blue],
                        ['Price (25%)', item.breakdown.priceScore, Colors.turmericYellow],
                        ['Stock Avail. (20%)', item.breakdown.availabilityScore, Colors.darkGreen],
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
                        {isExpanded ? 'Hide score breakdown & checks' : 'Why this score? View 5 checks'}
                      </Text>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={Colors.primaryGreen}
                      />
                    </Pressable>

                    {isExpanded && (
                      <View style={styles.expandedDetails}>
                        <Text style={styles.detailSubhead}>RULE-BASED SCORE EXPLANATION</Text>
                        {item.explanationPoints.map((pt) => (
                          <Text key={pt} style={styles.detailPoint}>
                            • {pt}
                          </Text>
                        ))}

                        <Text style={[styles.detailSubhead, { marginTop: 6 }]}>
                          ELIGIBILITY VERIFICATION (5 CHECKS)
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
                                  ? Colors.primaryGreen
                                  : chk.status === 'PARTIAL'
                                  ? Colors.turmericText
                                  : Colors.chiliRed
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
                      Direct PO blocked until FPO verification is approved — Request Quote remains open for negotiation.
                    </Text>
                  )}

                  {/* Action Buttons */}
                  <View style={styles.cardActions}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={
                          item.verificationStatus !== 'Verified'
                            ? 'PO Blocked (Unverified)'
                            : item.availableQuantity > 0 && item.availableQuantity < activeRequest.requiredQuantity
                            ? `PO (${item.availableQuantity} ${item.unit})`
                            : 'Issue PO'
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
                        title="Request Quote"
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
                      <Ionicons name="business-outline" size={14} color={Colors.primaryGreen} />
                      <Text style={styles.textLinkLbl}>View FPO Profile</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => toggleCompare(item.fpoId)}
                      style={[styles.compareToggle, isCompared && styles.compareToggleActive]}
                    >
                      <Ionicons
                        name={isCompared ? 'checkbox' : 'square-outline'}
                        size={15}
                        color={isCompared ? Colors.white : Colors.primaryGreen}
                      />
                      <Text
                        style={[
                          styles.compareToggleText,
                          isCompared && styles.compareToggleTextActive,
                        ]}
                      >
                        {isCompared ? 'Comparing' : 'Compare'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setActiveConversation('conv-4');
                        router.push('/shared/chat');
                      }}
                      style={styles.textLinkBtn}
                    >
                      <Ionicons name="chatbubble-outline" size={14} color={Colors.primaryGreen} />
                      <Text style={styles.textLinkLbl}>Chat</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
            {fpoQuotes
              .filter((q) => q.requestId === activeRequest.id)
              .map((q) => (
                <View key={q.id} style={styles.rankCard}>
                  <View style={styles.nameBadgeRow}>
                    <Text style={styles.fpoName}>{q.fpoName} · Quote Response</Text>
                    <StatusBadge
                      label={q.status}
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
                      ? `Quoted ${formatINR(q.quotedPricePerUnit)}/${q.unit}`
                      : `Target ${formatINR(q.targetPricePerUnit ?? 0)}/${q.unit}`}{' '}
                    · Freight {formatINR(q.deliveryCharge)} · {q.paymentTerms}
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.cream },
  scroll: { paddingHorizontal: 18, paddingBottom: 40 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Colors.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 23, color: Colors.white, marginTop: 2 },
  heroSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.mintText, lineHeight: 16 },
  toggleFormBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
  },
  toggleFormText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Colors.goldLight },
  requestsBarWrap: { marginTop: 14, gap: 8 },
  requestsBarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.8, color: Colors.muted },
  addReqChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.paleGreen,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.md,
  },
  addReqText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  requestsScroll: { gap: 10, paddingVertical: 2 },
  reqTab: {
    width: 205,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 11,
    gap: 5,
  },
  reqTabActive: { borderColor: Colors.primaryGreen, borderWidth: 1.5, backgroundColor: Colors.paleGreen },
  reqTabTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  reqTabTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.ink, flex: 1 },
  reqTabTitleActive: { color: Colors.darkGreen },
  reqTabSub: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  reqTabActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  miniIconAction: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  miniActionTxt: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Colors.primaryGreen },
  formCard: {
    marginTop: 14,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 11,
    ...Shadows.card,
  },
  formHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  formHeading: { fontFamily: Fonts.serif, fontSize: 20, color: Colors.ink },
  cancelEdit: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.chiliRedDark },
  fieldWrap: { gap: 5 },
  fieldLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.ink },
  presetRow: { flexDirection: 'row', gap: 7, paddingVertical: 2 },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.creamWarm,
  },
  presetChipActive: { backgroundColor: Colors.primaryGreen, borderColor: Colors.primaryGreen },
  presetChipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.ink },
  presetChipTextActive: { fontFamily: Fonts.sansBold, color: Colors.white },
  gradeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    backgroundColor: Colors.white,
  },
  gradeChipActive: { backgroundColor: Colors.paleGreen, borderColor: Colors.primaryGreen },
  gradeChipText: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  gradeChipTextActive: { fontFamily: Fonts.sansBold, color: Colors.darkGreen },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: Colors.ink,
    backgroundColor: Colors.cream,
  },
  row2: { flexDirection: 'row', gap: 10 },
  unitSwitch: {
    flexDirection: 'row',
    height: 42,
    backgroundColor: Colors.creamDark,
    borderRadius: Radii.md,
    padding: 3,
  },
  unitBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  unitBtnActive: { backgroundColor: Colors.white },
  unitBtnText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.muted },
  unitBtnTextActive: { fontFamily: Fonts.sansBold, color: Colors.darkGreen },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.chiliRedSoft,
    borderRadius: Radii.md,
    padding: 10,
  },
  errText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.chiliRedDark, flex: 1 },
  warnBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: Colors.turmericYellow,
    borderRadius: Radii.md,
    padding: 12,
  },
  warnBannerText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.turmericText, flex: 1, lineHeight: 17 },
  errBanner: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    backgroundColor: Colors.chiliRedSoft,
    borderRadius: Radii.md,
    padding: 12,
  },
  loadingCard: {
    marginTop: 16,
    backgroundColor: Colors.white,
    borderRadius: Radii.lg,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.line,
  },
  loadingText: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Colors.muted },
  resultsSection: { marginTop: 16, gap: 12 },
  reqSummaryCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reqSummaryTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Colors.ink, marginTop: 2 },
  reqSummaryMeta: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Colors.primaryGreen, marginTop: 2 },
  reqSummaryAddr: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, marginTop: 2 },
  splitBanner: {
    backgroundColor: Colors.turmericBanner,
    borderWidth: 1,
    borderColor: Colors.turmericYellow,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
  },
  splitBannerHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  splitBannerTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: Colors.turmericText },
  splitBannerBody: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.ink, lineHeight: 17 },
  splitSecondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.creamWarm,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  splitSecondaryText: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, flex: 1 },
  filterTabsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterTab: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.line,
    backgroundColor: Colors.white,
  },
  filterTabActive: { backgroundColor: Colors.darkGreen, borderColor: Colors.darkGreen },
  filterTabText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.muted },
  filterTabTextActive: { color: Colors.white },
  compareBar: {
    backgroundColor: Colors.darkGreen,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  compareBarText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.white },
  compareBarBtns: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  clearText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.mintText },
  emptyCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.lg,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontFamily: Fonts.serif, fontSize: 19, color: Colors.ink },
  emptySub: { fontFamily: Fonts.sans, fontSize: 12, color: Colors.muted, textAlign: 'center', lineHeight: 18 },
  rankCard: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radii.xl,
    padding: 15,
    gap: 12,
    ...Shadows.card,
  },
  topEligibleCard: { borderColor: Colors.primaryGreen, borderWidth: 1.5 },
  ineligibleCard: { opacity: 0.9, backgroundColor: Colors.creamWarm },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.paleGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeMuted: { backgroundColor: Colors.greySoft },
  rankText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Colors.primaryGreen },
  rankTextMuted: { color: Colors.grey },
  nameBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  fpoName: { fontFamily: Fonts.sansBold, fontSize: 15, color: Colors.ink, flexShrink: 1 },
  fpoLoc: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted },
  scorePill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: Colors.darkGreen,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
  },
  scorePillMuted: { backgroundColor: Colors.grey },
  scoreNum: { fontFamily: Fonts.serif, fontSize: 18, color: Colors.goldLight },
  scoreLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Colors.mintText },
  metricsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    backgroundColor: Colors.creamWarm,
    borderRadius: Radii.md,
    padding: 10,
    gap: 8,
  },
  metricTile: { minWidth: '21%', gap: 2 },
  tileLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: Colors.muted, letterSpacing: 0.5 },
  tileVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Colors.ink },
  breakdownBox: { gap: 6 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, width: 105 },
  barTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.creamDark,
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 3 },
  barNum: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.ink, width: 26, textAlign: 'right' },
  explainBox: {
    backgroundColor: Colors.paleGreen,
    borderRadius: Radii.md,
    padding: 10,
    gap: 6,
  },
  explainBoxAmber: { backgroundColor: Colors.turmericBanner },
  explainBoxRed: { backgroundColor: Colors.chiliRedSoft },
  explainSummary: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Colors.ink, lineHeight: 16 },
  expandBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  expandBtnText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.primaryGreen },
  expandedDetails: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.softGreenBorder,
    gap: 4,
  },
  detailSubhead: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 0.7, color: Colors.muted },
  detailPoint: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.ink, lineHeight: 16 },
  chkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  chkLabel: { fontFamily: Fonts.sansBold, fontSize: 11, color: Colors.ink },
  chkDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Colors.muted, flex: 1 },
  cardActions: { flexDirection: 'row', gap: 8 },
  secondaryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.line,
  },
  textLinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 },
  textLinkLbl: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Colors.primaryGreen },
  compareToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.softGreenBorder,
    backgroundColor: Colors.white,
  },
  compareToggleActive: { backgroundColor: Colors.primaryGreen, borderColor: Colors.primaryGreen },
  compareToggleText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Colors.primaryGreen },
  compareToggleTextActive: { color: Colors.white },
});
