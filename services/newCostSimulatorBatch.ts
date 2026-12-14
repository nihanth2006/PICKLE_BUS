export interface SimulatorCostItemInput {
  id: string;
  name: string;
  quantity: number;
  unit: 'kg' | 'grams' | 'litres' | 'ml' | 'pieces';
  costPerUnit: number;
  supplier: string;
}

export interface SimulatorExpenseItemInput {
  id: string;
  name: string;
  amount: number;
}

export interface ConfirmSimulatorBatchInput {
  productId: string;
  productName: string;
  category: string;
  recipeId?: string;
  recipeVersion: string;
  targetKg: number;
  packageGrams: number;
  finishedJars: number;
  manufacturingLocation: string;
  ingredients: SimulatorCostItemInput[];
  expenses: SimulatorExpenseItemInput[];
  totalRawCost: number;
  totalExpenseCost: number;
  totalProductionCost: number;
  costPerKg: number;
  costPerJar: number;
  selectedMarginPct: number;
  recommendedSellingPricePerJar: number;
  approvalNotes: string;
  verifiedBy: string;
}

export interface ConfirmedSimulatorBatchPayload {
  batchId: string;
  productId: string;
  productName: string;
  category: string;
  recipeId: string;
  recipeVersion: string;
  targetKg: number;
  packageGrams: number;
  finishedJars: number;
  manufacturingLocation: string;
  totalRawCost: number;
  totalExpenseCost: number;
  totalProductionCost: number;
  costPerKg: number;
  costPerJar: number;
  selectedMarginPct: number;
  recommendedSellingPricePerJar: number;
  approvalNotes: string;
  verifiedBy: string;
  ingredientSnapshot: Array<{
    id: string;
    name: string;
    quantity: number;
    unit: string;
    costPerUnit: number;
    supplier: string;
    lineTotal: number;
  }>;
  expenses: Array<{
    id: string;
    name: string;
    amount: number;
  }>;
  createdAtIso: string;
}

export interface BatchDetailsRouteDescriptor {
  pathname: '/manufacturer/newBatchDetails';
  params: Record<string, string>;
}

export function generateCanonicalBatchId(
  productName: string,
  nowMs: number = Date.now(),
  randomFn: () => number = Math.random
): string {
  const cleaned = productName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const shortCode = (cleaned.slice(0, 3) || 'PPK').padEnd(3, 'X');
  const timePart = String(nowMs).slice(-4);
  const randPart = String(Math.floor(100 + randomFn() * 900));
  return `BATCH-${shortCode}-${timePart}${randPart}`;
}

