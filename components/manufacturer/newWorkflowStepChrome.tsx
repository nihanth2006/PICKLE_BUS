import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii } from '@/constants/theme';
import {
  ManufacturerDesignTokens,
  getWorkflowStatusStyle,
} from '@/components/manufacturer/newManufacturerThemeTokens';
import {
  ManufacturerWorkflowOverview,
  WORKFLOW_STEP_DEFINITIONS,
  WorkflowStepNumber,
  WorkflowStepState,
  fetchManufacturerWorkflowOverview,
} from '@/services/newManufacturerWorkflowService';

interface TopBannerProps {
  stepNumber: WorkflowStepNumber;
  refreshKey?: number | string;
  extraWarning?: string | null;
  onOverviewLoaded?: (overview: ManufacturerWorkflowOverview) => void;
}

const PREREQUISITE_STEP_FOR: Record<WorkflowStepNumber, { label: string; route: string } | null> = {
  1: null,
  2: { label: 'Go to Step 1: Supplier Request', route: '/manufacturer/newSupplierHub' },
  3: { label: 'Go to Step 2: Material Receiving', route: '/manufacturer/newMaterialReceiving' },
  4: { label: 'Verify Recipe for Batch', route: '/manufacturer/newBatchRecipeVerification' },
  5: { label: 'Verify Recipe in Step 4', route: '/manufacturer/newBatchRecipeVerification' },
  6: { label: 'Go to Step 5: Production', route: '/manufacturer/newProductionManagement' },
  7: { label: 'Go to Step 6: Preservation', route: '/manufacturer/newPreservationManagement' },
  8: { label: 'Go to Step 7: Quality Check', route: '/manufacturer/newQualityFinishedStock' },
};

