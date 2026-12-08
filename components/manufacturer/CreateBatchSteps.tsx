import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FilterChips } from '@/components/common/FilterChips';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import {
  CURING_VESSEL_OPTIONS,
  JAR_MATERIAL_OPTIONS,
  JAR_SIZE_OPTIONS,
  MIXING_VESSEL_OPTIONS,
  PACKAGING_TYPES,
  PLANT_PRODUCTION_LOCATIONS,
  PRODUCTION_SHIFTS,
} from '@/data/mock/productionSeed';
import {
  buildPlannedCuringInspections,
  buildQualityChecklistFromRecipe,
  buildScaledAllocations,
  buildStagesFromRecipe,
  calculateExpectedCuringCompletion,
  computeCuringMetrics,
  convertWithinUnitFamily,
  estimatePlannedJars,
  evaluateLotEligibility,
  formatDisplayDate,
  formatQtyWithUnit,
  generateBatchId,
  roundQty,
} from '@/services/productionBatchEngine';
import {
  BatchCreationDraft,
  BatchType,
  ManufacturerInventoryLot,
  PickleRecipe,
  PlantEmployee,
  SelectedLotAllocation,
} from '@/types';
import { translateStatus, useTranslation } from '@/lib/i18n';

interface StepCommonProps {
  draft: BatchCreationDraft;
  updateDraft: (patch: Partial<BatchCreationDraft>) => void;
  recipes: PickleRecipe[];
  lots: ManufacturerInventoryLot[];
  employees: PlantEmployee[];
  existingBatchIds: string[];
}

export function Step1ProductRecipe({
  draft,
  updateDraft,
  recipes,
  lots,
  existingBatchIds,
}: StepCommonProps) {
  const { t } = useTranslation();
  const uniqueProducts = Array.from(new Set(recipes.map((r) => r.productName)));
  const productRecipes = recipes.filter((r) => r.productName === draft.productName);
  const selectedRecipe = recipes.find((r) => r.id === draft.recipeId) ?? productRecipes[0] ?? recipes[0];

  const applyRecipeChange = (recipe: PickleRecipe, nextTargetKg: number, nextStartDate = draft.plannedStartDate) => {
    const newBatchId =
      recipe.productName !== draft.productName
        ? generateBatchId(recipe.productName, existingBatchIds)
        : draft.batchId;
    const curingStart = `${nextStartDate}T14:00:00`;
    const curingEnd = recipe.curingRequired
      ? calculateExpectedCuringCompletion(curingStart, recipe.defaultCuringDays)
      : nextStartDate;
    const nextAllocations = buildScaledAllocations(recipe, nextTargetKg, {}, [], lots);

    updateDraft({
      batchId: newBatchId,
      productId: recipe.productId,
      productName: recipe.productName,
      recipeId: recipe.id,
      recipeVersion: recipe.version,
      targetKg: nextTargetKg,
      lotPicksByIngredient: {},
      allocations: nextAllocations,
      stages: buildStagesFromRecipe(
        recipe,
        nextStartDate,
        draft.team.leadOperator,
        draft.team.supportingOperators
      ),
      qualityChecks: buildQualityChecklistFromRecipe(recipe),
      curing: {
        curingRequired: recipe.curingRequired,
        method: recipe.curingMethod,
        vesselId: recipe.curingRequired ? CURING_VESSEL_OPTIONS[0] : 'Not Applicable',
        startDateTime: curingStart,
        expectedDurationDays: recipe.defaultCuringDays,
        expectedCompletionDate: curingEnd,
        plannedInspectionDates: recipe.curingRequired
          ? buildPlannedCuringInspections(curingStart, recipe.defaultCuringDays)
          : [],
        actualInspectionDates: [],
        status: recipe.curingRequired ? 'Not Started' : 'Not Applicable',
      },
      packaging: {
        ...draft.packaging,
        packagingType: recipe.defaultPackaging.packagingType,
        jarMaterial: recipe.defaultPackaging.jarMaterial,
        jarSize: recipe.defaultPackaging.jarSize,
        plannedJars: estimatePlannedJars(nextTargetKg, recipe.defaultPackaging.jarSize),
        labelVersion: recipe.defaultPackaging.labelVersion,
        batchCode: newBatchId,
        storageInstructions: recipe.defaultPackaging.storageInstructions,
      },
    });
  };

  const handleProductSelect = (prodName: string) => {
    const matching = recipes.filter((r) => r.productName === prodName);
    const chosen =
      (draft.batchType === 'Regular'
        ? matching.find((r) => r.approvalStatus === 'Approved')
        : matching[0]) ?? matching[0];
    if (chosen) {
      applyRecipeChange(chosen, chosen.baseYieldKg);
    }
  };

  const handleTargetKgChange = (raw: string) => {
    const num = Math.max(0, Number(raw) || 0);
    if (!selectedRecipe) {
      updateDraft({ targetKg: num });
      return;
    }
    const nextAllocations = buildScaledAllocations(
      selectedRecipe,
      num,
      draft.lotPicksByIngredient,
      draft.allocations,
      lots
    );
    updateDraft({
      targetKg: num,
      allocations: nextAllocations,
      packaging: {
        ...draft.packaging,
        plannedJars: estimatePlannedJars(num, draft.packaging.jarSize),
      },
    });
  };

  const regularBlockedByDraftRecipe =
    draft.batchType === 'Regular' && selectedRecipe?.approvalStatus !== 'Approved';

  return (
    <View style={styles.sectionGap}>
      <View style={styles.metaBanner}>
        <FrostedBackdrop variant="elevated" intensity={28} />
        <View style={{ flex: 1 }}>
          <Text style={styles.metaBannerLabel}>{t('manufacturer.createBatch.batchIdLabel')}</Text>
          <Text style={styles.metaBannerValue}>{draft.batchId}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.metaBannerLabel}>{draft.timezone}</Text>
          <Text style={styles.metaBannerSub}>{formatDisplayDate(draft.createdAt, draft.timezone)}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <FrostedBackdrop />
        <Text style={styles.cardHeading}>{t('manufacturer.createBatch.step1Title')}</Text>

        <Text style={styles.label}>{t('manufacturer.createBatch.selectPickleProduct')}</Text>
        <FilterChips
          options={uniqueProducts}
          selected={draft.productName}
          onSelect={handleProductSelect}
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.batchType')}</Text>
        <FilterChips
          options={['Regular', 'Trial', 'Rework']}
          selected={draft.batchType}
          onSelect={(val) => updateDraft({ batchType: val as BatchType })}
          getLabel={(val) =>
            val === 'Regular'
              ? t('manufacturer.createBatch.batchTypeRegular')
              : val === 'Trial'
              ? t('manufacturer.createBatch.batchTypeTrial')
              : t('manufacturer.createBatch.batchTypeRework')
          }
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.step2Title')}</Text>
        <View style={{ gap: 8 }}>
          {productRecipes.map((rec) => {
            const selected = rec.id === draft.recipeId;
            const isApproved = rec.approvalStatus === 'Approved';
            return (
              <Pressable
                key={rec.id}
                onPress={() => applyRecipeChange(rec, draft.targetKg || rec.baseYieldKg)}
                style={[styles.selectRow, selected && styles.selectRowActive]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectTitle}>
                    {rec.recipeName} · {rec.version}
                  </Text>
                  <Text style={styles.selectSub}>
                    {rec.baseYieldKg} {t('units.kg')} · {rec.ingredients.length}
                  </Text>
                </View>
                <StatusBadge
                  label={translateStatus(rec.approvalStatus)}
                  tone={isApproved ? 'green' : 'amber'}
                />
              </Pressable>
            );
          })}
        </View>

        {regularBlockedByDraftRecipe && (
          <View style={styles.warnBox}>
            <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
            <Text style={styles.warnText}>
              {t('manufacturer.createBatch.selectApprovedRecipeWarn')}
            </Text>
          </View>
        )}

        <Text style={styles.label}>{t('manufacturer.createBatch.step2Title')}</Text>
        <TextInput
          value={draft.recipeVersion}
          onChangeText={(v) => updateDraft({ recipeVersion: v })}
          style={styles.input}
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.targetYieldKg')}</Text>
        <TextInput
          value={draft.targetKg ? String(draft.targetKg) : ''}
          onChangeText={handleTargetKgChange}
          keyboardType="numeric"
          placeholder="e.g. 80"
          style={styles.input}
        />

        <Text style={styles.label}>{t('manufacturer.profile.facilityAddress')}</Text>
        <FilterChips
          options={[...PLANT_PRODUCTION_LOCATIONS]}
          selected={draft.productionLocation}
          onSelect={(loc) =>
            updateDraft({
              productionLocation: loc,
              team: { ...draft.team, productionUnit: loc },
            })
          }
        />

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('manufacturer.createBatch.plannedStartLabel')}</Text>
            <TextInput
              value={draft.plannedStartDate}
              onChangeText={(d) => {
                updateDraft({ plannedStartDate: d });
              }}
              placeholder="2026-12-10"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('manufacturer.createBatch.plannedCompletionLabel')}</Text>
            <TextInput
              value={draft.expectedCompletionDate}
              onChangeText={(d) => updateDraft({ expectedCompletionDate: d })}
              placeholder="2026-12-26"
              style={styles.input}
            />
          </View>
        </View>

        <Text style={styles.label}>{t('manufacturer.createBatch.notesLabel')}</Text>
        <TextInput
          value={draft.productionNotes}
          onChangeText={(v) => updateDraft({ productionNotes: v })}
          placeholder={t('manufacturer.createBatch.notesLabel')}
          multiline
          style={[styles.input, styles.textArea]}
        />
      </View>
    </View>
  );
}