export function deriveRecipeId(productId: string, productName: string): string {
  const cleaned = (productId || productName)
    .replace(/^prod-/i, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return `REC-${(cleaned.slice(0, 8) || 'PICKLE')}-001`;
}

export function validateSimulatorBatchConfirmation(input: ConfirmSimulatorBatchInput): {
  valid: boolean;
  error?: string;
} {
  if (!input.productName || !input.productName.trim()) {
    return { valid: false, error: 'Product name is required before starting a batch.' };
  }
  if (!input.recipeVersion || !input.recipeVersion.trim()) {
    return { valid: false, error: 'Recipe & Yield version is required.' };
  }
  if (!Number.isFinite(input.targetKg) || input.targetKg <= 0) {
    return { valid: false, error: 'Target batch quantity (kg) must be greater than zero.' };
  }
  if (!Number.isFinite(input.finishedJars) || input.finishedJars <= 0) {
    return { valid: false, error: 'Expected finished jars must be greater than zero.' };
  }
  if (!Number.isFinite(input.packageGrams) || input.packageGrams <= 0) {
    return { valid: false, error: 'Package jar size (grams) must be greater than zero.' };
  }
  return { valid: true };
}

export function buildConfirmedSimulatorBatchPayload(
  input: ConfirmSimulatorBatchInput,
  batchId?: string
): ConfirmedSimulatorBatchPayload {
  const canonicalId = batchId?.trim() || generateCanonicalBatchId(input.productName);
  const recipeId = input.recipeId?.trim() || deriveRecipeId(input.productId, input.productName);
  const safeTargetKg = Math.max(1, Math.round(Number(input.targetKg) || 0));
  const safeFinishedJars = Math.max(1, Math.round(Number(input.finishedJars) || 1));
  const safePackageGrams = Math.max(1, Math.round(Number(input.packageGrams) || 500));

  return {
    batchId: canonicalId,
    productId: input.productId || 'prod-avakaya',
    productName: input.productName.trim(),
    category: input.category || 'Pickles',
    recipeId,
    recipeVersion: input.recipeVersion.trim() || 'Recipe v1.0',
    targetKg: safeTargetKg,
    packageGrams: safePackageGrams,
    finishedJars: safeFinishedJars,
    manufacturingLocation: input.manufacturingLocation.trim() || 'Jeedimetla Plant, Hyderabad',
    totalRawCost: Math.round((Number(input.totalRawCost) || 0) * 100) / 100,
    totalExpenseCost: Math.round((Number(input.totalExpenseCost) || 0) * 100) / 100,
    totalProductionCost: Math.round((Number(input.totalProductionCost) || 0) * 100) / 100,
    costPerKg: Math.round((Number(input.costPerKg) || 0) * 100) / 100,
    costPerJar: Math.round((Number(input.costPerJar) || 0) * 100) / 100,
    selectedMarginPct: Math.round((Number(input.selectedMarginPct) || 0) * 100) / 100,
    recommendedSellingPricePerJar:
      Math.round((Number(input.recommendedSellingPricePerJar) || 0) * 100) / 100,
    approvalNotes: input.approvalNotes.trim(),
    verifiedBy: input.verifiedBy.trim() || 'Manufacturer Master Chef',
    ingredientSnapshot: (input.ingredients || []).map((ing) => ({
      id: ing.id,
      name: ing.name,
      quantity: Number(ing.quantity) || 0,
      unit: ing.unit,
      costPerUnit: Number(ing.costPerUnit) || 0,
      supplier: ing.supplier || 'Direct Supplier',
      lineTotal: Math.round((Number(ing.quantity) || 0) * (Number(ing.costPerUnit) || 0) * 100) / 100,
    })),
    expenses: (input.expenses || []).map((exp) => ({
      id: exp.id,
      name: exp.name,
      amount: Number(exp.amount) || 0,
    })),
    createdAtIso: new Date().toISOString(),
  };
}

export function buildBatchDetailsRoute(
  payload: Pick<
    ConfirmedSimulatorBatchPayload,
    | 'batchId'
    | 'productId'
    | 'productName'
    | 'recipeId'
    | 'recipeVersion'
    | 'targetKg'
    | 'packageGrams'
    | 'finishedJars'
    | 'manufacturingLocation'
    | 'totalProductionCost'
    | 'costPerJar'
    | 'selectedMarginPct'
    | 'recommendedSellingPricePerJar'
    | 'approvalNotes'
    | 'verifiedBy'
  >,
  persistedToSupabase: boolean = true
): BatchDetailsRouteDescriptor {
  return {
    pathname: '/manufacturer/newBatchDetails',
    params: {
      batchId: payload.batchId,
      productId: payload.productId,
      productName: payload.productName,
      recipeId: payload.recipeId,
      recipeVersion: payload.recipeVersion,
      targetKg: String(payload.targetKg),
      packageGrams: String(payload.packageGrams),
      finishedJars: String(payload.finishedJars),
      manufacturingLocation: payload.manufacturingLocation,
      totalProductionCost: String(payload.totalProductionCost),
      costPerJar: String(payload.costPerJar),
      selectedMarginPct: String(payload.selectedMarginPct),
      recommendedSellingPricePerJar: String(payload.recommendedSellingPricePerJar),
      approvalNotes: payload.approvalNotes || '',
      verifiedBy: payload.verifiedBy,
      persistedToSupabase: persistedToSupabase ? '1' : '0',
    },
  };
}

export interface SingleFlightResult<T> {
  status: 'executed' | 'skipped_in_flight' | 'reused_confirmed';
  result?: T;
}

export class SingleFlightBatchGuard<T extends { batchId: string }> {
  private inFlight = false;
  private confirmedResult: T | null = null;

  isInFlight(): boolean {
    return this.inFlight;
  }

  getConfirmedResult(): T | null {
    return this.confirmedResult;
  }

  reset(): void {
    if (!this.inFlight) {
      this.confirmedResult = null;
    }
  }

  async runOnce(task: () => Promise<T>): Promise<SingleFlightResult<T>> {
    if (this.inFlight) {
      return { status: 'skipped_in_flight' };
    }
    if (this.confirmedResult) {
      return { status: 'reused_confirmed', result: this.confirmedResult };
    }
    this.inFlight = true;
    try {
      const value = await task();
      this.confirmedResult = value;
      return { status: 'executed', result: value };
    } finally {
      this.inFlight = false;
    }
  }
}
