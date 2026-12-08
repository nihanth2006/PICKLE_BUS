import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { curingExtensionSchema } from '@/services';
import {
  calculatePackagedKgFromLines,
  computeCuringMetrics,
  DEFAULT_MANUFACTURER_TIMEZONE,
  deriveBatchDatesFromPackaging,
  evaluateBatchReleaseReadiness,
  formatDisplayDate,
  formatQtyWithUnit,
  getTodayIsoDate,
  isAuthorizedQaApprover,
  parseJarGrams,
} from '@/services/productionBatchEngine';
import { useAppStore } from '@/store/useAppStore';
import {
  BatchProcessStage,
  BatchQualityCheckItem,
  QualityCheckApprovalStatus,
  QualityCheckResultStatus,
} from '@/types';

type DetailTab = 'overview' | 'stages' | 'curing' | 'quality' | 'dates';

const SAMPLE_PLANT_PHOTOS = [
  'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600',
  'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=600',
];

export function BatchDetailsView({ batchId }: { batchId?: string }) {
  const router = useRouter();
  const batches = useAppStore((s) => s.batches);
  const pickleRecipes = useAppStore((s) => s.pickleRecipes);
  const inventoryLots = useAppStore((s) => s.inventoryLots);
  const plantEmployees = useAppStore((s) => s.plantEmployees);
  const activePlantStaffId = useAppStore((s) => s.activePlantStaffId);
  const role = useAppStore((s) => s.role);
  const customerUser = useAppStore((s) => s.customerUser);

  const setActivePlantStaff = useAppStore((s) => s.setActivePlantStaff);
  const updateBatchStatus = useAppStore((s) => s.updateBatchStatus);
  const updateBatchStageExecution = useAppStore((s) => s.updateBatchStageExecution);
  const recordStageSupervisorVerification = useAppStore((s) => s.recordStageSupervisorVerification);
  const recordActualIngredientConsumption = useAppStore((s) => s.recordActualIngredientConsumption);
  const returnUnusedBatchMaterial = useAppStore((s) => s.returnUnusedBatchMaterial);
  const addCuringObservation = useAppStore((s) => s.addCuringObservation);
  const extendBatchCuring = useAppStore((s) => s.extendBatchCuring);
  const recordCuringInspection = useAppStore((s) => s.recordCuringInspection);
  const completeBatchCuring = useAppStore((s) => s.completeBatchCuring);
  const evaluateBatchQualityCheck = useAppStore((s) => s.evaluateBatchQualityCheck);
  const upsertBatchPackagingLine = useAppStore((s) => s.upsertBatchPackagingLine);
  const completeBatchPackagingLine = useAppStore((s) => s.completeBatchPackagingLine);

  const batch = batches.find((b) => b.id === batchId);
  const recipe = useMemo(
    () =>
      batch
        ? pickleRecipes.find((r) => r.id === batch.recipeId || r.productId === batch.productId)
        : undefined,
    [batch, pickleRecipes]
  );

  const activeEmployees = useMemo(
    () => plantEmployees.filter((e) => e.isActive),
    [plantEmployees]
  );
  const activeStaff =
    activeEmployees.find((e) => e.id === activePlantStaffId) ?? activeEmployees[0];
  const qaAuth = isAuthorizedQaApprover(activeStaff?.role, role);

  const [tab, setTab] = useState<DetailTab>('overview');
  const [holdNote, setHoldNote] = useState('Holding pending QA sensory/lab clarification.');
  const [blockConfirm, setBlockConfirm] = useState(false);

  // Actual ingredient consumption & material return inline state
  const [actualInputs, setActualInputs] = useState<Record<string, string>>({});
  const [openReturnAllocId, setOpenReturnAllocId] = useState<string | null>(null);
  const [returnQtyStr, setReturnQtyStr] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [returnError, setReturnError] = useState<string | null>(null);

  // Stage inline editor state
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [stageQtyStr, setStageQtyStr] = useState('');
  const [stageRejectedStr, setStageRejectedStr] = useState('');
  const [stageWastageStr, setStageWastageStr] = useState('');
  const [stageEquipment, setStageEquipment] = useState('');
  const [stageObs, setStageObs] = useState('');
  const [stagePhotoAttached, setStagePhotoAttached] = useState(false);
  const [stageError, setStageError] = useState<string | null>(null);

  // Curing observation & extension state
  const [curingObsText, setCuringObsText] = useState('');
  const [curingObsPhoto, setCuringObsPhoto] = useState(false);
  const [extDaysStr, setExtDaysStr] = useState('3');
  const [extReason, setExtReason] = useState('');
  const [curingError, setCuringError] = useState<string | null>(null);
  const [inspectionNote, setInspectionNote] = useState('Aroma & oil float level verified');

  // QC check editor state
  const [editingQcId, setEditingQcId] = useState<string | null>(null);
  const [qcExpected, setQcExpected] = useState('');
  const [qcActual, setQcActual] = useState('');
  const [qcStatus, setQcStatus] = useState<QualityCheckResultStatus>('Pass');
  const [qcNotes, setQcNotes] = useState('');
  const [qcEvidence, setQcEvidence] = useState(false);
  const [qcCorrective, setQcCorrective] = useState('');
  const [qcReinspection, setQcReinspection] = useState('');
  const [qcApproval, setQcApproval] = useState<QualityCheckApprovalStatus>('Approved');
  const [qcError, setQcError] = useState<string | null>(null);

  // Multi-size packaging line form state
  const [showPkgForm, setShowPkgForm] = useState(false);
  const [pkgLineId, setPkgLineId] = useState<string | undefined>(undefined);
  const [pkgJarSize, setPkgJarSize] = useState('500 g');
  const [pkgJarsFilled, setPkgJarsFilled] = useState('120');
  const [pkgAcceptedJars, setPkgAcceptedJars] = useState('118');
  const [pkgRejectedJars, setPkgRejectedJars] = useState('2');
  const [pkgWastageKg, setPkgWastageKg] = useState('0.4');
  const [pkgMaterialLot, setPkgMaterialLot] = useState('JAR-GL500-2606');
  const [pkgLabelVer, setPkgLabelVer] = useState('LBL-v3.2');
  const [pkgBatchCode, setPkgBatchCode] = useState('');
  const [pkgFillingDate, setPkgFillingDate] = useState(getTodayIsoDate());
  const [pkgCompletionDate, setPkgCompletionDate] = useState(getTodayIsoDate());
  const [pkgError, setPkgError] = useState<string | null>(null);

  if (!batch) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Batch Details" showBack avatarText="SL" />
        <EmptyState
          icon="flask-outline"
          title="Batch not found"
          description="Unable to locate this production batch record."
          actionLabel="Back to production"
          onAction={() => router.back()}
        />
      </BurgundyCanvas>
    );
  }

  const actorName = activeStaff?.fullName ?? customerUser?.fullName ?? batch.team?.supervisor ?? 'Plant Supervisor';
  const timezone = batch.timezone ?? DEFAULT_MANUFACTURER_TIMEZONE;
  const pct = Math.min(100, Math.round((batch.actualKg / Math.max(batch.targetKg, 1)) * 100));
  const tone =
    batch.status === 'COMPLETED'
      ? 'green'
      : batch.status === 'QUALITY REVIEW' || batch.status === 'BLOCKED' || batch.status === 'REJECTED'
      ? 'red'
      : batch.status === 'AWAITING APPROVAL'
      ? 'amber'
      : 'blue';

  const curingMetrics = batch.curing ? computeCuringMetrics(batch.curing) : null;
  const readiness = evaluateBatchReleaseReadiness(batch, recipe, activeStaff?.role);
  const derivedDates = deriveBatchDatesFromPackaging(batch, recipe);
  const totalPackagedKg = calculatePackagedKgFromLines(batch.packagingLines ?? []);
  const isLocked = batch.status === 'COMPLETED' || batch.status === 'REJECTED';

  const openStageEditor = (st: BatchProcessStage) => {
    setEditingStageId(st.id);
    setStageQtyStr(st.actualQuantityKg != null ? String(st.actualQuantityKg) : String(batch.targetKg));
    setStageRejectedStr(st.rejectedQuantityKg != null ? String(st.rejectedQuantityKg) : '0');
    setStageWastageStr(st.wastageQuantityKg != null ? String(st.wastageQuantityKg) : '0');
    setStageEquipment(st.equipmentUsed || batch.team?.mixingVesselId || 'SS-MIX-01');
    setStageObs(st.observations || '');
    setStagePhotoAttached(Boolean(st.photoUri));
    setStageError(null);
  };

  const handleSaveStageDetails = (st: BatchProcessStage) => {
    const qty = Number(stageQtyStr);
    const rej = Number(stageRejectedStr || '0');
    const wst = Number(stageWastageStr || '0');
    if ([qty, rej, wst].some((n) => Number.isNaN(n) || n < 0)) {
      setStageError('Stage quantities cannot be negative or invalid.');
      return;
    }
    setStageError(null);
    updateBatchStageExecution(
      batch.id,
      st.id,
      {
        actualQuantityKg: qty,
        rejectedQuantityKg: rej,
        wastageQuantityKg: wst,
        equipmentUsed: stageEquipment.trim(),
        observations: stageObs.trim(),
        photoUri: stagePhotoAttached ? st.photoUri || SAMPLE_PLANT_PHOTOS[0] : undefined,
      },
      actorName
    );
    setEditingStageId(null);
  };

  const handleReturnMaterial = (allocId: string, defaultLotId: string) => {
    const qty = Number(returnQtyStr);
    if (Number.isNaN(qty) || qty <= 0) {
      setReturnError('Enter a positive return quantity.');
      return;
    }
    const res = returnUnusedBatchMaterial(batch.id, allocId, defaultLotId, qty, returnReason);
    if (!res.ok) {
      setReturnError(res.error || 'Unable to return material.');
      return;
    }
    setReturnError(null);
    setOpenReturnAllocId(null);
    setReturnQtyStr('');
    setReturnReason('');
  };

  const handleExtendCuring = () => {
    const parsed = curingExtensionSchema.safeParse({
      extraDays: extDaysStr,
      reason: extReason,
    });
    if (!parsed.success) {
      setCuringError(parsed.error.issues[0]?.message ?? 'Enter extension days and reason.');
      return;
    }
    const res = extendBatchCuring(batch.id, parsed.data.extraDays, parsed.data.reason, actorName);
    if (!res.ok) {
      setCuringError(res.error || 'Extension denied.');
      return;
    }
    setCuringError(null);
    setExtReason('');
  };

  const openQcEditor = (qc: BatchQualityCheckItem) => {
    setEditingQcId(qc.id);
    setQcExpected(qc.expectedCriteria ?? qc.acceptanceCriteria);
    setQcActual(qc.actualResult ?? '');
    setQcStatus(qc.status === 'Pending' ? 'Pass' : qc.status);
    setQcNotes(qc.notes ?? '');
    setQcEvidence(Boolean(qc.evidenceUri));
    setQcCorrective(qc.correctiveAction ?? '');
    setQcReinspection(qc.reinspectionResult ?? '');
    setQcApproval(qc.approvalStatus ?? (qc.status === 'Fail' ? 'Reinspection Requested' : 'Approved'));
    setQcError(null);
  };

  const handleSaveQc = (qc: BatchQualityCheckItem) => {
    if (!qcActual.trim()) {
      setQcError('Enter the measured or observed actual result.');
      return;
    }
    if ((qcStatus === 'Fail' || qcStatus === 'Warning') && qcApproval === 'Approved' && !qcCorrective.trim()) {
      setQcError('Failed/Warning checks require documented corrective action before QA approval.');
      return;
    }
    const res = evaluateBatchQualityCheck(batch.id, qc.id, {
      expectedCriteria: qcExpected.trim(),
      actualResult: qcActual.trim(),
      status: qcStatus,
      notes: qcNotes.trim(),
      evidenceUri: qcEvidence ? qc.evidenceUri || SAMPLE_PLANT_PHOTOS[1] : undefined,
      correctiveAction: qcCorrective.trim(),
      reinspectionResult: qcReinspection.trim(),
      approvalStatus: qcApproval,
    });
    if (!res.ok) {
      setQcError(res.error || 'Authorised QA Inspector or Supervisor required.');
      return;
    }
    setQcError(null);
    setEditingQcId(null);
  };

  const openNewPackagingLineForm = () => {
    setPkgLineId(undefined);
    setPkgJarSize(batch.packagingPlan?.jarSize || '500 g');
    setPkgJarsFilled('100');
    setPkgAcceptedJars('98');
    setPkgRejectedJars('2');
    setPkgWastageKg('0.3');
    setPkgMaterialLot(batch.packagingPlan?.packagingMaterialLot || 'JAR-GL500-2606');
    setPkgLabelVer(batch.packagingPlan?.labelVersion || 'LBL-v3.2');
    setPkgBatchCode(batch.packagingPlan?.batchCode || `${batch.id}-PKG`);
    setPkgFillingDate(getTodayIsoDate());
    setPkgCompletionDate(getTodayIsoDate());
    setPkgError(null);
    setShowPkgForm(true);
  };

  const handleSavePackagingLine = () => {
    const filled = Number(pkgJarsFilled);
    const accepted = Number(pkgAcceptedJars);
    const rejected = Number(pkgRejectedJars);
    const wastage = Number(pkgWastageKg || '0');
    if ([filled, accepted, rejected, wastage].some((n) => Number.isNaN(n) || n < 0)) {
      setPkgError('Enter valid non-negative jar counts and wastage.');
      return;
    }
    const res = upsertBatchPackagingLine(batch.id, {
      id: pkgLineId,
      jarSize: pkgJarSize.trim() || '500 g',
      jarGrams: parseJarGrams(pkgJarSize.trim() || '500 g'),
      jarsFilled: filled,
      acceptedJars: accepted,
      rejectedJars: rejected,
      packagingWastageKg: wastage,
      materialLot: pkgMaterialLot.trim() || 'JAR-LOT',
      labelVersion: pkgLabelVer.trim() || 'LBL-v1',
      batchCode: pkgBatchCode.trim() || `${batch.id}-PKG`,
      packagingStartDate: pkgFillingDate,
      fillingDate: pkgFillingDate,
      packagingCompletionDate: pkgCompletionDate,
      finalInspectionPassed: false,
    });
    if (!res.ok) {
      setPkgError(res.error || 'Could not save packaging line.');
      return;
    }
    setPkgError(null);
    setShowPkgForm(false);
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={batch.id} showBack avatarText="SL" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <FrostedBackdrop variant="elevated" intensity={30} />
          <View style={styles.heroTop}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={styles.batchId}>{batch.id}</Text>
              {batch.isDraft && <StatusBadge label="DRAFT" tone="amber" />}
              {batch.batchType && <StatusBadge label={batch.batchType} tone="grey" />}
            </View>
            <StatusBadge label={batch.status} tone={tone} />
          </View>
          <Text style={styles.title}>{batch.productName}</Text>
          <Text style={styles.meta}>
            {batch.recipeVersion} · Lead {batch.operator} · {batch.startedAt}
          </Text>
          {batch.productionLocation && (
            <Text style={styles.meta}>
              {batch.productionLocation} · Timezone {timezone}
            </Text>
          )}
          {(derivedDates.manufacturingDate || derivedDates.expiryDate) && (
            <Text style={styles.metaHighlight}>
              Mfg Date: {derivedDates.manufacturingDate ? formatDisplayDate(derivedDates.manufacturingDate) : 'Pending'} · Expiry:{' '}
              {derivedDates.expiryDate ? formatDisplayDate(derivedDates.expiryDate) : 'Pending'}
              {recipe?.shelfLifeLabel ? ` (${recipe.shelfLifeLabel})` : ''}
            </Text>
          )}

          <View style={styles.progBlock}>
            <View style={styles.progHead}>
              <Text style={styles.progLbl}>Actual vs Target Yield · Packaged {totalPackagedKg} kg</Text>
              <Text style={styles.progVal}>
                {batch.actualKg} / {batch.targetKg} kg ({pct}%)
              </Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pct}%` }]} />
            </View>
          </View>

          <View style={styles.heroActionRow}>
            <Pressable
              onPress={() => router.push(`/manufacturer/production/batches/${batch.id}/reconciliation` as never)}
              style={styles.heroBtn}
            >
              <Ionicons name="calculator-outline" size={14} color={Burgundy.goldLight} />
              <Text style={styles.heroBtnText}>Reconciliation</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push(`/manufacturer/production/batches/${batch.id}/release` as never)}
              style={[styles.heroBtn, styles.heroBtnPrimary]}
            >
              <Ionicons name="shield-checkmark-outline" size={14} color={Burgundy.creamBtnText} />
              <Text style={styles.heroBtnPrimaryText}>
                {batch.releasedAt ? 'Release & Shop Control' : `Release Gate (${readiness.checksPassed}/${readiness.checksTotal})`}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Active Plant Staff Role Switcher */}
        <View style={styles.staffCard}>
          <FrostedBackdrop />
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.staffTitle}>Active Plant Operator / QA Sign-in</Text>
              <Text style={styles.staffSub}>
                {activeStaff ? `${activeStaff.fullName} · ${activeStaff.role} (${activeStaff.employeeCode})` : 'Select plant staff'}
              </Text>
            </View>
            <StatusBadge
              label={qaAuth.authorized ? 'QA / Release Authorised' : 'Operator Only'}
              tone={qaAuth.authorized ? 'green' : 'amber'}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.staffStrip}>
            {activeEmployees.map((emp) => {
              const selected = emp.id === activeStaff?.id;
              return (
                <Pressable
                  key={emp.id}
                  onPress={() => setActivePlantStaff(emp.id)}
                  style={[styles.staffChip, selected && styles.staffChipActive]}
                >
                  <Text style={[styles.staffChipName, selected && styles.staffChipNameActive]}>
                    {emp.fullName}
                  </Text>
                  <Text style={styles.staffChipRole}>{emp.role}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {!qaAuth.authorized && (
            <Text style={styles.roleWarn}>
              {qaAuth.reason}
            </Text>
          )}
        </View>

        {/* Sub-navigation Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabStrip}
        >
          {(
            [
              { key: 'overview', label: 'Overview & Lots' },
              { key: 'stages', label: `Stages (${batch.stages?.length ?? 0})` },
              { key: 'curing', label: 'Curing' },
              { key: 'quality', label: 'Quality & Pkg' },
              { key: 'dates', label: 'Dates & Audit' },
            ] as const
          ).map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[styles.tabPill, tab === t.key && styles.tabPillActive]}
            >
              <Text style={[styles.tabPillText, tab === t.key && styles.tabPillTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {tab === 'overview' && (
          <>
            {batch.team && (
              <>
                <Text style={styles.sectionTitle}>Assigned Production Team</Text>
                <View style={styles.card}>
                  <FrostedBackdrop />
                  <Text style={styles.kvLine}>
                    Supervisor: <Text style={styles.kvStrong}>{batch.team.supervisor}</Text>
                  </Text>
                  <Text style={styles.kvLine}>
                    Lead Operator: <Text style={styles.kvStrong}>{batch.team.leadOperator}</Text>
                  </Text>
                  <Text style={styles.kvLine}>
                    Supporting:{' '}
                    <Text style={styles.kvStrong}>
                      {batch.team.supportingOperators.join(', ') || 'None'}
                    </Text>
                  </Text>
                  <Text style={styles.kvLine}>
                    QA Inspector: <Text style={styles.kvStrong}>{batch.team.qualityInspector}</Text>
                  </Text>
                  <Text style={styles.kvLine}>
                    Shift / Unit: <Text style={styles.kvStrong}>{batch.team.productionShift}</Text> ·{' '}
                    {batch.team.productionUnit}
                  </Text>
                  <Text style={styles.kvLine}>
                    Mixing Vessel: <Text style={styles.kvStrong}>{batch.team.mixingVesselId}</Text>
                  </Text>
                </View>
              </>
            )}

            <Text style={styles.sectionTitle}>
              Release Readiness ({readiness.checksPassed}/{readiness.checksTotal})
            </Text>
            <View style={styles.card}>
              <FrostedBackdrop />
              {readiness.canRelease ? (
                <View style={styles.valRow}>
                  <Ionicons name="checkmark-circle" size={20} color={Burgundy.mintText} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.valTitle}>All 7 release gates satisfied</Text>
                    <Text style={styles.valDetail}>Ready for final QA release and Customer Shop sync.</Text>
                  </View>
                </View>
              ) : (
                readiness.blockers.map((blk, idx) => (
                  <View
                    key={blk.code}
                    style={[
                      styles.valRow,
                      idx === readiness.blockers.length - 1 && batch.validations.length === 0 && styles.rowLast,
                    ]}
                  >
                    <Ionicons name="alert-circle" size={18} color={Burgundy.redText} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.valTitle}>{blk.title}</Text>
                      <Text style={styles.valDetail}>{blk.detail}</Text>
                    </View>
                    <StatusBadge label="BLOCKER" tone="red" />
                  </View>
                ))
              )}

              {batch.validations.map((val, idx) => {
                const vTone =
                  val.status === 'PASS' ? 'green' : val.status === 'FAIL' ? 'red' : 'grey';
                return (
                  <View
                    key={val.id}
                    style={[styles.valRow, idx === batch.validations.length - 1 && styles.rowLast]}
                  >
                    <Ionicons
                      name={
                        val.status === 'PASS'
                          ? 'checkmark-circle'
                          : val.status === 'FAIL'
                          ? 'close-circle'
                          : 'ellipse-outline'
                      }
                      size={20}
                      color={
                        val.status === 'PASS'
                          ? Burgundy.mintText
                          : val.status === 'FAIL'
                          ? Burgundy.redText
                          : Burgundy.creamMuted
                      }
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.valTitle}>{val.title}</Text>
                      <Text style={styles.valDetail}>{val.detail}</Text>
                    </View>
                    <StatusBadge label={val.status} tone={vTone} />
                  </View>
                );
              })}
            </View>

            <Text style={styles.sectionTitle}>Material Allocations, Consumption & Returns</Text>
            <View style={styles.card}>
              <FrostedBackdrop />
              {batch.allocations && batch.allocations.length > 0 ? (
                batch.allocations.map((alloc, idx) => {
                  const firstLot = alloc.selectedLots[0];
                  const isReturnOpen = openReturnAllocId === alloc.id;
                  return (
                    <View
                      key={alloc.id}
                      style={[
                        styles.allocBlock,
                        idx === batch.allocations!.length - 1 && styles.rowLast,
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={styles.lotName}>{alloc.ingredientName}</Text>
                        <StatusBadge
                          label={alloc.allocationStatus}
                          tone={
                            alloc.allocationStatus === 'Exact' || alloc.allocationStatus === 'Consumed'
                              ? 'green'
                              : 'amber'
                          }
                        />
                      </View>
                      <Text style={styles.lotId}>
                        Required {formatQtyWithUnit(alloc.requiredQty, alloc.unit)} · Planned{' '}
                        {formatQtyWithUnit(alloc.plannedQty, alloc.unit)} · Allocated{' '}
                        {formatQtyWithUnit(alloc.allocatedQty, alloc.unit)}
                        {alloc.actualConsumedQty != null
                          ? ` · Actual ${formatQtyWithUnit(alloc.actualConsumedQty, alloc.unit)}`
                          : ''}
                        {alloc.returnedQty && alloc.returnedQty > 0
                          ? ` · Returned ${formatQtyWithUnit(alloc.returnedQty, alloc.unit)}`
                          : ''}
                      </Text>
                      {alloc.selectedLots.map((l) => {
                        const liveLot = inventoryLots.find((inv) => inv.id === l.lotRecordId);
                        const liveNet = liveLot
                          ? Math.max(0, liveLot.availableQty - liveLot.reservedQty)
                          : l.availableSnapshot;
                        return (
                          <Text key={l.lotRecordId} style={styles.subMeta}>
                            Lot {l.lotId} ({l.supplierName}) · Recv {l.receivedDate} · Insp{' '}
                            {l.inspectionDate} · Unreserved store: {liveNet} {l.unit}
                            {l.expiryDate ? ` · Exp ${l.expiryDate}` : ''}
                          </Text>
                        );
                      })}
                      {alloc.deviationReason ? (
                        <Text style={styles.devText}>
                          Deviation: {alloc.deviationReason} ({alloc.deviationApprovedBy || 'Approved'})
                        </Text>
                      ) : null}

                      {!batch.isDraft && !isLocked && (
                        <View style={styles.consumeRow}>
                          <TextInput
                            value={
                              actualInputs[alloc.id] ??
                              String(alloc.actualConsumedQty ?? alloc.allocatedQty)
                            }
                            onChangeText={(val) =>
                              setActualInputs((prev) => ({ ...prev, [alloc.id]: val }))
                            }
                            keyboardType="numeric"
                            style={styles.smallInput}
                          />
                          <Button
                            title={`Log actual (${alloc.unit})`}
                            compact
                            variant="secondary"
                            onPress={() => {
                              const qty = Number(
                                actualInputs[alloc.id] ??
                                  alloc.actualConsumedQty ??
                                  alloc.allocatedQty
                              );
                              if (!Number.isNaN(qty) && qty >= 0) {
                                recordActualIngredientConsumption(batch.id, alloc.id, qty, actorName);
                              }
                            }}
                          />
                          {firstLot && (
                            <Button
                              title="Return unused"
                              compact
                              variant="secondary"
                              onPress={() => {
                                setOpenReturnAllocId(isReturnOpen ? null : alloc.id);
                                setReturnQtyStr('1');
                                setReturnReason('Excess weighed material returned sealed to cold store');
                                setReturnError(null);
                              }}
                            />
                          )}
                        </View>
                      )}

                      {isReturnOpen && firstLot && (
                        <View style={styles.inlineEditor}>
                          <Text style={styles.editorHeading}>
                            Return unused material to {firstLot.lotId}
                          </Text>
                          {returnError && <Text style={styles.errInline}>{returnError}</Text>}
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TextInput
                              value={returnQtyStr}
                              onChangeText={setReturnQtyStr}
                              keyboardType="numeric"
                              placeholder={`Qty (${alloc.unit})`}
                              style={[styles.singleInput, { width: 88 }]}
                            />
                            <TextInput
                              value={returnReason}
                              onChangeText={setReturnReason}
                              placeholder="Traceability return reason..."
                              style={[styles.singleInput, { flex: 1 }]}
                            />
                          </View>
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Button
                              title="Confirm Return"
                              compact
                              onPress={() => handleReturnMaterial(alloc.id, firstLot.lotRecordId)}
                            />
                            <Button
                              title="Cancel"
                              compact
                              variant="secondary"
                              onPress={() => setOpenReturnAllocId(null)}
                            />
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
              ) : batch.lotsUsed.length === 0 ? (
                <Text style={styles.emptyLots}>
                  Lots will be allocated once batch enters production.
                </Text>
              ) : (
                batch.lotsUsed.map((lot, idx) => (
                  <View
                    key={`${lot.ingredient}-${lot.lotId}`}
                    style={[styles.lotRow, idx === batch.lotsUsed.length - 1 && styles.rowLast]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lotName}>{lot.ingredient}</Text>
                      <Text style={styles.lotId}>{lot.lotId}</Text>
                    </View>
                    <Text style={styles.lotQty}>{lot.quantityLabel}</Text>
                  </View>
                ))
              )}
            </View>

            {batch.materialReturns && batch.materialReturns.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Material Return Log</Text>
                <View style={styles.card}>
                  <FrostedBackdrop />
                  {batch.materialReturns.map((ret, idx) => (
                    <View
                      key={ret.id}
                      style={[
                        styles.valRow,
                        idx === batch.materialReturns!.length - 1 && styles.rowLast,
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={styles.valTitle}>
                          {ret.ingredientName} · +{formatQtyWithUnit(ret.returnedQty, ret.unit)} → {ret.lotCode}
                        </Text>
                        <Text style={styles.valDetail}>
                          {ret.reason} · {ret.returnedBy} ({formatDisplayDate(ret.returnedAt, timezone)})
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {tab === 'stages' && (
          <>
            <Text style={styles.sectionTitle}>Production Process Stages</Text>
            {!batch.stages || batch.stages.length === 0 ? (
              <View style={styles.card}>
                <FrostedBackdrop />
                <Text style={styles.emptyLots}>
                  No detailed stage schedule was attached to this legacy batch record.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {batch.stages.map((st) => {
                  const isEditing = editingStageId === st.id;
                  return (
                    <View key={st.id} style={styles.card}>
                      <FrostedBackdrop />
                      <View style={styles.rowBetween}>
                        <Text style={styles.lotName}>
                          {st.stageNumber}. {st.title}
                        </Text>
                        <StatusBadge
                          label={st.status}
                          tone={
                            st.status === 'Verified' || st.status === 'Completed'
                              ? 'green'
                              : st.status === 'In Progress'
                              ? 'blue'
                              : 'grey'
                          }
                        />
                      </View>
                      <Text style={styles.lotId}>
                        Operator: {st.assignedOperator}
                        {st.equipmentUsed ? ` · Equipment: ${st.equipmentUsed}` : ''}
                      </Text>
                      <Text style={styles.subMeta}>
                        Planned: {formatDisplayDate(st.plannedStartAt, timezone)} →{' '}
                        {formatDisplayDate(st.expectedCompletionAt, timezone)}
                      </Text>
                      {(st.actualStartAt || st.actualCompletionAt) && (
                        <Text style={styles.actualMeta}>
                          Actual:{' '}
                          {st.actualStartAt ? formatDisplayDate(st.actualStartAt, timezone) : '—'} →{' '}
                          {st.actualCompletionAt
                            ? formatDisplayDate(st.actualCompletionAt, timezone)
                            : 'In progress'}
                        </Text>
                      )}
                      {(st.actualQuantityKg != null || st.rejectedQuantityKg != null || st.wastageQuantityKg != null) && (
                        <Text style={styles.subMeta}>
                          Processed: {st.actualQuantityKg ?? 0} kg · Rejected: {st.rejectedQuantityKg ?? 0} kg · Wastage:{' '}
                          {st.wastageQuantityKg ?? 0} kg
                        </Text>
                      )}
                      {st.observations ? (
                        <Text style={styles.kvLine}>Notes: {st.observations}</Text>
                      ) : null}
                      {st.photoUri ? (
                        <Text style={styles.verifiedText}>
                          Stage photo attached ({st.photoUri.slice(0, 38)}...)
                        </Text>
                      ) : null}
                      {st.supervisorVerified && (
                        <Text style={styles.verifiedText}>
                          Verified by {st.verifiedBy} ({formatDisplayDate(st.verifiedAt, timezone)})
                        </Text>
                      )}

                      {!isLocked && (
                        <View style={styles.stageActionRow}>
                          {st.status === 'Not Started' && (
                            <Button
                              title="Start stage"
                              compact
                              variant="secondary"
                              onPress={() =>
                                updateBatchStageExecution(
                                  batch.id,
                                  st.id,
                                  { status: 'In Progress' },
                                  actorName
                                )
                              }
                            />
                          )}
                          {(st.status === 'In Progress' || st.status === 'Not Started') && (
                            <Button
                              title="Complete"
                              compact
                              onPress={() =>
                                updateBatchStageExecution(
                                  batch.id,
                                  st.id,
                                  { status: 'Completed' },
                                  actorName
                                )
                              }
                            />
                          )}
                          <Button
                            title={isEditing ? 'Close details' : 'Log qty / notes'}
                            compact
                            variant="secondary"
                            onPress={() =>
                              isEditing ? setEditingStageId(null) : openStageEditor(st)
                            }
                          />
                          {!st.supervisorVerified && st.status !== 'Not Started' && (
                            <Button
                              title="Supervisor verify"
                              compact
                              variant="secondary"
                              onPress={() => {
                                const res = recordStageSupervisorVerification(batch.id, st.id, actorName);
                                if (!res.ok) setStageError(res.error || 'Supervisor verification denied.');
                              }}
                            />
                          )}
                        </View>
                      )}

                      {isEditing && (
                        <View style={styles.inlineEditor}>
                          <Text style={styles.editorHeading}>Stage Execution Metrics</Text>
                          {stageError && <Text style={styles.errInline}>{stageError}</Text>}
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.fieldLabel}>Processed (kg)</Text>
                              <TextInput
                                value={stageQtyStr}
                                onChangeText={setStageQtyStr}
                                keyboardType="numeric"
                                style={styles.singleInput}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.fieldLabel}>Rejected (kg)</Text>
                              <TextInput
                                value={stageRejectedStr}
                                onChangeText={setStageRejectedStr}
                                keyboardType="numeric"
                                style={styles.singleInput}
                              />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.fieldLabel}>Wastage (kg)</Text>
                              <TextInput
                                value={stageWastageStr}
                                onChangeText={setStageWastageStr}
                                keyboardType="numeric"
                                style={styles.singleInput}
                              />
                            </View>
                          </View>
                          <Text style={styles.fieldLabel}>Equipment / Vessel Used</Text>
                          <TextInput
                            value={stageEquipment}
                            onChangeText={setStageEquipment}
                            placeholder="Vessel or line code..."
                            style={styles.singleInput}
                          />
                          <Text style={styles.fieldLabel}>Process Observations</Text>
                          <TextInput
                            value={stageObs}
                            onChangeText={setStageObs}
                            placeholder="Cut uniformity, aroma, brine mixing notes..."
                            multiline
                            style={styles.input}
                          />
                          <Pressable
                            onPress={() => setStagePhotoAttached((v) => !v)}
                            style={styles.checkRow}
                          >
                            <Ionicons
                              name={stagePhotoAttached ? 'checkbox' : 'square-outline'}
                              size={18}
                              color={Burgundy.goldLight}
                            />
                            <Text style={styles.kvLine}>Attach optional stage inspection photo</Text>
                          </Pressable>
                          <Button
                            title="Save Stage Record"
                            fullWidth
                            onPress={() => handleSaveStageDetails(st)}
                          />
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}

        {tab === 'curing' && (
          <>
            <Text style={styles.sectionTitle}>Fermentation / Curing Timeline</Text>
            {!batch.curing ? (
              <View style={styles.card}>
                <FrostedBackdrop />
                <Text style={styles.emptyLots}>
                  No curing configuration recorded for this batch.
                </Text>
              </View>
            ) : !batch.curing.curingRequired ? (
              <View style={styles.card}>
                <FrostedBackdrop />
                <View style={styles.rowBetween}>
                  <Text style={styles.lotName}>Curing Status</Text>
                  <StatusBadge label="Not Applicable" tone="grey" />
                </View>
                <Text style={styles.lotId}>
                  Curing is not required for this pickle formulation.
                </Text>
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                <View style={styles.card}>
                  <FrostedBackdrop />
                  <View style={styles.rowBetween}>
                    <Text style={styles.lotName}>{batch.curing.method}</Text>
                    <StatusBadge
                      label={curingMetrics?.derivedStatus ?? batch.curing.status}
                      tone={
                        curingMetrics?.derivedStatus === 'Completed'
                          ? 'green'
                          : curingMetrics?.derivedStatus === 'Extended' ||
                            curingMetrics?.derivedStatus === 'Quality Review Required'
                          ? 'amber'
                          : 'blue'
                      }
                    />
                  </View>
                  <Text style={styles.lotId}>Vessel: {batch.curing.vesselId}</Text>

                  <View style={styles.curingGrid}>
                    <View style={styles.curingStat}>
                      <Text style={styles.statLbl}>Current Day</Text>
                      <Text style={styles.statVal}>
                        {curingMetrics?.currentDay ?? 0} / {curingMetrics?.totalDays ?? 0}
                      </Text>
                    </View>
                    <View style={styles.curingStat}>
                      <Text style={styles.statLbl}>Days Remaining</Text>
                      <Text style={styles.statVal}>{curingMetrics?.daysRemaining ?? 0} d</Text>
                    </View>
                    <View style={styles.curingStat}>
                      <Text style={styles.statLbl}>Next Inspection</Text>
                      <Text style={styles.statVal}>
                        {curingMetrics?.nextInspectionDate ?? 'Done'}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.kvLine}>
                    Start: {formatDisplayDate(batch.curing.startDateTime, timezone)}
                  </Text>
                  <Text style={styles.kvLine}>
                    Original Expected Completion: {batch.curing.expectedCompletionDate} (
                    {batch.curing.expectedDurationDays} days)
                  </Text>
                  {batch.curing.revisedCompletionDate && (
                    <Text style={styles.devText}>
                      Revised Completion: {batch.curing.revisedCompletionDate} — Reason:{' '}
                      {batch.curing.extensionReason} (by {batch.curing.extendedBy})
                    </Text>
                  )}
                  <Text style={styles.kvLine}>
                    Actual Completion:{' '}
                    {batch.curing.actualCompletionDate
                      ? formatDisplayDate(batch.curing.actualCompletionDate, timezone)
                      : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Final Curing Approval:{' '}
                    {batch.curing.finalApprovalDate
                      ? `${formatDisplayDate(batch.curing.finalApprovalDate, timezone)} (${batch.curing.approvedBy})`
                      : 'Awaiting authorised QA sign-off'}
                  </Text>
                  <Text style={styles.subMeta}>
                    Planned inspections: {batch.curing.plannedInspectionDates.join(', ') || 'None'}
                  </Text>
                  <Text style={styles.subMeta}>
                    Actual inspections:{' '}
                    {batch.curing.actualInspectionDates.join(', ') || 'None recorded yet'}
                  </Text>
                  <Text style={styles.curingPolicyNote}>
                    Policy: Reaching expected curing completion date NEVER auto-approves this batch for sale.
                  </Text>
                </View>

                {!isLocked && (
                  <View style={styles.card}>
                    <FrostedBackdrop />
                    <Text style={styles.reviewHeading}>Curing Observations & Inspections</Text>
                    {curingError && <Text style={styles.errInline}>{curingError}</Text>}

                    <TextInput
                      value={curingObsText}
                      onChangeText={setCuringObsText}
                      placeholder="Log tank curing observation (oil separation, pH, brine aroma)..."
                      style={styles.singleInput}
                    />
                    <Pressable
                      onPress={() => setCuringObsPhoto((v) => !v)}
                      style={styles.checkRow}
                    >
                      <Ionicons
                        name={curingObsPhoto ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={Burgundy.goldLight}
                      />
                      <Text style={styles.kvLine}>Attach curing vessel photograph</Text>
                    </Pressable>
                    <Button
                      title="Save curing observation"
                      variant="secondary"
                      fullWidth
                      onPress={() => {
                        if (!curingObsText.trim()) {
                          setCuringError('Enter a curing observation before saving.');
                          return;
                        }
                        setCuringError(null);
                        addCuringObservation(
                          batch.id,
                          curingObsText.trim(),
                          curingObsPhoto ? SAMPLE_PLANT_PHOTOS[0] : undefined
                        );
                        setCuringObsText('');
                        setCuringObsPhoto(false);
                      }}
                    />

                    <View style={styles.divider} />
                    <TextInput
                      value={inspectionNote}
                      onChangeText={setInspectionNote}
                      placeholder="Inspection observations..."
                      style={styles.singleInput}
                    />
                    <Button
                      title="Record curing inspection today"
                      variant="secondary"
                      fullWidth
                      onPress={() =>
                        recordCuringInspection(
                          batch.id,
                          getTodayIsoDate(),
                          inspectionNote,
                          actorName,
                          curingObsPhoto ? SAMPLE_PLANT_PHOTOS[0] : undefined
                        )
                      }
                    />

                    {batch.curing.status !== 'Completed' && (
                      <>
                        <View style={styles.divider} />
                        <Text style={styles.lotName}>Extend curing duration (Supervisor / QA)</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TextInput
                            value={extDaysStr}
                            onChangeText={setExtDaysStr}
                            keyboardType="numeric"
                            placeholder="Days"
                            style={[styles.singleInput, { width: 78 }]}
                          />
                          <TextInput
                            value={extReason}
                            onChangeText={setExtReason}
                            placeholder="Reason for curing extension..."
                            style={[styles.singleInput, { flex: 1 }]}
                          />
                        </View>
                        <Button
                          title="Extend curing with reason"
                          variant="secondary"
                          fullWidth
                          onPress={handleExtendCuring}
                        />
                      </>
                    )}

                    {(!batch.curing.actualCompletionDate || !batch.curing.finalApprovalDate) && (
                      <>
                        <View style={styles.divider} />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          {!batch.curing.actualCompletionDate && (
                            <Button
                              title="Mark Completed (QA Due)"
                              variant="secondary"
                              compact
                              style={{ flex: 1 }}
                              onPress={() => {
                                const res = completeBatchCuring(batch.id, false, actorName);
                                if (!res.ok) setCuringError(res.error || 'Action denied.');
                              }}
                            />
                          )}
                          <Button
                            title="Final QA Approve"
                            compact
                            style={{ flex: 1 }}
                            onPress={() => {
                              const res = completeBatchCuring(batch.id, true, actorName);
                              if (!res.ok) setCuringError(res.error || 'QA Inspector/Supervisor required.');
                            }}
                          />
                        </View>
                      </>
                    )}
                  </View>
                )}

                {batch.curing.observationLogs && batch.curing.observationLogs.length > 0 && (
                  <View style={styles.card}>
                    <FrostedBackdrop />
                    <Text style={styles.reviewHeading}>Curing Observation & Extension History</Text>
                    {batch.curing.observationLogs.map((log, idx) => (
                      <View
                        key={log.id}
                        style={[
                          styles.valRow,
                          idx === batch.curing!.observationLogs!.length - 1 && styles.rowLast,
                        ]}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.valTitle}>{log.eventKind}</Text>
                            <Text style={styles.valDetail}>
                              {formatDisplayDate(log.recordedAt, timezone)}
                            </Text>
                          </View>
                          <Text style={styles.kvLine}>{log.observation}</Text>
                          <Text style={styles.subMeta}>
                            {log.observerName}
                            {log.photoUri ? ' · Photo attached' : ''}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
          </>
        )}

        {tab === 'quality' && (
          <>
            <Text style={styles.sectionTitle}>Quality Control Plan (Phase 2)</Text>
            <View style={styles.card}>
              <FrostedBackdrop />
              {!batch.qualityPlan || batch.qualityPlan.length === 0 ? (
                <Text style={styles.emptyLots}>No custom quality checklist attached.</Text>
              ) : (
                batch.qualityPlan
                  .filter((q) => q.applicable)
                  .map((qc, idx, arr) => {
                    const isEditing = editingQcId === qc.id;
                    return (
                      <View
                        key={qc.id}
                        style={[styles.qcRow, idx === arr.length - 1 && styles.rowLast]}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={[styles.lotName, { flex: 1 }]}>{qc.name}</Text>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <StatusBadge
                              label={qc.status}
                              tone={
                                qc.status === 'Pass'
                                  ? 'green'
                                  : qc.status === 'Fail'
                                  ? 'red'
                                  : qc.status === 'Warning'
                                  ? 'amber'
                                  : 'grey'
                              }
                            />
                            {qc.approvalStatus && qc.approvalStatus !== 'Pending' && (
                              <StatusBadge
                                label={qc.approvalStatus}
                                tone={
                                  qc.approvalStatus === 'Approved'
                                    ? 'green'
                                    : qc.approvalStatus === 'Rejected'
                                    ? 'red'
                                    : 'amber'
                                }
                              />
                            )}
                          </View>
                        </View>
                        <Text style={styles.subMeta}>
                          Expected: {qc.expectedCriteria || qc.acceptanceCriteria}
                        </Text>
                        {qc.actualResult ? (
                          <Text style={styles.kvLine}>Actual: {qc.actualResult}</Text>
                        ) : null}
                        {qc.correctiveAction ? (
                          <Text style={styles.devText}>
                            Corrective Action: {qc.correctiveAction}
                            {qc.reinspectionResult ? ` · Reinspection: ${qc.reinspectionResult}` : ''}
                          </Text>
                        ) : null}
                        {qc.checkedBy && (
                          <Text style={styles.subMeta}>
                            Inspector: {qc.checkedBy} ({formatDisplayDate(qc.checkedAt, timezone)})
                            {qc.evidenceUri ? ' · Evidence attached' : ''}
                          </Text>
                        )}

                        {!isLocked && (
                          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                            <Button
                              title={isEditing ? 'Close QC form' : 'Evaluate / Inspect'}
                              compact
                              variant="secondary"
                              onPress={() =>
                                isEditing ? setEditingQcId(null) : openQcEditor(qc)
                              }
                            />
                          </View>
                        )}

                        {isEditing && (
                          <View style={styles.inlineEditor}>
                            {qcError && <Text style={styles.errInline}>{qcError}</Text>}
                            <Text style={styles.fieldLabel}>Expected Acceptance Criteria</Text>
                            <TextInput
                              value={qcExpected}
                              onChangeText={setQcExpected}
                              style={styles.singleInput}
                            />
                            <Text style={styles.fieldLabel}>Actual Inspection Result</Text>
                            <TextInput
                              value={qcActual}
                              onChangeText={setQcActual}
                              placeholder="Measured reading or sensory finding..."
                              style={styles.singleInput}
                            />
                            <Text style={styles.fieldLabel}>Inspection Outcome</Text>
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              {(['Pass', 'Warning', 'Fail'] as const).map((opt) => (
                                <Pressable
                                  key={opt}
                                  onPress={() => {
                                    setQcStatus(opt);
                                    if (opt === 'Fail') setQcApproval('Reinspection Requested');
                                    else if (opt === 'Pass') setQcApproval('Approved');
                                  }}
                                  style={[
                                    styles.choicePill,
                                    qcStatus === opt && styles.choicePillActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.choiceText,
                                      qcStatus === opt && styles.choiceTextActive,
                                    ]}
                                  >
                                    {opt}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>

                            {(qcStatus === 'Fail' || qcStatus === 'Warning' || qcCorrective.length > 0) && (
                              <>
                                <Text style={styles.fieldLabel}>Corrective Action Taken</Text>
                                <TextInput
                                  value={qcCorrective}
                                  onChangeText={setQcCorrective}
                                  placeholder="Required before re-approving failed check..."
                                  style={styles.singleInput}
                                />
                                <Text style={styles.fieldLabel}>Reinspection Result</Text>
                                <TextInput
                                  value={qcReinspection}
                                  onChangeText={setQcReinspection}
                                  placeholder="e.g., Passed reinspection after rework"
                                  style={styles.singleInput}
                                />
                              </>
                            )}

                            <Text style={styles.fieldLabel}>QA Approval Decision (QA Inspector / Supervisor)</Text>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                              {(
                                ['Pending', 'Approved', 'Reinspection Requested', 'Rejected'] as const
                              ).map((ap) => (
                                <Pressable
                                  key={ap}
                                  onPress={() => setQcApproval(ap)}
                                  style={[
                                    styles.choicePill,
                                    qcApproval === ap && styles.choicePillActive,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.choiceText,
                                      qcApproval === ap && styles.choiceTextActive,
                                    ]}
                                  >
                                    {ap}
                                  </Text>
                                </Pressable>
                              ))}
                            </View>

                            <Text style={styles.fieldLabel}>Observations</Text>
                            <TextInput
                              value={qcNotes}
                              onChangeText={setQcNotes}
                              placeholder="Additional QC notes..."
                              style={styles.singleInput}
                            />

                            <Pressable
                              onPress={() => setQcEvidence((v) => !v)}
                              style={styles.checkRow}
                            >
                              <Ionicons
                                name={qcEvidence ? 'checkbox' : 'square-outline'}
                                size={18}
                                color={Burgundy.goldLight}
                              />
                              <Text style={styles.kvLine}>Attach supporting QA evidence photo</Text>
                            </Pressable>

                            <Button
                              title="Save QC Evaluation"
                              fullWidth
                              onPress={() => handleSaveQc(qc)}
                            />
                          </View>
                        )}
                      </View>
                    );
                  })
              )}
            </View>

            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Multi-Size Packaging Execution</Text>
              {!isLocked && (
                <Button
                  title={showPkgForm ? 'Close' : '+ Add Size Line'}
                  compact
                  variant="secondary"
                  onPress={() => (showPkgForm ? setShowPkgForm(false) : openNewPackagingLineForm())}
                />
              )}
            </View>

            <View style={styles.card}>
              <FrostedBackdrop />
              {batch.packagingPlan && (
                <View style={styles.datesSummaryBox}>
                  <Text style={styles.kvLine}>
                    Container: {batch.packagingPlan.packagingType} · {batch.packagingPlan.jarMaterial}
                  </Text>
                  <Text style={styles.kvLine}>
                    Storage: {batch.packagingPlan.storageInstructions}
                  </Text>
                  <Text style={styles.kvLine}>
                    Recipe Shelf Life: <Text style={styles.kvStrong}>{recipe?.shelfLifeLabel || 'Per recipe SOP'}</Text>
                  </Text>
                  <Text style={styles.kvLine}>
                    Derived Mfg Date:{' '}
                    <Text style={styles.kvStrong}>
                      {derivedDates.manufacturingDate ? formatDisplayDate(derivedDates.manufacturingDate) : 'Pending completion'}
                    </Text>{' '}
                    · Expiry:{' '}
                    <Text style={styles.kvStrong}>
                      {derivedDates.expiryDate ? formatDisplayDate(derivedDates.expiryDate) : 'Pending completion'}
                    </Text>
                  </Text>
                </View>
              )}

              {showPkgForm && (
                <View style={styles.inlineEditor}>
                  <Text style={styles.editorHeading}>Packaging Line Entry</Text>
                  {pkgError && <Text style={styles.errInline}>{pkgError}</Text>}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {['250 g', '500 g', '1 kg'].map((sz) => (
                      <Pressable
                        key={sz}
                        onPress={() => setPkgJarSize(sz)}
                        style={[styles.choicePill, pkgJarSize === sz && styles.choicePillActive]}
                      >
                        <Text style={[styles.choiceText, pkgJarSize === sz && styles.choiceTextActive]}>
                          {sz}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Jar Size</Text>
                      <TextInput value={pkgJarSize} onChangeText={setPkgJarSize} style={styles.singleInput} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Jars Filled</Text>
                      <TextInput value={pkgJarsFilled} onChangeText={setPkgJarsFilled} keyboardType="numeric" style={styles.singleInput} />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Accepted Jars</Text>
                      <TextInput value={pkgAcceptedJars} onChangeText={setPkgAcceptedJars} keyboardType="numeric" style={styles.singleInput} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Rejected Jars</Text>
                      <TextInput value={pkgRejectedJars} onChangeText={setPkgRejectedJars} keyboardType="numeric" style={styles.singleInput} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Wastage (kg)</Text>
                      <TextInput value={pkgWastageKg} onChangeText={setPkgWastageKg} keyboardType="numeric" style={styles.singleInput} />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Material Lot</Text>
                      <TextInput value={pkgMaterialLot} onChangeText={setPkgMaterialLot} style={styles.singleInput} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Label Version</Text>
                      <TextInput value={pkgLabelVer} onChangeText={setPkgLabelVer} style={styles.singleInput} />
                    </View>
                  </View>
                  <Text style={styles.fieldLabel}>Printed Batch Code</Text>
                  <TextInput value={pkgBatchCode} onChangeText={setPkgBatchCode} style={styles.singleInput} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Filling Date (YYYY-MM-DD)</Text>
                      <TextInput value={pkgFillingDate} onChangeText={setPkgFillingDate} style={styles.singleInput} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Completion Date (YYYY-MM-DD)</Text>
                      <TextInput value={pkgCompletionDate} onChangeText={setPkgCompletionDate} style={styles.singleInput} />
                    </View>
                  </View>
                  <Button title="Save Packaging Line" fullWidth onPress={handleSavePackagingLine} />
                </View>
              )}

              {!batch.packagingLines || batch.packagingLines.length === 0 ? (
                <Text style={styles.emptyLots}>
                  No packaging lines recorded yet. Add one or more jar size lines above.
                </Text>
              ) : (
                batch.packagingLines.map((line, idx) => (
                  <View
                    key={line.id}
                    style={[
                      styles.qcRow,
                      idx === batch.packagingLines!.length - 1 && styles.rowLast,
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.lotName}>
                        {line.jarSize} · {line.acceptedJars} accepted / {line.jarsFilled} filled
                      </Text>
                      <StatusBadge
                        label={line.finalInspectionPassed ? 'PKG APPROVED' : 'PENDING PKG QA'}
                        tone={line.finalInspectionPassed ? 'green' : 'amber'}
                      />
                    </View>
                    <Text style={styles.subMeta}>
                      Batch Code {line.batchCode} · Material Lot {line.materialLot} · Label {line.labelVersion}
                    </Text>
                    <Text style={styles.subMeta}>
                      Rejected {line.rejectedJars} jars · Wastage {line.packagingWastageKg} kg · Net{' '}
                      {Math.round((line.acceptedJars * line.jarGrams) / 10) / 100} kg
                    </Text>
                    <Text style={styles.subMeta}>
                      Filling: {line.fillingDate || '—'} · Completion: {line.packagingCompletionDate || 'Pending'}
                      {line.inspectorName ? ` · Inspector: ${line.inspectorName}` : ''}
                    </Text>
                    {!isLocked && (
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                        <Button
                          title="Pass Final Inspection"
                          compact
                          variant={line.finalInspectionPassed ? 'secondary' : 'primary'}
                          onPress={() => {
                            const res = completeBatchPackagingLine(batch.id, line.id, true);
                            if (!res.ok) setPkgError(res.error || 'QA Inspector/Supervisor required.');
                          }}
                        />
                        <Button
                          title="Fail"
                          compact
                          variant="danger"
                          onPress={() => completeBatchPackagingLine(batch.id, line.id, false)}
                        />
                      </View>
                    )}
                  </View>
                ))
              )}
              {pkgError && !showPkgForm && <Text style={styles.errInline}>{pkgError}</Text>}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Button
                title="Reconciliation"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() =>
                  router.push(`/manufacturer/production/batches/${batch.id}/reconciliation` as never)
                }
              />
              <Button
                title="Final Batch Release"
                style={{ flex: 1 }}
                onPress={() =>
                  router.push(`/manufacturer/production/batches/${batch.id}/release` as never)
                }
              />
            </View>
          </>
        )}

        {tab === 'dates' && (
          <>
            <Text style={styles.sectionTitle}>Lifecycle Dates ({timezone})</Text>
            <View style={styles.card}>
              <FrostedBackdrop />
              {batch.dates && (
                <View style={styles.datesSummaryBox}>
                  <Text style={styles.kvLine}>
                    Created: {formatDisplayDate(batch.dates.createdAt, timezone)}
                  </Text>
                  <Text style={styles.kvLine}>
                    Planned Start: {batch.dates.plannedStartDate} · Actual Start:{' '}
                    {batch.dates.actualStartDate
                      ? formatDisplayDate(batch.dates.actualStartDate, timezone)
                      : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Expected Completion: {batch.dates.expectedCompletionDate} · Actual Completion:{' '}
                    {batch.dates.actualCompletionDate
                      ? formatDisplayDate(batch.dates.actualCompletionDate, timezone)
                      : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Curing Completion:{' '}
                    {batch.curing?.actualCompletionDate
                      ? formatDisplayDate(batch.curing.actualCompletionDate, timezone)
                      : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Final QA Approval:{' '}
                    {batch.dates.finalQualityApprovalDate
                      ? formatDisplayDate(batch.dates.finalQualityApprovalDate, timezone)
                      : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Packaging Date:{' '}
                    {derivedDates.packagingDate ? formatDisplayDate(derivedDates.packagingDate) : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Manufacturing Date:{' '}
                    {derivedDates.manufacturingDate ? formatDisplayDate(derivedDates.manufacturingDate) : 'Pending'} ·{' '}
                    Expiry Date:{' '}
                    {derivedDates.expiryDate ? formatDisplayDate(derivedDates.expiryDate) : 'Pending'}
                  </Text>
                  <Text style={styles.kvLine}>
                    Batch Release:{' '}
                    {batch.releasedAt ? formatDisplayDate(batch.releasedAt, timezone) : 'Not released yet'}
                  </Text>
                </View>
              )}

              {batch.timelineEvents && batch.timelineEvents.length > 0 && (
                <>
                  <Text style={styles.reviewHeading}>Phase 2 Immutable Audit Trail</Text>
                  {batch.timelineEvents.map((evt, idx) => (
                    <View
                      key={evt.id}
                      style={[
                        styles.valRow,
                        idx === batch.timelineEvents!.length - 1 && styles.rowLast,
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.valTitle}>{evt.eventType}</Text>
                          <Text style={styles.valDetail}>
                            {formatDisplayDate(evt.recordedAt, timezone)}
                          </Text>
                        </View>
                        <Text style={styles.kvLine}>
                          {evt.previousValue ? `${evt.previousValue} → ` : ''}
                          {evt.newValue}
                        </Text>
                        <Text style={styles.subMeta}>
                          {evt.actorName} ({evt.actorRole}) · {evt.reason}
                        </Text>
                      </View>
                    </View>
                  ))}
                </>
              )}
            </View>

            <Text style={styles.sectionTitle}>Date Change History</Text>
            <View style={styles.card}>
              <FrostedBackdrop />
              {!batch.dateHistory || batch.dateHistory.length === 0 ? (
                <Text style={styles.emptyLots}>No recorded date changes yet.</Text>
              ) : (
                batch.dateHistory.map((dh, idx) => (
                  <View
                    key={dh.id}
                    style={[
                      styles.valRow,
                      idx === batch.dateHistory!.length - 1 && styles.rowLast,
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.valTitle}>{dh.eventLabel}</Text>
                        <StatusBadge
                          label={dh.dateKind.toUpperCase()}
                          tone={
                            dh.dateKind === 'actual'
                              ? 'green'
                              : dh.dateKind === 'extended'
                              ? 'amber'
                              : 'blue'
                          }
                        />
                      </View>
                      <Text style={styles.valDetail}>
                        {formatDisplayDate(dh.recordedAt, timezone)} · {dh.actorName} ({dh.domain})
                      </Text>
                      {dh.note ? <Text style={styles.subMeta}>{dh.note}</Text> : null}
                    </View>
                  </View>
                ))
              )}
            </View>

            {batch.statusHistory && batch.statusHistory.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Batch Status History</Text>
                <View style={styles.card}>
                  <FrostedBackdrop />
                  {batch.statusHistory.map((sh, idx) => (
                    <View
                      key={sh.id}
                      style={[
                        styles.valRow,
                        idx === batch.statusHistory!.length - 1 && styles.rowLast,
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.valTitle}>
                          {sh.fromStatus ? `${sh.fromStatus} → ` : ''}
                          {sh.toStatus}
                        </Text>
                        <Text style={styles.valDetail}>
                          {formatDisplayDate(sh.createdAt, timezone)} · {sh.changedBy}
                        </Text>
                        <Text style={styles.subMeta}>{sh.reason}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {/* Release Gate & QA Hold Footer */}
        <View style={styles.reviewCard}>
          <FrostedBackdrop variant="elevated" intensity={30} />
          <Text style={styles.reviewHeading}>
            {batch.releasedAt ? 'Batch Release & Shop Sync' : 'Batch Release Validation Gate'}
          </Text>
          <Text style={styles.reviewSub}>
            {batch.releasedAt
              ? `Released by ${batch.releasedBy} on ${formatDisplayDate(batch.releasedAt, timezone)}. Manage Customer Shop publication or hold/recall on the Release screen.`
              : `${readiness.checksPassed} of ${readiness.checksTotal} release gates satisfied. Only an active QA Inspector or Supervisor can approve release.`}
          </Text>
          <View style={styles.btnStack}>
            <Button
              title={batch.releasedAt ? 'Open Release & Shop Controls' : 'Open Reconciliation & Mass Balance'}
              variant={batch.releasedAt ? 'primary' : 'secondary'}
              fullWidth
              onPress={() =>
                router.push(
                  (batch.releasedAt
                    ? `/manufacturer/production/batches/${batch.id}/release`
                    : `/manufacturer/production/batches/${batch.id}/reconciliation`) as never
                )
              }
            />
            {!batch.releasedAt && (
              <Button
                title={`Open Final Batch Release Gate (${readiness.checksPassed}/${readiness.checksTotal})`}
                fullWidth
                leftIcon={
                  <Ionicons name="shield-checkmark-outline" size={18} color={Burgundy.creamBtnText} />
                }
                onPress={() =>
                  router.push(`/manufacturer/production/batches/${batch.id}/release` as never)
                }
              />
            )}
            {!isLocked && batch.status !== 'BLOCKED' && (
              <>
                <TextInput
                  value={holdNote}
                  onChangeText={setHoldNote}
                  placeholder="Enter QA hold reason if blocking..."
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.singleInput}
                />
                <Button
                  title="Place batch on QA hold"
                  variant="danger"
                  fullWidth
                  onPress={() => setBlockConfirm(true)}
                />
              </>
            )}
          </View>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={blockConfirm}
        title="Block batch from jar filling?"
        message={`Holding ${batch.id} prevents finished-goods release until QA clears the variance.`}
        confirmLabel="Hold batch"
        danger
        onConfirm={() => {
          updateBatchStatus(batch.id, 'BLOCKED', `Placed on QA hold: ${holdNote}`);
          setBlockConfirm(false);
        }}
        onCancel={() => setBlockConfirm(false)}
      />
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingBottom: 32 },
  heroCard: {
    marginTop: 14,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
    ...WebGlassStyle.elevated(24),
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream, marginTop: 4 },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.mintText },
  metaHighlight: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight, marginTop: 2 },
  progBlock: { marginTop: 12, gap: 6 },
  progHead: { flexDirection: 'row', justifyContent: 'space-between' },
  progLbl: { fontFamily: Fonts.sansMedium, fontSize: 11, color: Burgundy.creamSoft },
  progVal: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  track: { height: 7, borderRadius: 4, backgroundColor: Burgundy.creamSubtle, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: Burgundy.gold, borderRadius: 4 },
  heroActionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  heroBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    backgroundColor: Burgundy.glassDark,
  },
  heroBtnPrimary: {
    backgroundColor: Burgundy.creamBtnBg,
    borderColor: Burgundy.creamBtnBg,
  },
  heroBtnText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  heroBtnPrimaryText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamBtnText },
  staffCard: {
    marginTop: 12,
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 12,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(18),
  },
  staffTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
  staffSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  staffStrip: { gap: 8 },
  staffChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  staffChipActive: { borderColor: Burgundy.glassBorderStrong, backgroundColor: Burgundy.chilliRed },
  staffChipName: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.cream },
  staffChipNameActive: { color: Burgundy.cream },
  staffChipRole: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  roleWarn: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11,
    color: Burgundy.goldLight,
    backgroundColor: Burgundy.amberBg,
    padding: 8,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
  },
  tabStrip: { gap: 8, paddingVertical: 12 },
  tabPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(14),
  },
  tabPillActive: { borderColor: Burgundy.glassBorderStrong, backgroundColor: Burgundy.chilliRed },
  tabPillText: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.creamSoft },
  tabPillTextActive: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream, marginTop: 10, marginBottom: 8 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 14,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.card(20),
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  kvLine: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  kvStrong: { fontFamily: Fonts.sansBold, color: Burgundy.cream },
  valRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  rowLast: { borderBottomWidth: 0 },
  valTitle: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  valDetail: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  allocBlock: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
    gap: 4,
  },
  lotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
  },
  lotName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  lotId: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  subMeta: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  actualMeta: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.mintText },
  verifiedText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.mintText },
  devText: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  consumeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  smallInput: {
    width: 82,
    height: 36,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.sm,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 8,
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(12),
  },
  inlineEditor: {
    marginTop: 8,
    padding: 12,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    gap: 8,
  },
  editorHeading: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  fieldLabel: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  choicePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glass,
    ...WebGlassStyle.input(12),
  },
  choicePillActive: { borderColor: Burgundy.glassBorderStrong, backgroundColor: Burgundy.chilliRed },
  choiceText: { fontFamily: Fonts.sansSemiBold, fontSize: 11, color: Burgundy.creamSoft },
  choiceTextActive: { color: Burgundy.cream, fontFamily: Fonts.sansBold },
  lotQty: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
  emptyLots: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  stageActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  curingGrid: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  curingStat: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 9,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  statLbl: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  statVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight, marginTop: 2 },
  curingPolicyNote: {
    fontFamily: Fonts.sansSemiBold,
    fontSize: 11,
    color: Burgundy.goldLight,
    backgroundColor: Burgundy.amberBg,
    padding: 8,
    borderRadius: Radii.sm,
    marginTop: 4,
  },
  divider: { height: 1, backgroundColor: Burgundy.glassBorder, marginVertical: 6 },
  singleInput: {
    height: 40,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    paddingHorizontal: 10,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 12,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  errInline: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.redText },
  qcRow: {
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Burgundy.glassBorder,
    gap: 4,
  },
  datesSummaryBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    padding: 10,
    gap: 4,
    marginBottom: 4,
  },
  reviewCard: {
    marginTop: 18,
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.lg,
    padding: 15,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...WebGlassStyle.elevated(24),
  },
  reviewHeading: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  reviewSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 16 },
  input: {
    minHeight: 68,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    backgroundColor: Burgundy.glassInput,
    padding: 11,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Burgundy.cream,
    textAlignVertical: 'top',
    ...WebGlassStyle.input(14),
  },
  btnStack: { gap: 10 },
});