export function Step2LotSelection({
  draft,
  updateDraft,
  recipes,
  lots,
}: StepCommonProps) {
  const { t } = useTranslation();
  const recipe = recipes.find((r) => r.id === draft.recipeId) ?? recipes[0];

  const handleToggleLot = (ingredientName: string, lot: ManufacturerInventoryLot, requiredQty: number, reqUnit: 'kg' | 'g' | 'L' | 'ml') => {
    const check = evaluateLotEligibility(lot);
    if (!check.eligible) return;

    const currentPicks = draft.lotPicksByIngredient[ingredientName] ?? [];
    const exists = currentPicks.some((p) => p.lotRecordId === lot.id);

    let nextPicks: SelectedLotAllocation[];
    if (exists) {
      nextPicks = currentPicks.filter((p) => p.lotRecordId !== lot.id);
    } else {
      const alreadyAllocatedInReqUnit = currentPicks.reduce((sum, p) => {
        const conv = convertWithinUnitFamily(p.allocatedQty, p.unit, reqUnit);
        return sum + (conv ?? 0);
      }, 0);
      const remainingNeedInReqUnit = Math.max(0, roundQty(requiredQty - alreadyAllocatedInReqUnit));
      const needInLotUnit = convertWithinUnitFamily(remainingNeedInReqUnit, reqUnit, lot.unit) ?? remainingNeedInReqUnit;
      const defaultAlloc = roundQty(Math.min(check.effectiveAvailable, Math.max(0, needInLotUnit || check.effectiveAvailable)));

      nextPicks = [
        ...currentPicks,
        {
          lotRecordId: lot.id,
          lotId: lot.lotId,
          supplierName: lot.supplierName,
          allocatedQty: defaultAlloc,
          unit: lot.unit,
          availableSnapshot: check.effectiveAvailable,
          purchaseDate: lot.purchaseDate,
          dispatchDate: lot.dispatchDate,
          receivedDate: lot.receivedDate,
          inspectionDate: lot.inspectionDate,
          acceptanceDate: lot.acceptanceDate,
          expiryDate: lot.expiryDate,
          qualityStatus: lot.qualityStatus,
        },
      ];
    }

    const nextMap = { ...draft.lotPicksByIngredient, [ingredientName]: nextPicks };
    const nextAllocations = buildScaledAllocations(recipe, draft.targetKg, nextMap, draft.allocations, lots);
    updateDraft({ lotPicksByIngredient: nextMap, allocations: nextAllocations });
  };

  const handleLotQtyChange = (ingredientName: string, lot: ManufacturerInventoryLot, rawQty: string) => {
    const check = evaluateLotEligibility(lot);
    const parsed = Math.max(0, Number(rawQty) || 0);
    const clamped = Math.min(parsed, check.effectiveAvailable);
    const currentPicks = draft.lotPicksByIngredient[ingredientName] ?? [];
    const nextPicks = currentPicks.map((p) =>
      p.lotRecordId === lot.id ? { ...p, allocatedQty: roundQty(clamped) } : p
    );
    const nextMap = { ...draft.lotPicksByIngredient, [ingredientName]: nextPicks };
    const nextAllocations = buildScaledAllocations(recipe, draft.targetKg, nextMap, draft.allocations, lots);
    updateDraft({ lotPicksByIngredient: nextMap, allocations: nextAllocations });
  };

  const handleAutoSelectAllLots = () => {
    const nextMap: Record<string, SelectedLotAllocation[]> = {};
    for (const alloc of draft.allocations) {
      const eligibleLots = lots
        .filter(
          (l) =>
            l.materialName.toLowerCase() === alloc.ingredientName.toLowerCase() &&
            evaluateLotEligibility(l).eligible
        )
        .sort((a, b) => (a.expiryDate ?? '9999-12-31').localeCompare(b.expiryDate ?? '9999-12-31'));

      let remainingInReqUnit = alloc.requiredQty;
      const picks: SelectedLotAllocation[] = [];
      for (const lot of eligibleLots) {
        if (remainingInReqUnit <= 0.001) break;
        const check = evaluateLotEligibility(lot);
        const convAvail = convertWithinUnitFamily(check.effectiveAvailable, lot.unit, alloc.unit);
        if (convAvail === null || convAvail <= 0) continue;
        const takeInReqUnit = Math.min(remainingInReqUnit, convAvail);
        const takeInLotUnit = convertWithinUnitFamily(takeInReqUnit, alloc.unit, lot.unit) ?? takeInReqUnit;
        picks.push({
          lotRecordId: lot.id,
          lotId: lot.lotId,
          supplierName: lot.supplierName,
          allocatedQty: roundQty(takeInLotUnit),
          unit: lot.unit,
          availableSnapshot: check.effectiveAvailable,
          purchaseDate: lot.purchaseDate,
          dispatchDate: lot.dispatchDate,
          receivedDate: lot.receivedDate,
          inspectionDate: lot.inspectionDate,
          acceptanceDate: lot.acceptanceDate,
          expiryDate: lot.expiryDate,
          qualityStatus: lot.qualityStatus,
        });
        remainingInReqUnit = roundQty(remainingInReqUnit - takeInReqUnit);
      }
      nextMap[alloc.ingredientName] = picks;
    }
    const nextAllocations = buildScaledAllocations(recipe, draft.targetKg, nextMap, draft.allocations, lots);
    updateDraft({ lotPicksByIngredient: nextMap, allocations: nextAllocations });
  };

  return (
    <View style={styles.sectionGap}>
      <View style={styles.infoBanner}>
        <FrostedBackdrop variant="elevated" intensity={24} />
        <Ionicons name="shield-checkmark-outline" size={18} color={Burgundy.goldLight} />
        <Text style={styles.infoBannerText}>
          {t('manufacturer.createBatch.draftSavedBanner')}
        </Text>
      </View>

      <Pressable onPress={handleAutoSelectAllLots} style={styles.autoBtn}>
        <FrostedBackdrop variant="pill" intensity={22} />
        <Ionicons name="flash-outline" size={15} color={Burgundy.goldLight} />
        <Text style={styles.autoBtnText}>{t('manufacturer.createBatch.autoAllocateFefo')}</Text>
      </Pressable>

      {draft.allocations.map((alloc) => {
        const matchingLots = lots.filter(
          (l) => l.materialName.toLowerCase() === alloc.ingredientName.toLowerCase()
        );
        const selectedPicks = draft.lotPicksByIngredient[alloc.ingredientName] ?? [];
        const totalEligible = matchingLots.reduce((sum, l) => {
          const check = evaluateLotEligibility(l);
          if (!check.eligible) return sum;
          const conv = convertWithinUnitFamily(check.effectiveAvailable, l.unit, alloc.unit);
          return sum + (conv ?? 0);
        }, 0);

        return (
          <View key={alloc.id} style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardHeading}>{alloc.ingredientName}</Text>
                <Text style={styles.selectSub}>
                  {t('manufacturer.createBatch.allocatedVsRequired', {
                    allocated: formatQtyWithUnit(alloc.allocatedQty, alloc.unit),
                    required: formatQtyWithUnit(alloc.requiredQty, alloc.unit),
                    unit: '',
                  })}
                </Text>
              </View>
              <StatusBadge
                label={translateStatus(alloc.allocationStatus)}
                tone={
                  alloc.allocationStatus === 'Exact'
                    ? 'green'
                    : alloc.allocationStatus === 'Insufficient'
                    ? 'red'
                    : 'amber'
                }
              />
            </View>

            {totalEligible < alloc.requiredQty && (
              <View style={styles.warnBox}>
                <Ionicons name="warning-outline" size={15} color={Burgundy.redText} />
                <Text style={styles.warnText}>
                  Insufficient eligible inventory ({formatQtyWithUnit(totalEligible, alloc.unit)} available vs{' '}
                  {formatQtyWithUnit(alloc.requiredQty, alloc.unit)} required). Raise an FPO procurement request or document deviation.
                </Text>
              </View>
            )}

            {matchingLots.length === 0 ? (
              <Text style={styles.selectSub}>No inventory lots found for {alloc.ingredientName}.</Text>
            ) : (
              matchingLots.map((lot) => {
                const check = evaluateLotEligibility(lot);
                const pick = selectedPicks.find((p) => p.lotRecordId === lot.id);
                const isPicked = Boolean(pick);
                return (
                  <View
                    key={lot.id}
                    style={[
                      styles.lotBox,
                      isPicked && styles.lotBoxSelected,
                      !check.eligible && styles.lotBoxBlocked,
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lotTitle}>
                          {lot.lotId} · {lot.supplierName}
                        </Text>
                        <Text style={styles.lotMeta}>
                          Available: {formatQtyWithUnit(check.effectiveAvailable, lot.unit)} ({lot.storageLocation})
                        </Text>
                      </View>
                      <StatusBadge
                        label={translateStatus(check.isExpired ? 'Expired' : lot.qualityStatus)}
                        tone={check.eligible ? 'green' : 'red'}
                      />
                    </View>

                    <Text style={styles.lotDates}>
                      {lot.purchaseDate} · {lot.receivedDate} · {lot.inspectionDate}
                      {lot.expiryDate ? ` · ${lot.expiryDate}` : ''}
                    </Text>

                    {!check.eligible ? (
                      <Text style={styles.blockedReason}>{check.reason}</Text>
                    ) : (
                      <View style={styles.lotActionRow}>
                        <Pressable
                          onPress={() =>
                            handleToggleLot(alloc.ingredientName, lot, alloc.requiredQty, alloc.unit)
                          }
                          style={[styles.pickBtn, isPicked && styles.pickBtnActive]}
                        >
                          <Text style={[styles.pickBtnText, isPicked && styles.pickBtnTextActive]}>
                            {isPicked ? `${t('manufacturer.createBatch.pickedLot')} ✓` : t('manufacturer.createBatch.pickLot')}
                          </Text>
                        </Pressable>

                        {isPicked && pick && (
                          <View style={styles.qtyInline}>
                            <Text style={styles.qtyInlineLabel}>{t('manufacturer.createBatch.qtyToIssue')} ({lot.unit}):</Text>
                            <TextInput
                              value={String(pick.allocatedQty)}
                              onChangeText={(txt) => handleLotQtyChange(alloc.ingredientName, lot, txt)}
                              keyboardType="numeric"
                              style={styles.qtyInlineInput}
                            />
                          </View>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        );
      })}
    </View>
  );
}

export function Step3IngredientAllocation({
  draft,
  updateDraft,
  recipes,
  lots,
}: StepCommonProps) {
  const { t } = useTranslation();
  const recipe = recipes.find((r) => r.id === draft.recipeId) ?? recipes[0];
  const scaleFactor = roundQty(draft.targetKg / Math.max(recipe?.baseYieldKg || 1, 1));

  const updateAllocationField = (
    allocId: string,
    patch: Partial<(typeof draft.allocations)[number]>
  ) => {
    const next = draft.allocations.map((a) => (a.id === allocId ? { ...a, ...patch } : a));
    updateDraft({ allocations: next });
  };

  return (
    <View style={styles.sectionGap}>
      <View style={styles.metaBanner}>
        <FrostedBackdrop variant="elevated" intensity={28} />
        <View style={{ flex: 1 }}>
          <Text style={styles.metaBannerLabel}>{t('manufacturer.createBatch.step2Title')}</Text>
          <Text style={styles.metaBannerValue}>
            ({recipe?.baseYieldKg ?? draft.targetKg} {t('units.kg')}) × {scaleFactor}x = {draft.targetKg} {t('units.kg')}
          </Text>
        </View>
        <Text style={styles.metaBannerSub}>{t('manufacturer.createBatch.scaleRatio', { ratio: scaleFactor })}</Text>
      </View>

      {draft.allocations.map((alloc) => {
        const availableSum = alloc.selectedLots.reduce((s, l) => {
          const conv = convertWithinUnitFamily(l.availableSnapshot, l.unit, alloc.unit);
          return s + (conv ?? 0);
        }, 0);
        const needsDeviationApproval =
          Math.abs(alloc.varianceQty) > 0.001 ||
          Math.abs(alloc.plannedQty - alloc.requiredQty) > 0.001;

        return (
          <View key={alloc.id} style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.rowBetween}>
              <Text style={styles.cardHeading}>{alloc.ingredientName}</Text>
              <StatusBadge
                label={translateStatus(alloc.allocationStatus)}
                tone={
                  alloc.allocationStatus === 'Exact'
                    ? 'green'
                    : alloc.allocationStatus === 'Insufficient'
                    ? 'red'
                    : 'amber'
                }
              />
            </View>

            <View style={styles.gridStats}>
              <View style={styles.statBox}>
                <Text style={styles.statLbl}>Required</Text>
                <Text style={styles.statVal}>{formatQtyWithUnit(alloc.requiredQty, alloc.unit)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLbl}>Allocated</Text>
                <Text style={styles.statVal}>{formatQtyWithUnit(alloc.allocatedQty, alloc.unit)}</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLbl}>Variance</Text>
                <Text
                  style={[
                    styles.statVal,
                    Math.abs(alloc.varianceQty) > 0.001 && { color: Burgundy.redText },
                  ]}
                >
                  {alloc.varianceQty > 0 ? '+' : ''}
                  {formatQtyWithUnit(alloc.varianceQty, alloc.unit)}
                </Text>
              </View>
            </View>

            <Text style={styles.selectSub}>
              Selected lot(s):{' '}
              {alloc.selectedLots.length > 0
                ? alloc.selectedLots.map((l) => `${l.lotId} (${formatQtyWithUnit(l.allocatedQty, l.unit)})`).join(', ')
                : 'None selected'}{' '}
              · Available in lots: {formatQtyWithUnit(availableSum, alloc.unit)}
            </Text>

            <Text style={styles.label}>Planned quantity ({alloc.unit})</Text>
            <TextInput
              value={String(alloc.plannedQty)}
              onChangeText={(txt) => {
                const planned = Math.max(0, Number(txt) || 0);
                updateAllocationField(alloc.id, { plannedQty: roundQty(planned) });
              }}
              keyboardType="numeric"
              style={styles.input}
            />

            {needsDeviationApproval && (
              <View style={styles.deviationBox}>
                <Text style={styles.deviationTitle}>{t('manufacturer.createBatch.deviationReasonLabel')}</Text>
                <TextInput
                  value={alloc.deviationReason}
                  onChangeText={(v) => updateAllocationField(alloc.id, { deviationReason: v })}
                  placeholder={t('manufacturer.createBatch.deviationReasonLabel')}
                  style={styles.input}
                />
                <Pressable
                  onPress={() =>
                    updateAllocationField(alloc.id, {
                      deviationApproved: !alloc.deviationApproved,
                      deviationApprovedBy: !alloc.deviationApproved
                        ? draft.team.supervisor
                        : '',
                    })
                  }
                  style={styles.checkRow}
                >
                  <Ionicons
                    name={alloc.deviationApproved ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={Burgundy.goldLight}
                  />
                  <Text style={styles.checkLabel}>
                    {t('manufacturer.createBatch.deviationApprove')} ({draft.team.supervisor})
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

export function Step4TeamSchedule({
  draft,
  updateDraft,
  employees,
}: StepCommonProps) {
  const { t } = useTranslation();
  const supervisors = employees.filter((e) => e.role === 'Supervisor').map((e) => e.fullName);
  const leads = employees.filter((e) => e.role === 'Lead Operator' || e.role === 'Supervisor').map((e) => e.fullName);
  const operators = employees.filter((e) => e.role === 'Operator' || e.role === 'Lead Operator').map((e) => e.fullName);
  const qaInspectors = employees.filter((e) => e.role === 'QA Inspector').map((e) => e.fullName);

  const toggleSupporting = (name: string) => {
    const exists = draft.team.supportingOperators.includes(name);
    const next = exists
      ? draft.team.supportingOperators.filter((n) => n !== name)
      : [...draft.team.supportingOperators, name];
    updateDraft({ team: { ...draft.team, supportingOperators: next } });
  };

  const updateStage = (stageId: string, patch: Partial<(typeof draft.stages)[number]>) => {
    updateDraft({
      stages: draft.stages.map((s) => (s.id === stageId ? { ...s, ...patch } : s)),
    });
  };

  return (
    <View style={styles.sectionGap}>
      <View style={styles.card}>
        <FrostedBackdrop />
        <Text style={styles.cardHeading}>{t('manufacturer.createBatch.step4Title')}</Text>

        <Text style={styles.label}>{t('manufacturer.createBatch.supervisorLabel')}</Text>
        <FilterChips
          options={supervisors.length ? supervisors : ['K. Narayana']}
          selected={draft.team.supervisor}
          onSelect={(supervisor) => updateDraft({ team: { ...draft.team, supervisor } })}
        />

        <Text style={styles.label}>{t('manufacturer.dashboard.leadPrefix')}</Text>
        <FilterChips
          options={leads.length ? leads : ['R. Prasad']}
          selected={draft.team.leadOperator}
          onSelect={(leadOperator) => updateDraft({ team: { ...draft.team, leadOperator } })}
        />

        <Text style={styles.label}>{t('manufacturer.settings.opsRole')}</Text>
        <View style={styles.multiChipWrap}>
          {operators.map((op) => {
            const active = draft.team.supportingOperators.includes(op);
            return (
              <Pressable
                key={op}
                onPress={() => toggleSupporting(op)}
                style={[styles.multiChip, active && styles.multiChipActive]}
              >
                <Text style={[styles.multiChipText, active && styles.multiChipTextActive]}>
                  {op}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>{t('manufacturer.settings.qaRole')}</Text>
        <FilterChips
          options={qaInspectors.length ? qaInspectors : ['Dr. R. Venkata Rao']}
          selected={draft.team.qualityInspector}
          onSelect={(qualityInspector) => updateDraft({ team: { ...draft.team, qualityInspector } })}
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.shiftLabel')}</Text>
        <FilterChips
          options={[...PRODUCTION_SHIFTS]}
          selected={draft.team.productionShift}
          onSelect={(productionShift) => updateDraft({ team: { ...draft.team, productionShift } })}
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.curingVessel')}</Text>
        <FilterChips
          options={[...MIXING_VESSEL_OPTIONS]}
          selected={draft.team.mixingVesselId}
          onSelect={(mixingVesselId) => updateDraft({ team: { ...draft.team, mixingVesselId } })}
        />
      </View>

      <View style={styles.card}>
        <FrostedBackdrop />
        <Text style={styles.cardHeading}>
          {t('manufacturer.createBatch.stagesChecklistHeading')} ({draft.stages.length})
        </Text>
        <Text style={styles.selectSub}>
          {draft.productName}
        </Text>

        <View style={{ gap: 10, marginTop: 6 }}>
          {draft.stages.map((st) => (
            <View key={st.id} style={styles.stageCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.stageTitle}>
                  {st.stageNumber}. {st.title}
                </Text>
                {st.requiresSupervisorVerification && (
                  <StatusBadge label={translateStatus('AWAITING APPROVAL')} tone="amber" />
                )}
              </View>
              <Text style={styles.lotDates}>
                {formatDisplayDate(st.plannedStartAt, draft.timezone)} →{' '}
                {formatDisplayDate(st.expectedCompletionAt, draft.timezone)}
              </Text>
              <Text style={styles.label}>{t('manufacturer.dashboard.leadPrefix')}</Text>
              <FilterChips
                options={[draft.team.leadOperator, ...draft.team.supportingOperators].filter(
                  (v, i, arr) => v && arr.indexOf(v) === i
                )}
                selected={st.assignedOperator}
                onSelect={(assignedOperator) => updateStage(st.id, { assignedOperator })}
              />
              <TextInput
                value={st.observations}
                onChangeText={(observations) => updateStage(st.id, { observations })}
                placeholder={t('manufacturer.createBatch.notesLabel')}
                style={styles.input}
              />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function Step5QualityPackagingCuring({
  draft,
  updateDraft,
}: StepCommonProps) {
  const { t } = useTranslation();
  const curingMetrics = computeCuringMetrics(draft.curing);

  const toggleCuringRequired = (required: boolean) => {
    if (!required) {
      updateDraft({
        curing: {
          ...draft.curing,
          curingRequired: false,
          method: 'Not Applicable',
          vesselId: 'Not Applicable',
          expectedDurationDays: 0,
          plannedInspectionDates: [],
          status: 'Not Applicable',
        },
      });
    } else {
      const days = Math.max(1, draft.curing.expectedDurationDays || 15);
      const startDt = draft.curing.startDateTime || `${draft.plannedStartDate}T14:00:00`;
      const expEnd = calculateExpectedCuringCompletion(startDt, days);
      updateDraft({
        curing: {
          ...draft.curing,
          curingRequired: true,
          method:
            draft.curing.method === 'Not Applicable'
              ? 'Ceramic Barni Sun-Curing & Oil Float'
              : draft.curing.method,
          vesselId:
            draft.curing.vesselId === 'Not Applicable'
              ? CURING_VESSEL_OPTIONS[0]
              : draft.curing.vesselId,
          startDateTime: startDt,
          expectedDurationDays: days,
          expectedCompletionDate: expEnd,
          plannedInspectionDates: buildPlannedCuringInspections(startDt, days),
          status: 'Not Started',
        },
      });
    }
  };

  const updateCuringDuration = (rawDays: string) => {
    const days = Math.max(0, Math.min(180, Number(rawDays) || 0));
    const expEnd = calculateExpectedCuringCompletion(draft.curing.startDateTime, days);
    updateDraft({
      curing: {
        ...draft.curing,
        expectedDurationDays: days,
        expectedCompletionDate: expEnd,
        plannedInspectionDates: buildPlannedCuringInspections(draft.curing.startDateTime, days),
      },
    });
  };

  const updateCuringStart = (rawStart: string) => {
    const expEnd = calculateExpectedCuringCompletion(rawStart, draft.curing.expectedDurationDays);
    updateDraft({
      curing: {
        ...draft.curing,
        startDateTime: rawStart,
        expectedCompletionDate: expEnd,
        plannedInspectionDates: buildPlannedCuringInspections(rawStart, draft.curing.expectedDurationDays),
      },
    });
  };

  return (
    <View style={styles.sectionGap}>
      {/* Fermentation / Curing Management */}
      <View style={styles.card}>
        <FrostedBackdrop />
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>{t('manufacturer.createBatch.step5Title')}</Text>
          <StatusBadge
            label={translateStatus(curingMetrics.derivedStatus)}
            tone={draft.curing.curingRequired ? 'amber' : 'grey'}
          />
        </View>

        <Text style={styles.label}>{t('manufacturer.createBatch.curingRequiredToggle')}</Text>
        <FilterChips
          options={['Yes', 'No']}
          selected={draft.curing.curingRequired ? 'Yes' : 'No'}
          onSelect={(val) => toggleCuringRequired(val === 'Yes')}
          getLabel={(val) => (val === 'Yes' ? t('actions.yes') : t('actions.no'))}
        />

        {!draft.curing.curingRequired ? (
          <View style={styles.infoBanner}>
            <FrostedBackdrop variant="elevated" intensity={24} />
            <Ionicons name="checkmark-circle-outline" size={17} color={Burgundy.goldLight} />
            <Text style={styles.infoBannerText}>
              {translateStatus('NOT APPLICABLE')}
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.label}>{t('manufacturer.batchDetails.tabCuring')}</Text>
            <TextInput
              value={draft.curing.method}
              onChangeText={(method) => updateDraft({ curing: { ...draft.curing, method } })}
              style={styles.input}
            />

            <Text style={styles.label}>{t('manufacturer.createBatch.curingVessel')}</Text>
            <FilterChips
              options={[...CURING_VESSEL_OPTIONS]}
              selected={draft.curing.vesselId}
              onSelect={(vesselId) => updateDraft({ curing: { ...draft.curing, vesselId } })}
            />

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('manufacturer.createBatch.curingStart')}</Text>
                <TextInput
                  value={draft.curing.startDateTime}
                  onChangeText={updateCuringStart}
                  placeholder="2026-12-10T14:00:00"
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>{t('manufacturer.createBatch.curingDurationDays')}</Text>
                <TextInput
                  value={String(draft.curing.expectedDurationDays)}
                  onChangeText={updateCuringDuration}
                  keyboardType="numeric"
                  style={styles.input}
                />
              </View>
            </View>

            <View style={styles.curingSummaryBox}>
              <FrostedBackdrop variant="elevated" intensity={26} />
              <View style={styles.gridStats}>
                <View style={styles.statBox}>
                  <Text style={styles.statLbl}>{t('manufacturer.batchDetails.tabCuring')}</Text>
                  <Text style={styles.statVal}>
                    {curingMetrics.currentDay} / {curingMetrics.totalDays}
                  </Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLbl}>{t('units.days')}</Text>
                  <Text style={styles.statVal}>{curingMetrics.daysRemaining} {t('units.days')}</Text>
                </View>
                <View style={styles.statBox}>
                  <Text style={styles.statLbl}>{t('manufacturer.createBatch.plannedCompletionLabel')}</Text>
                  <Text style={styles.statVal}>{draft.curing.expectedCompletionDate}</Text>
                </View>
              </View>
              <Text style={styles.selectSub}>
                {t('manufacturer.createBatch.curingExpectedEnd', { date: draft.curing.expectedCompletionDate })}
              </Text>
              <Text style={styles.curingGateNote}>
                {t('manufacturer.createBatch.curingPolicyNotice')}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* Quality Plan */}
      <View style={styles.card}>
        <FrostedBackdrop />
        <Text style={styles.cardHeading}>{t('manufacturer.createBatch.qcChecklistHeading')}</Text>
        <Text style={styles.selectSub}>
          {t('manufacturer.batchDetails.qcPlanTitle')}
        </Text>
        <View style={{ gap: 8, marginTop: 6 }}>
          {draft.qualityChecks.map((qc) => (
            <View key={qc.id} style={styles.qcItemRow}>
              <Pressable
                onPress={() =>
                  updateDraft({
                    qualityChecks: draft.qualityChecks.map((item) =>
                      item.id === qc.id ? { ...item, applicable: !item.applicable } : item
                    ),
                  })
                }
                style={styles.checkRow}
              >
                <Ionicons
                  name={qc.applicable ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={qc.applicable ? Burgundy.goldLight : Burgundy.creamMuted}
                />
                <Text style={styles.selectTitle}>{qc.name}</Text>
              </Pressable>
              {qc.applicable && (
                <TextInput
                  value={qc.acceptanceCriteria}
                  onChangeText={(acceptanceCriteria) =>
                    updateDraft({
                      qualityChecks: draft.qualityChecks.map((item) =>
                        item.id === qc.id ? { ...item, acceptanceCriteria } : item
                      ),
                    })
                  }
                  placeholder="Configured acceptance criteria..."
                  style={styles.input}
                />
              )}
            </View>
          ))}
        </View>
      </View>

      {/* Packaging Plan */}
      <View style={styles.card}>
        <FrostedBackdrop />
        <Text style={styles.cardHeading}>{t('manufacturer.createBatch.packagingSection')}</Text>

        <Text style={styles.label}>{t('manufacturer.createBatch.packagingTypeLabel')}</Text>
        <FilterChips
          options={[...PACKAGING_TYPES]}
          selected={draft.packaging.packagingType}
          onSelect={(packagingType) =>
            updateDraft({ packaging: { ...draft.packaging, packagingType } })
          }
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.packagingTypeLabel')}</Text>
        <FilterChips
          options={[...JAR_MATERIAL_OPTIONS]}
          selected={draft.packaging.jarMaterial}
          onSelect={(jarMaterial) =>
            updateDraft({ packaging: { ...draft.packaging, jarMaterial } })
          }
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.jarSizeLabel')}</Text>
        <FilterChips
          options={[...JAR_SIZE_OPTIONS]}
          selected={draft.packaging.jarSize}
          onSelect={(jarSize) =>
            updateDraft({
              packaging: {
                ...draft.packaging,
                jarSize,
                plannedJars: estimatePlannedJars(draft.targetKg, jarSize),
              },
            })
          }
        />

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('manufacturer.createBatch.plannedJarsLabel')}</Text>
            <TextInput
              value={String(draft.packaging.plannedJars)}
              onChangeText={(txt) =>
                updateDraft({
                  packaging: { ...draft.packaging, plannedJars: Math.max(0, Number(txt) || 0) },
                })
              }
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('manufacturer.batchDetails.fillingDateField')}</Text>
            <TextInput
              value={draft.packaging.plannedDate}
              onChangeText={(plannedDate) =>
                updateDraft({ packaging: { ...draft.packaging, plannedDate } })
              }
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('manufacturer.createBatch.materialLotLabel')}</Text>
            <TextInput
              value={draft.packaging.packagingMaterialLot}
              onChangeText={(packagingMaterialLot) =>
                updateDraft({ packaging: { ...draft.packaging, packagingMaterialLot } })
              }
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{t('manufacturer.batchDetails.labelVerField')}</Text>
            <TextInput
              value={draft.packaging.labelVersion}
              onChangeText={(labelVersion) =>
                updateDraft({ packaging: { ...draft.packaging, labelVersion } })
              }
              style={styles.input}
            />
          </View>
        </View>

        <Text style={styles.label}>{t('manufacturer.batchDetails.batchCodeField')}</Text>
        <TextInput
          value={draft.packaging.batchCode}
          onChangeText={(batchCode) =>
            updateDraft({ packaging: { ...draft.packaging, batchCode } })
          }
          style={styles.input}
        />

        <Text style={styles.label}>{t('manufacturer.createBatch.notesLabel')}</Text>
        <TextInput
          value={draft.packaging.storageInstructions}
          onChangeText={(storageInstructions) =>
            updateDraft({ packaging: { ...draft.packaging, storageInstructions } })
          }
          multiline
          style={[styles.input, styles.textArea]}
        />
      </View>
    </View>
  );
}

export function Step6ReviewSubmit({
  draft,
  onJumpToStep,
}: {
  draft: BatchCreationDraft;
  onJumpToStep: (step: number) => void;
}) {
  const { t } = useTranslation();
  const curingMetrics = computeCuringMetrics(draft.curing);
  const totalLotsLinked = draft.allocations.reduce((s, a) => s + a.selectedLots.length, 0);
  const applicableChecks = draft.qualityChecks.filter((q) => q.applicable).length;

  return (
    <View style={styles.sectionGap}>
      <View style={styles.card}>
        <FrostedBackdrop />
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>{t('manufacturer.createBatch.reviewSectionProduct')}</Text>
          <Pressable onPress={() => onJumpToStep(1)}>
            <Text style={styles.editLink}>{t('actions.edit')}</Text>
          </Pressable>
        </View>
        <Text style={styles.reviewLine}>
          {draft.batchId} · {draft.productName} ({draft.recipeVersion})
        </Text>
        <Text style={styles.selectSub}>
          {draft.batchType} · {draft.targetKg} {t('units.kg')} · {draft.productionLocation}
        </Text>
        <Text style={styles.selectSub}>
          {draft.plannedStartDate} → {draft.expectedCompletionDate}
        </Text>
      </View>

      <View style={styles.card}>
        <FrostedBackdrop />
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>{t('manufacturer.createBatch.reviewSectionLots', { count: totalLotsLinked })}</Text>
          <Pressable onPress={() => onJumpToStep(2)}>
            <Text style={styles.editLink}>{t('actions.edit')}</Text>
          </Pressable>
        </View>
        <Text style={styles.selectSub}>{t('manufacturer.production.rawLotsLinked', { count: totalLotsLinked })}</Text>
        <View style={{ gap: 6, marginTop: 6 }}>
          {draft.allocations.map((a) => (
            <View key={a.id} style={styles.reviewAllocRow}>
              <Text style={styles.reviewAllocName}>{a.ingredientName}</Text>
              <Text style={styles.reviewAllocQty}>
                {formatQtyWithUnit(a.allocatedQty, a.unit)} / {formatQtyWithUnit(a.requiredQty, a.unit)}
              </Text>
              <StatusBadge
                label={translateStatus(a.allocationStatus)}
                tone={a.allocationStatus === 'Exact' ? 'green' : 'amber'}
              />
            </View>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <FrostedBackdrop />
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>{t('manufacturer.createBatch.reviewSectionProcess', { count: draft.stages.length })}</Text>
          <Pressable onPress={() => onJumpToStep(4)}>
            <Text style={styles.editLink}>{t('actions.edit')}</Text>
          </Pressable>
        </View>
        <Text style={styles.reviewLine}>
          {draft.team.supervisor} · {draft.team.leadOperator} · {draft.team.qualityInspector}
        </Text>
        <Text style={styles.selectSub}>
          {draft.team.productionShift} · {draft.team.mixingVesselId}
        </Text>
      </View>

      <View style={styles.card}>
        <FrostedBackdrop />
        <View style={styles.rowBetween}>
          <Text style={styles.cardHeading}>{t('manufacturer.createBatch.reviewSectionCuringQc')}</Text>
          <Pressable onPress={() => onJumpToStep(5)}>
            <Text style={styles.editLink}>{t('actions.edit')}</Text>
          </Pressable>
        </View>
        <Text style={styles.reviewLine}>
          {draft.curing.curingRequired
            ? `${draft.curing.expectedDurationDays} ${t('units.days')} (${draft.curing.startDateTime.slice(0, 10)} → ${curingMetrics.effectiveExpectedCompletion}) · ${draft.curing.vesselId}`
            : translateStatus('NOT APPLICABLE')}
        </Text>
        <Text style={styles.selectSub}>
          {applicableChecks} · {draft.packaging.plannedJars} × {draft.packaging.jarSize}{' '}
          {draft.packaging.packagingType} ({draft.packaging.packagingMaterialLot})
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionGap: { gap: 12 },
  metaBanner: {
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(22),
  },
  metaBannerLabel: { fontFamily: Fonts.sansBold, fontSize: 10, color: Burgundy.goldLight, letterSpacing: 0.6 },
  metaBannerValue: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream, marginTop: 2 },
  metaBannerSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.mintText, marginTop: 2 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  cardHeading: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamMuted, marginTop: 4 },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  textArea: { minHeight: 68, textAlignVertical: 'top' },
  twoCol: { flexDirection: 'row', gap: 10 },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  selectRowActive: {
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.chilliRed,
  },
  selectTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  selectSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted, marginTop: 2 },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.md,
    padding: 10,
  },
  warnText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.redText, lineHeight: 16 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 11,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(18),
  },
  infoBannerText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  autoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Burgundy.amberBg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    paddingVertical: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.input(16),
  },
  autoBtnText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  lotBox: {
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 11,
    backgroundColor: Burgundy.glassDark,
    gap: 6,
  },
  lotBoxSelected: { borderColor: Burgundy.glassBorderStrong, backgroundColor: Burgundy.glassElevated },
  lotBoxBlocked: { opacity: 0.65, backgroundColor: Burgundy.glassDark },
  lotTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  lotMeta: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  lotDates: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  blockedReason: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.redText },
  lotActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  pickBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(14),
  },
  pickBtnActive: { backgroundColor: Burgundy.chilliRed, borderColor: Burgundy.glassBorderStrong },
  pickBtnText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  pickBtnTextActive: { color: Burgundy.cream },
  qtyInline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  qtyInlineLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft },
  qtyInlineInput: {
    width: 78,
    height: 34,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 8,
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
    textAlign: 'right',
  },
  gridStats: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 9,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  statLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  statVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, marginTop: 2 },
  deviationBox: {
    marginTop: 4,
    padding: 10,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.amberBg,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    gap: 8,
  },
  deviationTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkLabel: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  multiChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  multiChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  multiChipActive: { borderColor: Burgundy.glassBorderStrong, backgroundColor: Burgundy.chilliRed },
  multiChipText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamMuted },
  multiChipTextActive: { color: Burgundy.cream },
  stageCard: {
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    backgroundColor: Burgundy.glassDark,
    gap: 6,
  },
  stageTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream, flex: 1 },
  curingSummaryBox: {
    marginTop: 4,
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    padding: 10,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(20),
  },
  curingGateNote: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.goldLight },
  qcItemRow: {
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    backgroundColor: Burgundy.glassDark,
    gap: 6,
  },
  editLink: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  reviewLine: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  reviewAllocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  reviewAllocName: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.cream },
  reviewAllocQty: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
});
