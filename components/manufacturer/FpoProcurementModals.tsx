import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { formatINR, formatWeight } from '@/utils/format';
import {
  FpoRankingResult,
  ProcurementRequirement,
  SplitAllocationItem,
  SplitAllocationPlan,
} from '@/types';
import { buildSplitAllocationPlan } from '@/services/fpoRankingEngine';
import { translateStatus, useTranslation } from '@/lib/i18n';

/* ============================================================================
 * 1. FPO Profile Modal
 * ============================================================================ */
interface FpoProfileModalProps {
  visible: boolean;
  ranking: FpoRankingResult | null;
  onClose: () => void;
  onIssuePO: (ranking: FpoRankingResult) => void;
  onRequestQuote: (ranking: FpoRankingResult) => void;
}

export function FpoProfileModal({
  visible,
  ranking,
  onClose,
  onIssuePO,
  onRequestQuote,
}: FpoProfileModalProps) {
  const { t } = useTranslation();
  if (!ranking) return null;
  const { fpoRecord } = ranking;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheetLarge} onPress={(e) => e.stopPropagation()}>
          <FrostedBackdrop variant="elevated" intensity={38} />
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.fpoProfileTitle')}</Text>
              <Text style={styles.modalTitle}>{fpoRecord.orgName}</Text>
              <Text style={styles.modalSub}>
                {fpoRecord.supplierType} · {ranking.fpoLocation}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Burgundy.cream} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
            <View style={styles.metaGrid}>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>{t('onboardingStatus.title')}</Text>
                <StatusBadge
                  label={translateStatus(fpoRecord.verificationStatus)}
                  tone={
                    fpoRecord.verificationStatus === 'Verified'
                      ? 'green'
                      : fpoRecord.verificationStatus === 'Rejected'
                      ? 'red'
                      : 'amber'
                  }
                />
              </View>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>REG / FSSAI</Text>
                <Text style={styles.metaVal}>{ranking.fssaiOrRegNo}</Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>CONTACT PERSON</Text>
                <Text style={styles.metaVal}>{fpoRecord.contactPerson || 'Primary Coordinator'}</Text>
              </View>
              <View style={styles.metaCell}>
                <Text style={styles.metaLabel}>PHONE / LEAD TIME</Text>
                <Text style={styles.metaVal}>
                  {fpoRecord.mobile || 'On file'} · {ranking.estimatedDeliveryLabel}
                </Text>
              </View>
            </View>

            <View style={styles.sectionBlock}>
              <FrostedBackdrop />
              <Text style={styles.blockTitle}>Serviceable Delivery Locations</Text>
              <Text style={styles.blockBody}>
                {fpoRecord.serviceableLocations.length > 0
                  ? fpoRecord.serviceableLocations.join(', ')
                  : `${fpoRecord.city || fpoRecord.district || 'Regional'} (${fpoRecord.state || 'AP/TS'})`}
              </Text>
            </View>

            <View style={styles.sectionBlock}>
              <FrostedBackdrop />
              <Text style={styles.blockTitle}>
                Active Raw Material Inventory ({fpoRecord.inventory.length})
              </Text>
              {fpoRecord.inventory.length === 0 ? (
                <Text style={styles.emptySmall}>No inventory lots published.</Text>
              ) : (
                fpoRecord.inventory.map((ing) => (
                  <View key={ing.id} style={styles.miniRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniTitle}>
                        {ing.name} · {ing.grade}
                      </Text>
                      <Text style={styles.miniSub}>
                        Lot {ing.lotId} · {formatWeight(ing.availableKg, ing.unit)} ready
                      </Text>
                    </View>
                    <Text style={styles.miniPrice}>
                      {formatINR(ing.pricePerKg)}/{ing.unit}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <View style={styles.sectionBlock}>
              <FrostedBackdrop />
              <Text style={styles.blockTitle}>
                Quality Inspection History ({fpoRecord.qualityRecords.length})
              </Text>
              {fpoRecord.qualityRecords.length === 0 ? (
                <Text style={styles.emptySmall}>No prior lab inspection records recorded yet.</Text>
              ) : (
                fpoRecord.qualityRecords.slice(0, 4).map((qr) => (
                  <View key={qr.id} style={styles.miniRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniTitle}>
                        {qr.ingredientName} · {qr.gradeResult}
                      </Text>
                      <Text style={styles.miniSub}>
                        {qr.certificateNo} · Moisture {qr.moisturePct} · {qr.inspectionDate}
                      </Text>
                    </View>
                    <StatusBadge
                      label={translateStatus(qr.status)}
                      tone={qr.status === 'ACCEPTED' ? 'green' : qr.status === 'ISSUE' ? 'red' : 'amber'}
                    />
                  </View>
                ))
              )}
            </View>

            <View style={styles.sectionBlock}>
              <FrostedBackdrop />
              <Text style={styles.blockTitle}>
                {t('manufacturer.procurement.deliveryWindow')} ({fpoRecord.shipments.length})
              </Text>
              {fpoRecord.shipments.length === 0 ? (
                <Text style={styles.emptySmall}>{t('actions.none')}</Text>
              ) : (
                fpoRecord.shipments.slice(0, 4).map((shp) => (
                  <View key={shp.id} style={styles.miniRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniTitle}>{shp.ingredientSummary}</Text>
                      <Text style={styles.miniSub}>
                        {shp.origin} → {shp.destination} · {shp.expectedDate}
                      </Text>
                    </View>
                    <StatusBadge
                      label={translateStatus(shp.status)}
                      tone={shp.status === 'DELIVERED' ? 'green' : 'blue'}
                    />
                  </View>
                ))
              )}
            </View>
          </ScrollView>

          <View style={styles.modalActions}>
            <View style={{ flex: 1 }}>
              <Button
                title={t('manufacturer.procurement.requestQuoteBtn')}
                variant="secondary"
                compact
                onPress={() => {
                  onClose();
                  onRequestQuote(ranking);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={
                  ranking.verificationStatus === 'Verified'
                    ? t('manufacturer.procurement.issuePoBtn')
                    : translateStatus('BLOCKED')
                }
                compact
                disabled={
                  !ranking.matchedIngredientId ||
                  ranking.availableQuantity <= 0 ||
                  ranking.verificationStatus !== 'Verified'
                }
                onPress={() => {
                  onClose();
                  onIssuePO(ranking);
                }}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ============================================================================
 * 2. Compare FPOs Side-by-Side Modal
 * ============================================================================ */
interface CompareFposModalProps {
  visible: boolean;
  items: FpoRankingResult[];
  requirement: ProcurementRequirement | null;
  onClose: () => void;
  onIssuePO: (ranking: FpoRankingResult) => void;
}

export function CompareFposModal({
  visible,
  items,
  requirement,
  onClose,
  onIssuePO,
}: CompareFposModalProps) {
  const { t } = useTranslation();
  if (!visible || items.length === 0 || !requirement) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheetLarge} onPress={(e) => e.stopPropagation()}>
          <FrostedBackdrop variant="elevated" intensity={38} />
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.compareTitle')}</Text>
              <Text style={styles.modalTitle}>
                {requirement.rawMaterial} ({requirement.requiredQuantity} {requirement.unit})
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Burgundy.cream} />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.compareRow}>
                {items.map((item) => (
                  <View key={item.id} style={styles.compareCol}>
                    <FrostedBackdrop />
                    <View style={styles.compareHead}>
                      <Text style={styles.compareRank}>Rank #{item.rankPosition}</Text>
                      <Text style={styles.compareName} numberOfLines={2}>
                        {item.fpoName}
                      </Text>
                      <Text style={styles.compareLoc}>{item.fpoLocation}</Text>
                      <View style={styles.compareScoreBox}>
                        <Text style={styles.compareScore}>{item.breakdown.totalScore}/100</Text>
                      </View>
                    </View>

                    {[
                      [t('manufacturer.procurement.scoreLabel'), `${item.breakdown.totalScore}/100`],
                      [t('manufacturer.procurement.priceScore'), `${formatINR(item.pricePerUnit)}/${item.unit}`],
                      [t('manufacturer.procurement.availableQty'), `${item.availableQuantity} ${item.unit}`],
                      [t('manufacturer.procurement.deliveryWindow'), item.estimatedDeliveryLabel],
                      [t('onboardingStatus.title'), translateStatus(item.docsVerified ? 'VERIFIED' : item.verificationStatus)],
                      [t('manufacturer.procurement.qualityScore'), `${item.breakdown.qualityScore}/100`],
                      [t('manufacturer.procurement.deliveryScore'), `${item.breakdown.deliveryScore}/100`],
                      [t('manufacturer.procurement.priceScore'), `${item.breakdown.priceScore}/100`],
                      [t('manufacturer.procurement.reliabilityScore'), `${item.breakdown.availabilityScore}/100`],
                    ].map(([lbl, val]) => (
                      <View key={lbl} style={styles.compareCell}>
                        <Text style={styles.compareLbl}>{lbl}</Text>
                        <Text style={styles.compareVal}>{val}</Text>
                      </View>
                    ))}

                    <Button
                      title={
                        item.verificationStatus === 'Verified'
                          ? t('manufacturer.procurement.issuePoBtn')
                          : translateStatus('BLOCKED')
                      }
                      compact
                      disabled={
                        !item.matchedIngredientId ||
                        item.availableQuantity <= 0 ||
                        item.verificationStatus !== 'Verified'
                      }
                      onPress={() => {
                        onClose();
                        onIssuePO(item);
                      }}
                      style={{ marginTop: 10 }}
                    />
                  </View>
                ))}
              </View>
            </ScrollView>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ============================================================================
 * 3. Issue Single PO Modal
 * ============================================================================ */
interface IssuePoModalProps {
  visible: boolean;
  ranking: FpoRankingResult | null;
  requirement: ProcurementRequirement | null;
  submitting: boolean;
  errorText: string | null;
  onClose: () => void;
  onSubmit: (params: { quantity: number; deliveryCharge: number; paymentTerms: string }) => void;
}

export function IssuePoModal({
  visible,
  ranking,
  requirement,
  submitting,
  errorText,
  onClose,
  onSubmit,
}: IssuePoModalProps) {
  const { t } = useTranslation();
  const [qtyStr, setQtyStr] = useState('');
  const [freightStr, setFreightStr] = useState('2500');
  const [terms, setTerms] = useState('50% advance · Balance within 15 days of accepted delivery');

  useEffect(() => {
    if (visible && ranking && requirement) {
      const suggested = Math.min(requirement.requiredQuantity, ranking.availableQuantity);
      setQtyStr(String(Math.max(1, suggested)));
    }
  }, [visible, ranking, requirement]);

  if (!ranking || !requirement) return null;

  const qty = Math.max(0, Math.round(Number(qtyStr) || 0));
  const freight = Math.max(0, Math.round(Number(freightStr) || 0));
  const subtotal = qty * ranking.pricePerUnit;
  const total = subtotal + freight;
  const exceedsStock = qty > ranking.availableQuantity;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <FrostedBackdrop variant="elevated" intensity={38} />
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.issuePoTitle')}</Text>
              <Text style={styles.modalTitle}>{ranking.fpoName}</Text>
              <Text style={styles.modalSub}>
                {ranking.matchedIngredientName} ({ranking.matchedGrade}) · {ranking.matchedLotId}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Burgundy.cream} />
            </Pressable>
          </View>

          {errorText ? (
            <View style={styles.errBox}>
              <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
              <Text style={styles.errText}>{errorText}</Text>
            </View>
          ) : null}

          <View style={styles.formField}>
            <Text style={styles.fieldLabel}>
              {t('manufacturer.procurement.fpoModals.qtyField', { unit: requirement.unit })} · {ranking.availableQuantity}{' '}
              {requirement.unit}
            </Text>
            <TextInput
              value={qtyStr}
              onChangeText={setQtyStr}
              keyboardType="numeric"
              style={styles.input}
              placeholder={t('manufacturer.procurement.fpoModals.qtyField', { unit: requirement.unit })}
            />
            {exceedsStock && (
              <Text style={styles.warnInline}>
                {ranking.availableQuantity} {requirement.unit}
              </Text>
            )}
          </View>

          <View style={styles.row2}>
            <View style={[styles.formField, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.targetPriceField', { unit: requirement.unit })}</Text>
              <View style={styles.readonlyField}>
                <Text style={styles.readonlyVal}>{formatINR(ranking.pricePerUnit)}</Text>
              </View>
            </View>
            <View style={[styles.formField, { flex: 1 }]}>
              <Text style={styles.fieldLabel}>Freight (₹)</Text>
              <TextInput
                value={freightStr}
                onChangeText={setFreightStr}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.formField}>
            <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.paymentTermsField')}</Text>
            <TextInput value={terms} onChangeText={setTerms} style={styles.input} />
          </View>

          <View style={styles.summaryStrip}>
            <FrostedBackdrop variant="elevated" intensity={24} />
            <View>
              <Text style={styles.summaryLabel}>{t('manufacturer.procurement.fpoModals.estimatedTotal')}</Text>
              <Text style={styles.summaryNote}>{requirement.deliveryAddress}</Text>
            </View>
            <Text style={styles.summaryVal}>{formatINR(total)}</Text>
          </View>

          <Button
            title={submitting ? t('actions.loading') : t('manufacturer.procurement.fpoModals.confirmPoBtn')}
            loading={submitting}
            disabled={submitting || qty <= 0 || exceedsStock}
            fullWidth
            onPress={() => onSubmit({ quantity: qty, deliveryCharge: freight, paymentTerms: terms })}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ============================================================================
 * 4. Request Quote (RFQ) Modal
 * ============================================================================ */
interface RequestQuoteModalProps {
  visible: boolean;
  ranking: FpoRankingResult | null;
  requirement: ProcurementRequirement | null;
  submitting: boolean;
  errorText: string | null;
  onClose: () => void;
  onSubmit: (params: { packaging: string; note: string }) => void;
}

export function RequestQuoteModal({
  visible,
  ranking,
  requirement,
  submitting,
  errorText,
  onClose,
  onSubmit,
}: RequestQuoteModalProps) {
  const { t } = useTranslation();
  const [packaging, setPackaging] = useState('Ventilated food-grade crates / drums');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (visible && requirement) {
      setNote(
        `Requesting firm quotation for ${requirement.requiredQuantity} ${requirement.unit} ${requirement.rawMaterial} (${requirement.qualityGrade}) delivered by ${requirement.requiredDeliveryDate}.`
      );
    }
  }, [visible, requirement]);

  if (!ranking || !requirement) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <FrostedBackdrop variant="elevated" intensity={38} />
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.requestQuoteTitle')}</Text>
              <Text style={styles.modalTitle}>{ranking.fpoName}</Text>
              <Text style={styles.modalSub}>
                {requirement.rawMaterial} · {requirement.requiredQuantity} {requirement.unit} · ≤{' '}
                {formatINR(requirement.maxPricePerUnit)}/{requirement.unit}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Burgundy.cream} />
            </Pressable>
          </View>

          {errorText ? (
            <View style={styles.errBox}>
              <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
              <Text style={styles.errText}>{errorText}</Text>
            </View>
          ) : null}

          <View style={styles.formField}>
            <Text style={styles.fieldLabel}>{t('manufacturer.createBatch.packagingTypeLabel')}</Text>
            <TextInput value={packaging} onChangeText={setPackaging} style={styles.input} />
          </View>

          <View style={styles.formField}>
            <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.notesField')}</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              multiline
              style={[styles.input, { height: 84, textAlignVertical: 'top', paddingTop: 10 }]}
            />
          </View>

          <Button
            title={submitting ? t('actions.loading') : t('manufacturer.procurement.fpoModals.sendQuoteBtn')}
            loading={submitting}
            disabled={submitting}
            fullWidth
            onPress={() => onSubmit({ packaging, note })}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ============================================================================
 * 5. Split Procurement Across Multiple FPOs Modal
 * ============================================================================ */
interface SplitProcurementModalProps {
  visible: boolean;
  requirement: ProcurementRequirement | null;
  rankings: FpoRankingResult[];
  submitting: boolean;
  errorText: string | null;
  onClose: () => void;
  onConfirmSplit: (plan: SplitAllocationPlan, paymentTerms: string) => void;
}

export function SplitProcurementModal({
  visible,
  requirement,
  rankings,
  submitting,
  errorText,
  onClose,
  onConfirmSplit,
}: SplitProcurementModalProps) {
  const { t } = useTranslation();
  const [allocMap, setAllocMap] = useState<Record<string, string>>({});
  const [terms, setTerms] = useState('50% advance · Balance within 15 days');

  const candidateRankings = useMemo(
    () => rankings.filter((r) => r.matchedIngredientId && r.availableQuantity > 0),
    [rankings]
  );

  useEffect(() => {
    if (visible && requirement) {
      const autoPlan = buildSplitAllocationPlan(requirement, candidateRankings);
      const next: Record<string, string> = {};
      for (const item of autoPlan.allocations) {
        next[item.fpoId] = String(item.allocatedQuantity);
      }
      setAllocMap(next);
    }
  }, [visible, requirement, candidateRankings]);

  if (!requirement) return null;

  const allocations: SplitAllocationItem[] = candidateRankings
    .map((r) => {
      const qty = Math.max(0, Math.round(Number(allocMap[r.fpoId]) || 0));
      return {
        fpoId: r.fpoId,
        fpoName: r.fpoName,
        fpoLocation: r.fpoLocation,
        ingredientId: r.matchedIngredientId!,
        lotId: r.matchedLotId ?? 'LOT',
        grade: r.matchedGrade ?? requirement.qualityGrade,
        unit: requirement.unit,
        allocatedQuantity: qty,
        availableQuantity: r.availableQuantity,
        pricePerUnit: r.pricePerUnit,
        lineTotal: qty * r.pricePerUnit,
        estimatedDeliveryLabel: r.estimatedDeliveryLabel,
        score: r.breakdown.totalScore,
        eligibilityStatus: r.eligibilityStatus,
      };
    })
    .filter((a) => a.allocatedQuantity > 0);

  const totalAllocated = allocations.reduce((s, a) => s + a.allocatedQuantity, 0);
  const totalCost = allocations.reduce((s, a) => s + a.lineTotal, 0);
  const hasStockViolation = allocations.some((a) => a.allocatedQuantity > a.availableQuantity);
  const shortfall = Math.max(0, requirement.requiredQuantity - totalAllocated);

  const currentPlan: SplitAllocationPlan = {
    requestId: requirement.id,
    rawMaterial: requirement.rawMaterial,
    unit: requirement.unit,
    targetQuantity: requirement.requiredQuantity,
    allocatedQuantity: totalAllocated,
    shortfallQuantity: shortfall,
    isFullyCovered: totalAllocated >= requirement.requiredQuantity,
    weightedAvgPrice: totalAllocated > 0 ? Math.round(totalCost / totalAllocated) : 0,
    totalEstimatedCost: totalCost,
    allocations,
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheetLarge} onPress={(e) => e.stopPropagation()}>
          <FrostedBackdrop variant="elevated" intensity={38} />
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalKicker}>{t('manufacturer.procurement.fpoModals.splitOrderTitle')}</Text>
              <Text style={styles.modalTitle}>
                {requirement.requiredQuantity} {requirement.unit} · {requirement.rawMaterial}
              </Text>
              <Text style={styles.modalSub}>
                {t('manufacturer.procurement.rankingHeroTitle')}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={Burgundy.cream} />
            </Pressable>
          </View>

          {errorText ? (
            <View style={styles.errBox}>
              <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
              <Text style={styles.errText}>{errorText}</Text>
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>
            {candidateRankings.map((r) => {
              const qtyVal = Math.max(0, Math.round(Number(allocMap[r.fpoId]) || 0));
              const overStock = qtyVal > r.availableQuantity;
              return (
                <View key={r.fpoId} style={styles.splitCard}>
                  <FrostedBackdrop />
                  <View style={styles.splitTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.miniTitle}>
                        #{r.rankPosition} {r.fpoName}
                      </Text>
                      <Text style={styles.miniSub}>
                        Score {r.breakdown.totalScore}/100 · {formatINR(r.pricePerUnit)}/{requirement.unit} · Max {r.availableQuantity} {requirement.unit}
                      </Text>
                    </View>
                    <StatusBadge
                      label={r.eligibilityStatus.replace('_', ' ')}
                      tone={
                        r.eligibilityStatus === 'eligible'
                          ? 'green'
                          : r.eligibilityStatus === 'partially_eligible'
                          ? 'amber'
                          : 'red'
                      }
                    />
                  </View>

                  <View style={styles.splitInputRow}>
                    <Text style={styles.fieldLabel}>Allocate ({requirement.unit}):</Text>
                    <TextInput
                      value={allocMap[r.fpoId] ?? '0'}
                      onChangeText={(txt) =>
                        setAllocMap((prev) => ({ ...prev, [r.fpoId]: txt.replace(/[^0-9]/g, '') }))
                      }
                      keyboardType="numeric"
                      style={[styles.splitQtyInput, overStock && styles.inputError]}
                    />
                    <Text style={styles.splitSubtotal}>
                      {formatINR(qtyVal * r.pricePerUnit)}
                    </Text>
                  </View>
                  {overStock && (
                    <Text style={styles.warnInline}>
                      Exceeds available stock ({r.availableQuantity} {requirement.unit})
                    </Text>
                  )}
                </View>
              );
            })}

            <View style={styles.formField}>
              <Text style={styles.fieldLabel}>{t('manufacturer.procurement.fpoModals.paymentTermsField')}</Text>
              <TextInput value={terms} onChangeText={setTerms} style={styles.input} />
            </View>
          </ScrollView>

          <View style={styles.summaryStrip}>
            <FrostedBackdrop variant="elevated" intensity={24} />
            <View>
              <Text style={styles.summaryLabel}>
                {totalAllocated} / {requirement.requiredQuantity} {requirement.unit}
              </Text>
              <Text style={styles.summaryNote}>
                {shortfall > 0
                  ? `${shortfall} ${requirement.unit}`
                  : `${allocations.length} FPOs · ${formatINR(currentPlan.weightedAvgPrice)}/${requirement.unit}`}
              </Text>
            </View>
            <Text style={styles.summaryVal}>{formatINR(totalCost)}</Text>
          </View>

          <Button
            title={
              submitting
                ? t('actions.loading')
                : `${t('manufacturer.procurement.fpoModals.confirmSplitBtn')} (${allocations.length})`
            }
            loading={submitting}
            disabled={submitting || allocations.length === 0 || hasStockViolation}
            fullWidth
            onPress={() => onConfirmSplit(currentPlan, terms)}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 3, 3, 0.72)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    padding: 20,
    gap: 12,
    maxHeight: '88%',
    ...WebGlassStyle.elevated(28),
  },
  sheetLarge: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: 'rgba(66, 14, 13, 0.78)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    padding: 20,
    gap: 12,
    maxHeight: '90%',
    ...WebGlassStyle.elevated(28),
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  modalKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: Burgundy.goldLight,
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream, marginTop: 2 },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, marginTop: 2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: { gap: 12, paddingBottom: 8 },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
  },
  metaCell: { width: '47%', gap: 3 },
  metaLabel: { fontFamily: Fonts.sansBold, fontSize: 9, color: Burgundy.creamMuted, letterSpacing: 0.6 },
  metaVal: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  sectionBlock: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
    ...WebGlassStyle.card(18),
  },
  blockTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  blockBody: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  emptySmall: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  miniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Burgundy.glassBorder,
  },
  miniTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  miniSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 1 },
  miniPrice: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  modalActions: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  compareRow: { flexDirection: 'row', gap: 12, paddingBottom: 10 },
  compareCol: {
    width: 210,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 6,
    ...WebGlassStyle.card(18),
  },
  compareHead: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 10,
    gap: 3,
    marginBottom: 4,
  },
  compareRank: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight },
  compareName: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  compareLoc: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.mintText },
  compareScoreBox: {
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: Burgundy.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.sm,
  },
  compareScore: { fontFamily: Fonts.serif, fontSize: 15, color: Burgundy.goldLight },
  compareCell: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
    gap: 6,
  },
  compareLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  compareVal: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream, textAlign: 'right', flexShrink: 1 },
  formField: { gap: 5 },
  fieldLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamSoft },
  input: {
    height: 44,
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
  inputError: { borderColor: Burgundy.redText },
  readonlyField: {
    height: 44,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: Burgundy.glassDark,
  },
  readonlyVal: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  row2: { flexDirection: 'row', gap: 10 },
  summaryStrip: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.md,
    padding: 12,
    gap: 10,
    ...WebGlassStyle.elevated(22),
  },
  summaryLabel: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.5 },
  summaryNote: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, marginTop: 2, maxWidth: 220 },
  summaryVal: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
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
  warnInline: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.redText },
  splitCard: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
    ...WebGlassStyle.card(18),
  },
  splitTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  splitInputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  splitQtyInput: {
    width: 90,
    height: 38,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 10,
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: Burgundy.cream,
    textAlign: 'right',
  },
  splitSubtotal: {
    flex: 1,
    textAlign: 'right',
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: Burgundy.goldLight,
  },
});
