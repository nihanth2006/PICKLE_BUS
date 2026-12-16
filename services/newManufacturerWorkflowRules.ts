export type WorkflowStepStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Pending Verification'
  | 'Blocked';

export type WorkflowStepNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface WorkflowStepState {
  stepNumber: WorkflowStepNumber;
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  route: string;
  illustrationKey:
    | 'supplier'
    | 'receiving'
    | 'raw_stock'
    | 'recipe'
    | 'production'
    | 'preservation'
    | 'quality'
    | 'explore';
  status: WorkflowStepStatus;
  progressPct: number;
  metricSummary: string;
  dependencyMet: boolean;
  blockerReason: string | null;
  actionLabel: string;
}

export interface ManufacturerWorkflowOverview {
  steps: WorkflowStepState[];
  currentStepNumber: WorkflowStepNumber;
  currentStep: WorkflowStepState;
  completedCount: number;
  overallProgressPct: number;
  metrics: {
    rawAvailableKg: number;
    rawReservedKg: number;
    rawLotsCount: number;
    pendingMaterialRequestsCount: number;
    openPurchaseOrdersCount: number;
    readyToReceiveCount: number;
    verifiedRecipesCount: number;
    activeProductionBatchesCount: number;
    completedProductionBatchesCount: number;
    preservingBatchesCount: number;
    awaitingQaBatchesCount: number;
    finishedSaleableJars: number;
    finishedSaleableKg: number;
    availableCatalogProductsCount: number;
    totalCatalogProductsCount: number;
    productionProgressPct: number;
  };
  source: 'supabase' | 'fallback';
}

export interface WorkflowDerivationInput {
  openRequirementsCount: number;
  acceptedRequirementsCount: number;
  totalPurchaseOrdersCount: number;
  awaitingReceivingCount: number;
  receivedOrdersCount: number;
  rawAvailableKg: number;
  rawReservedKg: number;
  rawTotalAcceptedKg: number;
  rawLotsCount: number;
  lowStockIngredientCount: number;
  verifiedBatchesCount: number;
  activeProductionBatchesCount: number;
  completedProductionBatchesCount: number;
  preservingBatchesCount: number;
  readyForQaCount: number;
  releasedBatchesCount: number;
  finishedSaleableJars: number;
  finishedSaleableKg: number;
  availableCatalogProductsCount: number;
  totalCatalogProductsCount: number;
  actualProductionOutputKg: number;
  plannedProductionKg: number;
}

export const WORKFLOW_STEP_DEFINITIONS: ReadonlyArray<{
  stepNumber: WorkflowStepNumber;
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  route: string;
  illustrationKey: WorkflowStepState['illustrationKey'];
}> = [
  {
    stepNumber: 1,
    id: 'supplier-request',
    title: 'Supplier Request',
    shortTitle: 'Supplier Request',
    description: 'Browse suppliers, compare prices & submit procurement enquiries.',
    route: '/manufacturer/newSupplierHub',
    illustrationKey: 'supplier',
  },
  {
    stepNumber: 2,
    id: 'material-receiving',
    title: 'Material Receiving',
    shortTitle: 'Material Receiving',
    description: 'Inspect deliveries against Purchase Orders and record quantities.',
    route: '/manufacturer/newMaterialReceiving',
    illustrationKey: 'receiving',
  },
  {
    stepNumber: 3,
    id: 'raw-material-stock',
    title: 'Raw Material Stock',
    shortTitle: 'Raw Stock',
    description: 'Track usable raw material stock with transaction ledger traceability.',
    route: '/manufacturer/newRawMaterialInventory',
    illustrationKey: 'raw_stock',
  },
  {
    stepNumber: 4,
    id: 'select-pickle-recipe',
    title: 'Select Pickle Recipe',
    shortTitle: 'Select Recipe',
    description: 'Choose from 56 approved recipes and verify ingredient availability.',
    route: '/manufacturer/newRecipeManagement',
    illustrationKey: 'recipe',
  },
  {
    stepNumber: 5,
    id: 'production-verification',
    title: 'Production & Verification',
    shortTitle: 'Production',
    description: 'Run pre-production verification, reserve stock and record output.',
    route: '/manufacturer/newProductionManagement',
    illustrationKey: 'production',
  },
  {
    stepNumber: 6,
    id: 'preservation-maturation',
    title: 'Preservation & Maturation',
    shortTitle: 'Preservation',
    description: 'Preserve batches in traditional oil seal maturation vats.',
    route: '/manufacturer/newPreservationManagement',
    illustrationKey: 'preservation',
  },
  {
    stepNumber: 7,
    id: 'quality-finished-stock',
    title: 'Quality Check & Finished Stock',
    shortTitle: 'Quality & Stock',
    description: 'Perform quality inspection, record approved quantities and release via FIFO.',
    route: '/manufacturer/newQualityFinishedStock',
    illustrationKey: 'quality',
  },
  {
    stepNumber: 8,
    id: 'customer-explore-stock',
    title: 'Customer Explore Stock Update',
    shortTitle: 'Explore Sync',
    description: 'Finished quality-approved stock automatically syncs with the customer Explore catalog.',
    route: '/manufacturer/newCustomerExploreStock',
    illustrationKey: 'explore',
  },
];