export function NewWorkflowStepTopBanner({
  stepNumber,
  refreshKey,
  extraWarning,
  onOverviewLoaded,
}: TopBannerProps) {
  const router = useRouter();
  const [overview, setOverview] = useState<ManufacturerWorkflowOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await fetchManufacturerWorkflowOverview();
      setOverview(data);
      onOverviewLoaded?.(data);
    } finally {
      setLoading(false);
    }
  }, [onOverviewLoaded]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load, refreshKey])
  );

  const def = WORKFLOW_STEP_DEFINITIONS.find((d) => d.stepNumber === stepNumber)!;
  const stepState: WorkflowStepState | undefined = overview?.steps.find(
    (s) => s.stepNumber === stepNumber
  );
  const status = stepState?.status ?? 'In Progress';
  const progressPct = stepState?.progressPct ?? Math.round((stepNumber / 8) * 100);
  const tone = getWorkflowStatusStyle(status);
  const prereq = PREREQUISITE_STEP_FOR[stepNumber];

  return (
    <View style={styles.topContainer} testID={`workflow-step-banner-${stepNumber}`}>
      <View style={styles.topHeaderRow}>
        <View style={styles.stepNumCircle}>
          <Text style={styles.stepNumText}>{stepNumber}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.topMetaRow}>
            <Text style={styles.stepKicker}>STEP {stepNumber} OF 8</Text>
            <Pressable
              onPress={() => router.push('/manufacturer/(tabs)/newWorkflow')}
              style={styles.mapChip}
            >
              <Ionicons
                name="git-network-outline"
                size={11}
                color={ManufacturerDesignTokens.deepGreen}
              />
              <Text style={styles.mapChipText}>8-Step Map</Text>
            </Pressable>
          </View>
          <Text style={styles.stepTitle} numberOfLines={1}>
            {def.title}
          </Text>
        </View>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: tone.bg, borderColor: tone.border },
          ]}
        >
          {loading && !stepState ? (
            <ActivityIndicator size="small" color={tone.text} />
          ) : (
            <Ionicons name={tone.icon} size={12} color={tone.text} />
          )}
          <Text style={[styles.statusText, { color: tone.text }]}>{status}</Text>
        </View>
      </View>

      <View style={styles.progressRow}>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.max(4, progressPct)}%`, backgroundColor: tone.barColor },
            ]}
          />
        </View>
        <Text style={styles.metricText} numberOfLines={1}>
          {stepState?.metricSummary || def.description}
        </Text>
      </View>

      {stepState && !stepState.dependencyMet && stepState.blockerReason ? (
        <View style={styles.blockerBox} testID={`workflow-blocker-${stepNumber}`}>
          <Ionicons name="lock-closed" size={16} color="#991B1B" />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.blockerTitle}>Workflow Dependency Notice</Text>
            <Text style={styles.blockerBody}>{stepState.blockerReason}</Text>
            {prereq && (
              <Pressable
                onPress={() => router.push(prereq.route as any)}
                style={({ pressed }) => [styles.prereqBtn, pressed && styles.pressed]}
              >
                <Text style={styles.prereqBtnText}>{prereq.label} →</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : extraWarning ? (
        <View style={styles.warningBox}>
          <Ionicons name="information-circle" size={16} color="#92400E" />
          <Text style={styles.warningBody}>{extraWarning}</Text>
        </View>
      ) : null}
    </View>
  );
}

interface FooterProps {
  stepNumber: WorkflowStepNumber;
  onSaveAndContinue?: () => Promise<boolean | void> | boolean | void;
  continueLabel?: string;
  busy?: boolean;
  blockedNext?: boolean;
  blockedReason?: string | null;
}

export function NewWorkflowStepFooter({
  stepNumber,
  onSaveAndContinue,
  continueLabel,
  busy = false,
  blockedNext = false,
  blockedReason,
}: FooterProps) {
  const router = useRouter();
  const [navBusy, setNavBusy] = useState(false);

  const prevDef =
    stepNumber > 1
      ? WORKFLOW_STEP_DEFINITIONS.find((d) => d.stepNumber === stepNumber - 1)
      : null;
  const nextDef =
    stepNumber < 8
      ? WORKFLOW_STEP_DEFINITIONS.find((d) => d.stepNumber === stepNumber + 1)
      : null;

  const handleNext = async () => {
    if (blockedNext || navBusy || busy) return;
    if (onSaveAndContinue) {
      setNavBusy(true);
      try {
        const res = await onSaveAndContinue();
        if (res === false) return;
      } finally {
        setNavBusy(false);
      }
    }
    if (nextDef) {
      router.push(nextDef.route as any);
    } else {
      router.push('/manufacturer/(tabs)');
    }
  };

  return (
    <View style={styles.footerCard} testID={`workflow-step-footer-${stepNumber}`}>
      {blockedNext && blockedReason ? (
        <View style={styles.footerAlert}>
          <Ionicons name="alert-circle" size={15} color="#991B1B" />
          <Text style={styles.footerAlertText}>{blockedReason}</Text>
        </View>
      ) : null}

      <View style={styles.footerTopRow}>
        <Text style={styles.footerLabel}>
          {nextDef
            ? `Next Step (${nextDef.stepNumber}/8): ${nextDef.title}`
            : 'Pipeline Complete · Return to Overview'}
        </Text>
        <Pressable
          onPress={() => router.push('/manufacturer/(tabs)/newWorkflow')}
          style={styles.mapLinkBtn}
        >
          <Text style={styles.mapLinkText}>Workflow Map</Text>
        </Pressable>
      </View>

      <View style={styles.footerBtnRow}>
        <Pressable
          onPress={() =>
            prevDef
              ? router.push(prevDef.route as any)
              : router.push('/manufacturer/(tabs)')
          }
          style={({ pressed }) => [styles.prevBtn, pressed && styles.pressed]}
        >
          <Ionicons
            name="arrow-back"
            size={15}
            color={ManufacturerDesignTokens.deepGreen}
          />
          <Text style={styles.prevBtnText}>
            {prevDef ? `Step ${prevDef.stepNumber}` : 'Home'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => void handleNext()}
          disabled={blockedNext || navBusy || busy}
          testID={`workflow-next-step-${stepNumber}`}
          style={({ pressed }) => [
            styles.nextBtn,
            (blockedNext || navBusy || busy) && styles.nextBtnDisabled,
            pressed && styles.pressed,
          ]}
        >
          {navBusy || busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Text style={styles.nextBtnText} numberOfLines={1}>
                {continueLabel ||
                  (nextDef
                    ? `Next: ${nextDef.shortTitle}`
                    : 'Complete & Go Home')}
              </Text>
              <Ionicons
                name={nextDef ? 'arrow-forward' : 'checkmark-circle'}
                size={15}
                color="#FFFFFF"
              />
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topContainer: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 9,
    marginBottom: 12,
    ...Platform.select({
      web: { boxShadow: '0 4px 12px rgba(6, 77, 32, 0.08)' } as any,
      default: { elevation: 3 },
    }),
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepNumCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: ManufacturerDesignTokens.forestGreen,
  },
  mapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  mapChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  stepTitle: {
    fontFamily: Fonts.serif,
    fontSize: 16.5,
    color: ManufacturerDesignTokens.deepGreen,
    marginTop: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
  },
  progressRow: {
    gap: 5,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  metricText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: ManufacturerDesignTokens.mutedText,
  },
  blockerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  blockerTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: '#991B1B',
  },
  blockerBody: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    lineHeight: 15.5,
    color: '#7F1D1D',
  },
  prereqBtn: {
    alignSelf: 'flex-start',
    marginTop: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  prereqBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: '#FFFFFF',
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 9,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  warningBody: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: '#92400E',
    lineHeight: 15,
  },
  footerCard: {
    marginTop: 18,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 10,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(6, 77, 32, 0.08)' } as any,
      default: { elevation: 3 },
    }),
  },
  footerAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 9,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  footerAlertText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    color: '#991B1B',
  },
  footerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  footerLabel: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  mapLinkBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  mapLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: ManufacturerDesignTokens.forestGreen,
  },
  footerBtnRow: {
    flexDirection: 'row',
    gap: 9,
  },
  prevBtn: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  prevBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.deepGreen,
  },
  nextBtn: {
    flex: 1,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  nextBtnDisabled: {
    opacity: 0.5,
  },
  nextBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
});
