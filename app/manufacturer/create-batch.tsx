import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import {
  Step1ProductRecipe,
  Step2LotSelection,
  Step3IngredientAllocation,
  Step4TeamSchedule,
  Step5QualityPackagingCuring,
  Step6ReviewSubmit,
} from '@/components/manufacturer/CreateBatchSteps';
import {
  batchStep1Schema,
  batchStep4TeamSchema,
  batchStep5PackagingSchema,
} from '@/services';
import { useAppStore } from '@/store/useAppStore';
import { useTranslation } from '@/lib/i18n';

const STEP_TITLE_KEYS = [
  'manufacturer.createBatch.step1Title',
  'manufacturer.createBatch.step2Title',
  'manufacturer.createBatch.step3Title',
  'manufacturer.createBatch.step4Title',
  'manufacturer.createBatch.step5Title',
  'manufacturer.createBatch.step6Title',
] as const;

export default function ManufacturerCreateBatchScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const batches = useAppStore((s) => s.batches);
  const recipes = useAppStore((s) => s.pickleRecipes);
  const lots = useAppStore((s) => s.inventoryLots);
  const employees = useAppStore((s) => s.plantEmployees);
  const draft = useAppStore((s) => s.batchCreationDraft);
  const initOrLoadBatchDraft = useAppStore((s) => s.initOrLoadBatchDraft);
  const updateBatchDraft = useAppStore((s) => s.updateBatchDraft);
  const saveBatchAsDraft = useAppStore((s) => s.saveBatchAsDraft);
  const submitProductionBatchFromDraft = useAppStore((s) => s.submitProductionBatchFromDraft);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!draft) {
      initOrLoadBatchDraft(false);
    }
  }, [draft, initOrLoadBatchDraft]);

  if (!draft) {
    return (
      <BurgundyCanvas style={styles.loadingRoot}>
        <TopBar title={t('manufacturer.production.createBatchTitle')} showBack avatarText="SL" />
        <ActivityIndicator size="large" color={Burgundy.gold} style={{ marginTop: 48 }} />
      </BurgundyCanvas>
    );
  }

  const currentStep = Math.min(6, Math.max(1, draft.currentStep || 1));

  const validateStep = (step: number): string | null => {
    if (step === 1) {
      const parsed = batchStep1Schema.safeParse({
        productId: draft.productId,
        recipeId: draft.recipeId,
        recipeVersion: draft.recipeVersion,
        targetKg: draft.targetKg,
        batchType: draft.batchType,
        productionLocation: draft.productionLocation,
        plannedStartDate: draft.plannedStartDate,
        expectedCompletionDate: draft.expectedCompletionDate,
      });
      if (!parsed.success) {
        return parsed.error.issues[0]?.message ?? 'Complete required Step 1 fields.';
      }
      const selectedRecipe = recipes.find((r) => r.id === draft.recipeId);
      if (draft.batchType === 'Regular' && selectedRecipe?.approvalStatus !== 'Approved') {
        return 'Regular production batches require an Approved recipe. Switch to Trial/Rework or select an Approved recipe.';
      }
      if (draft.expectedCompletionDate < draft.plannedStartDate) {
        return 'Expected completion date cannot be earlier than planned start date.';
      }
    }

    if (step === 2) {
      const missingRequired = draft.allocations.filter((a) => a.selectedLots.length === 0);
      if (missingRequired.length > 0) {
        return `Select at least one valid inventory lot for: ${missingRequired
          .map((m) => m.ingredientName)
          .join(', ')}.`;
      }
    }

    if (step === 3) {
      const unapprovedDeviation = draft.allocations.find((a) => {
        const deviated =
          Math.abs(a.varianceQty) > 0.001 || Math.abs(a.plannedQty - a.requiredQty) > 0.001;
        return deviated && (!a.deviationReason.trim() || !a.deviationApproved);
      });
      if (unapprovedDeviation) {
        return `Recipe deviation on ${unapprovedDeviation.ingredientName} requires a reason and supervisor/QA approval.`;
      }
    }

    if (step === 4) {
      const parsedTeam = batchStep4TeamSchema.safeParse(draft.team);
      if (!parsedTeam.success) {
        return parsedTeam.error.issues[0]?.message ?? 'Complete production team assignment.';
      }
      if (draft.stages.length === 0) {
        return 'Recipe must define at least one production process stage.';
      }
    }

    if (step === 5) {
      if (draft.curing.curingRequired) {
        if (!draft.curing.method.trim() || !draft.curing.vesselId.trim()) {
          return 'Enter curing method and vessel ID.';
        }
        if (draft.curing.expectedDurationDays <= 0) {
          return 'Expected curing duration must be at least 1 day when curing is required.';
        }
      }
      const parsedPkg = batchStep5PackagingSchema.safeParse(draft.packaging);
      if (!parsedPkg.success) {
        return parsedPkg.error.issues[0]?.message ?? 'Complete packaging plan details.';
      }
    }

    return null;
  };

  const handleContinue = () => {
    const err = validateStep(currentStep);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    updateBatchDraft({ currentStep: Math.min(6, currentStep + 1) });
  };

  const handleBack = () => {
    setErrorMsg(null);
    if (currentStep > 1) {
      updateBatchDraft({ currentStep: currentStep - 1 });
    } else {
      router.back();
    }
  };

  const handleSaveDraft = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await saveBatchAsDraft();
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Unable to save draft.');
    }
  };

  const handleConfirmCreate = async () => {
    if (submitting) return;
    for (let s = 1; s <= 5; s++) {
      const err = validateStep(s);
      if (err) {
        setErrorMsg(`Step ${s}: ${err}`);
        updateBatchDraft({ currentStep: s });
        return;
      }
    }
    setSubmitting(true);
    setErrorMsg(null);
    const res = await submitProductionBatchFromDraft();
    setSubmitting(false);
    if (!res.ok || !res.batch) {
      setErrorMsg(res.error ?? 'Unable to create production batch.');
      return;
    }
    router.replace(`/manufacturer/production/batches/${res.batch.id}` as any);
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <TopBar title={t('manufacturer.production.createBatchTitle')} showBack avatarText="SL" />

      {/* 6-Step Progress Bar */}
      <View style={styles.stepperWrap}>
        <FrostedBackdrop variant="capsule" intensity={30} />
        <View style={styles.stepperHead}>
          <Text style={styles.stepTitleText}>
            {t('manufacturer.createBatch.stepProgress', {
              step: currentStep,
              title: t(STEP_TITLE_KEYS[currentStep - 1]),
            })}
          </Text>
          <Pressable onPress={() => initOrLoadBatchDraft(true)}>
            <Text style={styles.resetText}>{t('actions.reset')}</Text>
          </Pressable>
        </View>
        <View style={styles.progressDots}>
          {STEP_TITLE_KEYS.map((key, idx) => {
            const label = t(key);
            const stepNum = idx + 1;
            const active = stepNum === currentStep;
            const done = stepNum < currentStep;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  if (stepNum <= currentStep) {
                    setErrorMsg(null);
                    updateBatchDraft({ currentStep: stepNum });
                  }
                }}
                style={styles.stepPillWrap}
              >
                <View
                  style={[
                    styles.stepBar,
                    done && styles.stepBarDone,
                    active && styles.stepBarActive,
                  ]}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.stepMiniLbl, active && styles.stepMiniLblActive]}
                >
                  {stepNum}. {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {errorMsg && (
          <View style={styles.errBox}>
            <Ionicons name="alert-circle" size={16} color={Burgundy.redText} />
            <Text style={styles.errText}>{errorMsg}</Text>
          </View>
        )}

        {currentStep === 1 && (
          <Step1ProductRecipe
            draft={draft}
            updateDraft={updateBatchDraft}
            recipes={recipes}
            lots={lots}
            employees={employees}
            existingBatchIds={batches.map((b) => b.id)}
          />
        )}
        {currentStep === 2 && (
          <Step2LotSelection
            draft={draft}
            updateDraft={updateBatchDraft}
            recipes={recipes}
            lots={lots}
            employees={employees}
            existingBatchIds={batches.map((b) => b.id)}
          />
        )}
        {currentStep === 3 && (
          <Step3IngredientAllocation
            draft={draft}
            updateDraft={updateBatchDraft}
            recipes={recipes}
            lots={lots}
            employees={employees}
            existingBatchIds={batches.map((b) => b.id)}
          />
        )}
        {currentStep === 4 && (
          <Step4TeamSchedule
            draft={draft}
            updateDraft={updateBatchDraft}
            recipes={recipes}
            lots={lots}
            employees={employees}
            existingBatchIds={batches.map((b) => b.id)}
          />
        )}
        {currentStep === 5 && (
          <Step5QualityPackagingCuring
            draft={draft}
            updateDraft={updateBatchDraft}
            recipes={recipes}
            lots={lots}
            employees={employees}
            existingBatchIds={batches.map((b) => b.id)}
          />
        )}
        {currentStep === 6 && (
          <Step6ReviewSubmit
            draft={draft}
            onJumpToStep={(s) => {
              setErrorMsg(null);
              updateBatchDraft({ currentStep: s });
            }}
          />
        )}
      </ScrollView>

      <View style={styles.footerBar}>
        <FrostedBackdrop variant="capsule" intensity={34} />
        <View style={styles.footerTopRow}>
          <Button
            title={currentStep === 1 ? t('actions.cancel') : t('actions.back')}
            variant="secondary"
            compact
            onPress={handleBack}
            style={{ flex: 1 }}
          />
          <Button
            title={submitting ? t('actions.loading') : t('manufacturer.createBatch.saveDraftBtn')}
            variant="secondary"
            compact
            disabled={submitting}
            onPress={handleSaveDraft}
            style={{ flex: 1 }}
          />
        </View>

        {currentStep < 6 ? (
          <Button
            title={`${t('actions.continue')}: ${t(STEP_TITLE_KEYS[currentStep])}`}
            fullWidth
            onPress={handleContinue}
          />
        ) : (
          <Button
            title={
              submitting
                ? t('manufacturer.createBatch.creatingBtn')
                : t('manufacturer.createBatch.confirmStartBtn')
            }
            fullWidth
            disabled={submitting}
            leftIcon={<Ionicons name="checkmark-circle-outline" size={18} color={Burgundy.creamBtnText} />}
            onPress={handleConfirmCreate}
          />
        )}
      </View>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loadingRoot: { flex: 1 },
  stepperWrap: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassCapsule,
    borderBottomWidth: 1,
    borderBottomColor: Burgundy.glassBorderBright,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    ...WebGlassStyle.capsule(24),
  },
  stepperHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepTitleText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  resetText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  progressDots: { flexDirection: 'row', gap: 4 },
  stepPillWrap: { flex: 1, gap: 3 },
  stepBar: { height: 4, borderRadius: 2, backgroundColor: Burgundy.creamSubtle },
  stepBarDone: { backgroundColor: Burgundy.mintText },
  stepBarActive: { backgroundColor: Burgundy.gold },
  stepMiniLbl: { fontFamily: Fonts.sans, fontSize: 9, color: Burgundy.creamMuted },
  stepMiniLblActive: { fontFamily: Fonts.sansBold, color: Burgundy.goldLight },
  scroll: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
  errBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Burgundy.redBg,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 172, 0.35)',
    borderRadius: Radii.md,
    padding: 10,
    marginBottom: 12,
  },
  errText: { flex: 1, fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.redText },
  footerBar: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassCapsule,
    borderTopWidth: 1,
    borderTopColor: Burgundy.glassBorderBright,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    ...WebGlassStyle.capsule(28),
  },
  footerTopRow: { flexDirection: 'row', gap: 10 },
});