/**
 * Pure, deterministic derivation of the 8-Step Manufacturer Workflow status,
 * progress percentages, dependency checks, and current active step.
 */
export function computeManufacturerWorkflowState(
  input: WorkflowDerivationInput,
  source: 'supabase' | 'fallback' = 'supabase'
): ManufacturerWorkflowOverview {
  const pendingReqTotal = input.openRequirementsCount;
  const totalPoAndAccepted = input.totalPurchaseOrdersCount + input.acceptedRequirementsCount;

  // Step 1: Supplier Request
  let s1Status: WorkflowStepStatus = 'Not Started';
  let s1Progress = 0;
  let s1Metric = 'No active supplier requests';
  if (input.totalPurchaseOrdersCount > 0 || input.acceptedRequirementsCount > 0) {
    s1Status = pendingReqTotal > 0 ? 'In Progress' : 'Completed';
    s1Progress = pendingReqTotal > 0 ? 85 : 100;
    s1Metric = `${input.totalPurchaseOrdersCount} POs · ${pendingReqTotal} pending`;
  } else if (pendingReqTotal > 0) {
    s1Status = 'Pending Verification';
    s1Progress = 60;
    s1Metric = `${pendingReqTotal} awaiting supplier confirmation`;
  }

  // Step 2: Material Receiving
  const s2DependencyMet = totalPoAndAccepted > 0 || input.receivedOrdersCount > 0;
  let s2Status: WorkflowStepStatus = 'Not Started';
  let s2Progress = 0;
  let s2Metric = 'Awaiting first PO delivery';
  let s2Blocker: string | null = null;

  if (!s2DependencyMet) {
    s2Status = 'Blocked';
    s2Progress = 0;
    s2Blocker = 'Submit and confirm a Supplier Request or Purchase Order in Step 1 first.';
    s2Metric = 'Blocked · Needs Step 1 PO';
  } else if (input.awaitingReceivingCount > 0) {
    s2Status = input.receivedOrdersCount > 0 ? 'In Progress' : 'Pending Verification';
    s2Progress = input.receivedOrdersCount > 0 ? 65 : 45;
    s2Metric = `${input.awaitingReceivingCount} delivery pending QA receipt`;
  } else if (input.receivedOrdersCount > 0) {
    s2Status = 'Completed';
    s2Progress = 100;
    s2Metric = `${input.receivedOrdersCount} shipment(s) received`;
  } else {
    s2Status = 'In Progress';
    s2Progress = 30;
    s2Metric = 'PO confirmed · awaiting dispatch';
  }

  // Step 3: Raw Material Stock
  const s3DependencyMet = input.rawTotalAcceptedKg > 0 || input.rawLotsCount > 0 || input.receivedOrdersCount > 0;
  let s3Status: WorkflowStepStatus = 'Not Started';
  let s3Progress = 0;
  let s3Metric = '0 kg usable stock';
  let s3Blocker: string | null = null;

  if (!s3DependencyMet) {
    s3Status = 'Blocked';
    s3Progress = 0;
    s3Blocker = 'Receive and accept raw materials in Step 2 to populate usable dry store stock.';
    s3Metric = 'Blocked · Receive stock in Step 2';
  } else if (input.rawAvailableKg > 0) {
    s3Status = input.lowStockIngredientCount > 0 ? 'In Progress' : 'Completed';
    s3Progress = input.lowStockIngredientCount > 0 ? 85 : 100;
    s3Metric = `${input.rawAvailableKg.toFixed(1)} kg available · ${input.rawLotsCount} lot(s)`;
  } else {
    s3Status = 'Blocked';
    s3Progress = 25;
    s3Blocker = 'Available stock depleted (0 kg). Replenish in Steps 1–2 before starting new batches.';
    s3Metric = '0 kg available · Replenish needed';
  }

  // Step 4: Select Pickle Recipe & Verify
  const hasAnyProductionOrVerification =
    input.verifiedBatchesCount > 0 ||
    input.activeProductionBatchesCount > 0 ||
    input.completedProductionBatchesCount > 0 ||
    input.preservingBatchesCount > 0 ||
    input.releasedBatchesCount > 0;
  const s4DependencyMet = input.rawAvailableKg > 0 || hasAnyProductionOrVerification;
  let s4Status: WorkflowStepStatus = 'Not Started';
  let s4Progress = 0;
  let s4Metric = '56 approved master recipes';
  let s4Blocker: string | null = null;

  if (input.verifiedBatchesCount > 0 || hasAnyProductionOrVerification) {
    s4Status = 'Completed';
    s4Progress = 100;
    s4Metric =
      input.verifiedBatchesCount > 0
        ? `${input.verifiedBatchesCount} recipe verification(s) logged`
        : '56 recipes active · production started';
  } else if (input.rawAvailableKg > 0) {
    s4Status = 'Pending Verification';
    s4Progress = 55;
    s4Metric = 'Stock ready · complete batch recipe verification';
  } else {
    s4Status = 'Not Started';
    s4Progress = 20;
    s4Metric = '56 recipes available · raw stock 0 kg';
  }

  // Step 5: Production & Verification
  const totalBatchesCreated =
    input.activeProductionBatchesCount +
    input.completedProductionBatchesCount +
    input.preservingBatchesCount +
    input.readyForQaCount +
    input.releasedBatchesCount;
  const s5DependencyMet =
    (input.rawAvailableKg > 0 && input.verifiedBatchesCount > 0) || totalBatchesCreated > 0;
  let s5Status: WorkflowStepStatus = 'Not Started';
  let s5Progress = 0;
  let s5Metric = 'No production batches started';
  let s5Blocker: string | null = null;

  if (input.activeProductionBatchesCount > 0) {
    s5Status = 'In Progress';
    s5Progress = 65;
    s5Metric = `${input.activeProductionBatchesCount} active batch(es) in kitchen`;
  } else if (
    input.completedProductionBatchesCount > 0 ||
    input.preservingBatchesCount > 0 ||
    input.readyForQaCount > 0 ||
    input.releasedBatchesCount > 0
  ) {
    s5Status = 'Completed';
    s5Progress = 100;
    s5Metric = `${input.completedProductionBatchesCount + input.preservingBatchesCount + input.readyForQaCount + input.releasedBatchesCount} batch(es) completed`;
  } else if (input.rawAvailableKg <= 0) {
    s5Status = 'Blocked';
    s5Progress = 0;
    s5Blocker = 'Raw material stock (Step 3) and batch recipe verification (Step 4) must be completed before starting production.';
    s5Metric = 'Blocked · Needs stock & recipe verification';
  } else if (input.verifiedBatchesCount === 0) {
    s5Status = 'Pending Verification';
    s5Progress = 35;
    s5Blocker = 'Complete Batch Recipe Verification in Step 4 before reserving stock for a batch.';
    s5Metric = 'Pending Step 4 recipe verification';
  }

  // Step 6: Preservation & Maturation
  const s6DependencyMet =
    input.completedProductionBatchesCount > 0 ||
    input.preservingBatchesCount > 0 ||
    input.readyForQaCount > 0 ||
    input.releasedBatchesCount > 0;
  let s6Status: WorkflowStepStatus = 'Not Started';
  let s6Progress = 0;
  let s6Metric = 'No batches in curing vats';
  let s6Blocker: string | null = null;

  if (!s6DependencyMet) {
    s6Status = 'Blocked';
    s6Progress = 0;
    s6Blocker = 'Complete a production batch in Step 5 before sealing for oil maturation.';
    s6Metric = 'Blocked · Needs completed production';
  } else if (input.preservingBatchesCount > 0) {
    s6Status = 'In Progress';
    s6Progress = 60;
    s6Metric = `${input.preservingBatchesCount} batch(es) curing in vats`;
  } else if (input.readyForQaCount > 0 || input.releasedBatchesCount > 0) {
    s6Status = 'Completed';
    s6Progress = 100;
    s6Metric = `${input.readyForQaCount + input.releasedBatchesCount} batch(es) matured`;
  } else {
    s6Status = 'Pending Verification';
    s6Progress = 30;
    s6Metric = `${input.completedProductionBatchesCount} ready to seal in vats`;
  }

  // Step 7: Quality Check & Finished Stock
  const s7DependencyMet =
    input.readyForQaCount > 0 ||
    input.preservingBatchesCount > 0 ||
    input.completedProductionBatchesCount > 0 ||
    input.releasedBatchesCount > 0;
  let s7Status: WorkflowStepStatus = 'Not Started';
  let s7Progress = 0;
  let s7Metric = 'No finished stock released';
  let s7Blocker: string | null = null;

  if (!s7DependencyMet) {
    s7Status = 'Blocked';
    s7Progress = 0;
    s7Blocker = 'Complete Production (Step 5) and Preservation (Step 6) before QA inspection.';
    s7Metric = 'Blocked · Needs Step 6 maturation';
  } else if (input.readyForQaCount > 0) {
    s7Status = 'Pending Verification';
    s7Progress = 55;
    s7Metric = `${input.readyForQaCount} batch(es) awaiting QA sign-off`;
  } else if (input.releasedBatchesCount > 0) {
    s7Status = 'Completed';
    s7Progress = 100;
    s7Metric = `${input.finishedSaleableJars} jars (${input.finishedSaleableKg.toFixed(1)} kg) released`;
  } else {
    s7Status = 'In Progress';
    s7Progress = 25;
    s7Metric = 'Maturing in Step 6 · awaiting QA queue';
  }

  // Step 8: Customer Explore Stock Update
  const s8DependencyMet = input.releasedBatchesCount > 0 || input.finishedSaleableJars > 0;
  let s8Status: WorkflowStepStatus = 'Not Started';
  let s8Progress = 0;
  let s8Metric = 'No QA stock synced yet';
  let s8Blocker: string | null = null;

  if (!s8DependencyMet) {
    s8Status = 'Blocked';
    s8Progress = 0;
    s8Blocker = 'Approve and release finished stock in Step 7 to publish jars to Customer Explore.';
    s8Metric = 'Blocked · Needs Step 7 QA release';
  } else if (input.availableCatalogProductsCount > 0) {
    s8Status = 'Completed';
    s8Progress = 100;
    s8Metric = `${input.availableCatalogProductsCount}/${input.totalCatalogProductsCount || 56} products live`;
  } else {
    s8Status = 'In Progress';
    s8Progress = 75;
    s8Metric = `${input.finishedSaleableJars} QA jars ready to publish`;
  }

  const stateByNumber: Record<
    WorkflowStepNumber,
    Omit<
      WorkflowStepState,
      | 'stepNumber'
      | 'id'
      | 'title'
      | 'shortTitle'
      | 'description'
      | 'route'
      | 'illustrationKey'
    >
  > = {
    1: {
      status: s1Status,
      progressPct: s1Progress,
      metricSummary: s1Metric,
      dependencyMet: true,
      blockerReason: null,
      actionLabel: s1Status === 'Completed' ? 'Order More Stock' : 'Open Supplier Hub',
    },
    2: {
      status: s2Status,
      progressPct: s2Progress,
      metricSummary: s2Metric,
      dependencyMet: s2DependencyMet,
      blockerReason: s2Blocker,
      actionLabel: s2DependencyMet ? 'Inspect Deliveries' : 'View Queue',
    },
    3: {
      status: s3Status,
      progressPct: s3Progress,
      metricSummary: s3Metric,
      dependencyMet: s3DependencyMet,
      blockerReason: s3Blocker,
      actionLabel: 'Inspect Stock Ledger',
    },
    4: {
      status: s4Status,
      progressPct: s4Progress,
      metricSummary: s4Metric,
      dependencyMet: s4DependencyMet,
      blockerReason: s4Blocker,
      actionLabel: s4Status === 'Pending Verification' ? 'Select & Verify Recipe' : 'Browse 56 Recipes',
    },
    5: {
      status: s5Status,
      progressPct: s5Progress,
      metricSummary: s5Metric,
      dependencyMet: s5DependencyMet,
      blockerReason: s5Blocker,
      actionLabel: s5Status === 'In Progress' ? 'Complete Active Batch' : 'Manage Production',
    },
    6: {
      status: s6Status,
      progressPct: s6Progress,
      metricSummary: s6Metric,
      dependencyMet: s6DependencyMet,
      blockerReason: s6Blocker,
      actionLabel: 'Manage Maturation',
    },
    7: {
      status: s7Status,
      progressPct: s7Progress,
      metricSummary: s7Metric,
      dependencyMet: s7DependencyMet,
      blockerReason: s7Blocker,
      actionLabel: input.readyForQaCount > 0 ? 'Approve QA Stock' : 'Open QA Console',
    },
    8: {
      status: s8Status,
      progressPct: s8Progress,
      metricSummary: s8Metric,
      dependencyMet: s8DependencyMet,
      blockerReason: s8Blocker,
      actionLabel: 'View Explore Sync',
    },
  };

  const steps: WorkflowStepState[] = WORKFLOW_STEP_DEFINITIONS.map((def) => ({
    ...def,
    ...stateByNumber[def.stepNumber],
  }));

  const completedCount = steps.filter((s) => s.status === 'Completed').length;
  const overallProgressPct = Math.round(
    steps.reduce((sum, s) => sum + s.progressPct, 0) / steps.length
  );

  // Pick the highest-priority active step for the "Continue Your Production Workflow" card
  const activeStep =
    steps.find((s) => s.status === 'In Progress' || s.status === 'Pending Verification') ||
    steps.find((s) => s.status === 'Not Started' && s.dependencyMet) ||
    steps.find((s) => s.status !== 'Completed') ||
    steps[steps.length - 1];

  const productionProgressPct =
    input.plannedProductionKg > 0
      ? Math.min(100, Math.round((input.actualProductionOutputKg / input.plannedProductionKg) * 100))
      : overallProgressPct;

  return {
    steps,
    currentStepNumber: activeStep.stepNumber,
    currentStep: activeStep,
    completedCount,
    overallProgressPct,
    metrics: {
      rawAvailableKg: input.rawAvailableKg,
      rawReservedKg: input.rawReservedKg,
      rawLotsCount: input.rawLotsCount,
      pendingMaterialRequestsCount: input.openRequirementsCount,
      openPurchaseOrdersCount: input.totalPurchaseOrdersCount,
      readyToReceiveCount: input.awaitingReceivingCount,
      verifiedRecipesCount: input.verifiedBatchesCount,
      activeProductionBatchesCount: input.activeProductionBatchesCount,
      completedProductionBatchesCount: input.completedProductionBatchesCount,
      preservingBatchesCount: input.preservingBatchesCount,
      awaitingQaBatchesCount: input.readyForQaCount,
      finishedSaleableJars: input.finishedSaleableJars,
      finishedSaleableKg: input.finishedSaleableKg,
      availableCatalogProductsCount: input.availableCatalogProductsCount,
      totalCatalogProductsCount: input.totalCatalogProductsCount,
      productionProgressPct,
    },
    source,
  };
}
