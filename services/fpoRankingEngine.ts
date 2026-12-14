import {
  EligibilityCheckItem,
  EligibilityStatus,
  FpoProductListing,
  FpoRankingResult,
  ManufacturerListingMatch,
  MarketplaceListingMatchEvaluation,
  ProcurementRequirement,
  ProcurementUnit,
  QualityRecord,
  QuotationRequest,
  RegisteredFpoRecord,
  ShipmentTracking,
  SplitAllocationItem,
  SplitAllocationPlan,
  SupplierIngredient,
} from '@/types';

export const FPO_RANKING_WEIGHTS = {
  quality: 30,
  delivery: 25,
  price: 25,
  availability: 20,
} as const;

export const COMMON_RAW_MATERIALS: { name: string; defaultUnit: ProcurementUnit; defaultGrades: string[] }[] = [
  { name: 'Raw Mango', defaultUnit: 'kg', defaultGrades: ['Totapuri · Grade A', 'Grade A', 'Avakaya Cut Grade A', 'Any Grade'] },
  { name: 'Green Chilli', defaultUnit: 'kg', defaultGrades: ['Guntur Sannam', 'Grade A', 'Any Grade'] },
  { name: 'Lemon', defaultUnit: 'kg', defaultGrades: ['Seedless · Grade A', 'Kagzi · Grade A', 'Any Grade'] },
  { name: 'Gongura Leaves', defaultUnit: 'kg', defaultGrades: ['Red stem', 'Grade A', 'Any Grade'] },
  { name: 'Mustard Seeds', defaultUnit: 'kg', defaultGrades: ['Bold Brown · Cleaned', 'Grade A', 'Any Grade'] },
  { name: 'Groundnut Oil', defaultUnit: 'L', defaultGrades: ['Cold-pressed · Unrefined', 'Filtered Grade A', 'Any Grade'] },
  { name: 'Sesame Oil', defaultUnit: 'L', defaultGrades: ['Cold-pressed · Til Oil', 'Grade A', 'Any Grade'] },
  { name: 'Red Chilli Powder', defaultUnit: 'kg', defaultGrades: ['Guntur Teja · Grade A', 'Byadgi · Grade A', 'Any Grade'] },
  { name: 'Garlic', defaultUnit: 'kg', defaultGrades: ['Farm Peeled · Grade A', 'Whole Bulb · Grade A', 'Any Grade'] },
  { name: 'Ginger', defaultUnit: 'kg', defaultGrades: ['Fresh Young Root · Grade A', 'Mango Ginger · Grade A', 'Any Grade'] },
  { name: 'Tamarind', defaultUnit: 'kg', defaultGrades: ['Seedless Aged Pulp', 'Grade A', 'Any Grade'] },
  { name: 'Amla', defaultUnit: 'kg', defaultGrades: ['Wild Forest · Grade A', 'Cultivated · Grade A', 'Any Grade'] },
];

function norm(value: string | undefined | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function tokenize(value: string | undefined | null): string[] {
  return norm(value)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
}

function parseLeadDays(leadTimeText: string | undefined, fallbackDays = 3): number {
  if (!leadTimeText) return fallbackDays;
  const nums = leadTimeText.match(/\d+/g)?.map(Number).filter((n) => !Number.isNaN(n)) ?? [];
  if (nums.length === 0) return fallbackDays;
  if (nums.length === 1) return Math.max(1, nums[0]);
  return Math.max(1, Math.round((nums[0] + nums[1]) / 2));
}

function daysUntilDate(isoOrLabelDate: string | undefined): number | null {
  if (!isoOrLabelDate) return null;
  const parsed = Date.parse(isoOrLabelDate);
  if (Number.isNaN(parsed)) return null;
  const now = new Date();
  const todayMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const targetMidnight = new Date(parsed);
  const targetUtc = Date.UTC(
    targetMidnight.getUTCFullYear(),
    targetMidnight.getUTCMonth(),
    targetMidnight.getUTCDate()
  );
  return Math.round((targetUtc - todayMidnight) / (1000 * 60 * 60 * 24));
}

function unitsCompatible(
  reqUnit: ProcurementUnit,
  ingUnit: SupplierIngredient['unit']
): boolean {
  if (reqUnit === 'L') return ingUnit === 'L';
  return ingUnit === 'kg' || ingUnit === 'quintal';
}

function convertToRequestUnit(
  qty: number,
  pricePerIngUnit: number,
  reqUnit: ProcurementUnit,
  ingUnit: SupplierIngredient['unit']
): { qty: number; price: number } {
  if (reqUnit === 'kg' && ingUnit === 'quintal') {
    return {
      qty: qty * 100,
      price: Math.round(pricePerIngUnit / 100),
    };
  }
  return { qty, price: pricePerIngUnit };
}

const PRODUCE_SYNONYMS: Record<string, string> = {
  mangoes: 'mango',
  kairi: 'mango',
  chillies: 'chilli',
  chilies: 'chilli',
  chili: 'chilli',
  chilly: 'chilli',
  mirch: 'chilli',
  mirchi: 'chilli',
  lemons: 'lemon',
  lime: 'lemon',
  limes: 'lemon',
  nimbu: 'lemon',
  gingelly: 'sesame',
  til: 'sesame',
  amlas: 'amla',
  gooseberry: 'amla',
  haldi: 'turmeric',
  methi: 'fenugreek',
  jeera: 'cumin',
  hing: 'asafoetida',
  rai: 'mustard',
  sarso: 'mustard',
  lasun: 'garlic',
  adrak: 'ginger',
  imli: 'tamarind',
  seed: 'seeds',
};

const PRODUCE_MODIFIERS = new Set([
  'raw',
  'fresh',
  'organic',
  'farm',
  'grade',
  'cleaned',
  'whole',
  'aged',
  'cold',
  'pressed',
  'coldpressed',
  'unrefined',
  'filtered',
  'pure',
  'deseeded',
  'seedless',
  'peeled',
  'dried',
  'dry',
  'green',
  'red',
  'yellow',
  'bold',
  'brown',
  'wild',
  'forest',
  'cultivated',
  'young',
  'totapuri',
  'guntur',
  'sannam',
  'teja',
  'byadgi',
  'kagzi',
  'avakaya',
  'natural',
  'premium',
  'extra',
  'local',
  'desi',
  'tender',
  'ripe',
  'unripe',
  'unpolished',
  'crushed',
  'split',
  'roasted',
  'sun',
  'sundried',
]);

const FORM_DISCRIMINATORS = new Set([
  'oil',
  'powder',
  'paste',
  'seeds',
  'salt',
  'jaggery',
  'vinegar',
]);

function canonicalTokens(value: string): string[] {
  return tokenize(value).map((t) => PRODUCE_SYNONYMS[t] ?? t);
}

function ingredientMatchesRequest(
  ingredient: SupplierIngredient,
  reqMaterial: string,
  reqUnit: ProcurementUnit
): { matched: boolean; score: number } {
  if (!unitsCompatible(reqUnit, ingredient.unit)) {
    return { matched: false, score: 0 };
  }
  const target = norm(reqMaterial);
  const candidate = norm(ingredient.name);
  if (!target || !candidate) return { matched: false, score: 0 };
  if (candidate === target) return { matched: true, score: 1 };

  const reqTokens = canonicalTokens(target);
  const candTokens = canonicalTokens(candidate);

  // Prevent cross-form mismatches (e.g., Red Chilli Powder vs Green Chilli, Mustard Oil vs Mustard Seeds)
  const reqForms = new Set(reqTokens.filter((t) => FORM_DISCRIMINATORS.has(t)));
  const candForms = new Set(candTokens.filter((t) => FORM_DISCRIMINATORS.has(t)));
  const formsCompatible =
    reqForms.size === candForms.size &&
    Array.from(reqForms).every((f) => candForms.has(f));

  if (!formsCompatible) {
    return { matched: false, score: 0 };
  }

  if (candidate.includes(target) || target.includes(candidate)) {
    return { matched: true, score: 0.9 };
  }

  const overlap = reqTokens.filter((t) => candTokens.includes(t));
  if (overlap.length > 0 && overlap.length >= Math.min(reqTokens.length, candTokens.length)) {
    return { matched: true, score: 0.85 };
  }

  // Strip cultivar/freshness modifiers and form words to compare core produce nouns
  const reqCore = reqTokens.filter((t) => !PRODUCE_MODIFIERS.has(t) && !FORM_DISCRIMINATORS.has(t));
  const candCore = candTokens.filter((t) => !PRODUCE_MODIFIERS.has(t) && !FORM_DISCRIMINATORS.has(t));
  if (reqCore.length > 0 && candCore.length > 0) {
    const coreOverlap = reqCore.filter((t) => candCore.includes(t));
    if (coreOverlap.length > 0 && coreOverlap.length >= Math.min(reqCore.length, candCore.length)) {
      return { matched: true, score: 0.8 };
    }
  }

  return { matched: false, score: 0 };
}

function isIsoDatePast(dateStr: string | undefined): boolean {
  if (!dateStr) return false;
  const trimmed = dateStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return false;
  const todayIso = new Date().toISOString().slice(0, 10);
  return trimmed.slice(0, 10) < todayIso;
}

function pickBestIngredientForFpo(
  fpo: RegisteredFpoRecord,
  req: ProcurementRequirement
): SupplierIngredient | null {
  const candidates = fpo.inventory
    .filter((ing) => !isIsoDatePast(ing.validUntil))
    .map((ing) => ({ ing, match: ingredientMatchesRequest(ing, req.rawMaterial, req.unit) }))
    .filter((item) => item.match.matched);

  if (candidates.length === 0) return null;

  const reqGradeNorm = norm(req.qualityGrade);
  candidates.sort((a, b) => {
    const aAvail = a.ing.availableKg > 0 ? 1 : 0;
    const bAvail = b.ing.availableKg > 0 ? 1 : 0;
    if (aAvail !== bAvail) return bAvail - aAvail;

    const aGrade = reqGradeNorm && norm(a.ing.grade).includes(reqGradeNorm) ? 1 : 0;
    const bGrade = reqGradeNorm && norm(b.ing.grade).includes(reqGradeNorm) ? 1 : 0;
    if (aGrade !== bGrade) return bGrade - aGrade;

    if (a.match.score !== b.match.score) return b.match.score - a.match.score;
    return a.ing.pricePerKg - b.ing.pricePerKg;
  });

  return candidates[0].ing;
}

function findMatchingQuote(
  fpo: RegisteredFpoRecord,
  req: ProcurementRequirement,
  ingredient?: SupplierIngredient | null
): QuotationRequest | undefined {
  const reqNorm = norm(req.rawMaterial);
  return fpo.quotations.find((q) => {
    if (q.status === 'DECLINED') return false;
    if (q.requestId && q.requestId === req.id) return true;
    const qIng = norm(q.ingredientName);
    const sameMaterial = qIng === reqNorm || qIng.includes(reqNorm) || reqNorm.includes(qIng);
    if (!sameMaterial) return false;
    if (ingredient && q.ingredientId && q.ingredientId === ingredient.id) return true;
    return q.offeredPricePerKg != null && q.offeredPricePerKg > 0;
  });
}

function checkLocationServiceability(
  fpo: RegisteredFpoRecord,
  ingredient: SupplierIngredient | null,
  req: ProcurementRequirement
): { status: 'PASS' | 'PARTIAL' | 'FAIL'; detail: string; proximityPoints: number } {
  const destRaw = `${req.deliveryAddress} ${req.deliveryCityState ?? ''}`.trim();
  const destNorm = norm(destRaw);
  const destTokens = tokenize(destRaw);

  const coveragePool = [
    ...(ingredient?.serviceableLocations ?? []),
    ...(fpo.serviceableLocations ?? []),
    fpo.city,
    fpo.district,
    fpo.state,
    ingredient?.origin ?? '',
  ]
    .map((s) => norm(s))
    .filter(Boolean);

  if (coveragePool.length === 0) {
    return {
      status: 'PARTIAL',
      detail: 'Serviceable zones not explicitly listed; dispatch feasibility needs confirmation.',
      proximityPoints: 8,
    };
  }

  const panIndiaTokens = ['all india', 'pan india', 'nationwide', 'india'];
  if (coveragePool.some((c) => panIndiaTokens.includes(c))) {
    return {
      status: 'PASS',
      detail: `Pan-India dispatch coverage to ${req.deliveryCityState || req.deliveryAddress}.`,
      proximityPoints: 13,
    };
  }

  // Exact city / district match
  if (
    (fpo.city && destNorm.includes(norm(fpo.city))) ||
    (fpo.district && destNorm.includes(norm(fpo.district)))
  ) {
    return {
      status: 'PASS',
      detail: `Local / same-district delivery coverage (${fpo.city || fpo.district}).`,
      proximityPoints: 15,
    };
  }

  // Listed serviceable location token match against manufacturer destination
  const matchedZone = coveragePool.find((zone) => {
    if (destNorm.includes(zone)) return true;
    const zTokens = tokenize(zone);
    return zTokens.some((zt) => destTokens.includes(zt));
  });

  if (matchedZone) {
    return {
      status: 'PASS',
      detail: `Delivers to ${req.deliveryCityState || 'plant location'} via ${fpo.locationLabel || fpo.state} corridor.`,
      proximityPoints: 13,
    };
  }

  // Regional South India / AP-TS town & corridor inference
  const apTsTokens = [
    'telangana',
    'andhra pradesh',
    'andhra',
    'hyderabad',
    'secunderabad',
    'jeedimetla',
    'chittoor',
    'tirupati',
    'guntur',
    'vijayawada',
    'visakhapatnam',
    'vizag',
    'kurnool',
    'nellore',
    'rajahmundry',
    'kakinada',
    'warangal',
    'nizamabad',
    'karimnagar',
    'khammam',
    'mahabubnagar',
    'nalgonda',
    'kadapa',
    'anantapur',
    'ongole',
    'eluru',
    'srikakulam',
    'vizianagaram',
  ];
  const fpoInApTs = apTsTokens.some((st) => coveragePool.some((c) => c.includes(st)));
  const destInApTs = apTsTokens.some((st) => destNorm.includes(st));

  if (fpoInApTs && destInApTs) {
    return {
      status: 'PASS',
      detail: `Regional AP/Telangana delivery corridor to ${req.deliveryCityState || req.deliveryAddress}.`,
      proximityPoints: 12,
    };
  }

  const knownExternalRegions = [
    'maharashtra',
    'mumbai',
    'pune',
    'nagpur',
    'delhi',
    'ncr',
    'noida',
    'gurgaon',
    'gujarat',
    'ahmedabad',
    'surat',
    'rajasthan',
    'jaipur',
    'punjab',
    'chandigarh',
    'haryana',
    'uttar pradesh',
    'lucknow',
    'madhya pradesh',
    'indore',
    'bhopal',
    'bihar',
    'patna',
    'west bengal',
    'kolkata',
    'odisha',
    'bhubaneswar',
    'assam',
    'kerala',
    'kochi',
  ];
  const destExplicitlyExternal = knownExternalRegions.some((r) => destNorm.includes(r));
  const fpoServesExternal = knownExternalRegions.some(
    (r) => destNorm.includes(r) && coveragePool.some((c) => c.includes(r))
  );

  if (destExplicitlyExternal && !fpoServesExternal) {
    return {
      status: 'FAIL',
      detail: `FPO coverage (${fpo.serviceableLocations.join(', ') || fpo.state || 'local'}) does not cover ${req.deliveryCityState || req.deliveryAddress}.`,
      proximityPoints: 0,
    };
  }

  if (!destNorm || destTokens.length === 0 || !destExplicitlyExternal) {
    return {
      status: 'PARTIAL',
      detail: `Route to "${req.deliveryCityState || req.deliveryAddress}" needs logistics confirmation with ${fpo.serviceableLocations.join(', ') || fpo.state || 'FPO'}.`,
      proximityPoints: 8,
    };
  }

  return {
    status: 'FAIL',
    detail: `FPO coverage (${fpo.serviceableLocations.join(', ') || fpo.state || 'local'}) does not cover ${req.deliveryCityState || req.deliveryAddress}.`,
    proximityPoints: 0,
  };
}

function evaluateQualityScore(
  fpo: RegisteredFpoRecord,
  ingredient: SupplierIngredient | null,
  req: ProcurementRequirement
): { score: number; explanation: string } {
  const reqGrade = norm(req.qualityGrade);
  const ingGrade = norm(ingredient?.grade);

  // 1. Grade Match (0 - 45 pts)
  let gradePts = 12;
  let gradeNote = 'Grade differs from specification';
  if (!ingredient) {
    gradePts = 0;
    gradeNote = 'Product not supplied';
  } else if (!reqGrade || reqGrade === 'any' || reqGrade === 'any grade') {
    gradePts = 40;
    gradeNote = `Available in ${ingredient.grade}`;
  } else if (ingGrade === reqGrade || ingGrade.includes(reqGrade) || reqGrade.includes(ingGrade)) {
    gradePts = 45;
    gradeNote = `Exact grade match (${ingredient.grade})`;
  } else {
    const reqTokens = tokenize(reqGrade);
    const ingTokens = tokenize(ingGrade);
    const overlap = reqTokens.filter((t) => ingTokens.includes(t));
    if (overlap.length > 0) {
      gradePts = 32;
      gradeNote = `Compatible grade (${ingredient.grade})`;
    } else if (ingGrade.includes('grade a')) {
      gradePts = 28;
      gradeNote = `Grade A lot (${ingredient.grade})`;
    }
  }

  // 2. Historical Quality Records (0 - 40 pts)
  const relevantQc: QualityRecord[] = fpo.qualityRecords.filter((qr) => {
    if (!ingredient) return false;
    return (
      qr.lotId === ingredient.lotId ||
      norm(qr.ingredientName).includes(norm(req.rawMaterial)) ||
      norm(req.rawMaterial).includes(norm(qr.ingredientName))
    );
  });
  const qcPool = relevantQc.length > 0 ? relevantQc : fpo.qualityRecords;

  let qcPts = 26; // neutral baseline when FPO has no recorded QC inspections yet
  let qcNote = 'Baseline score (no prior QC logs recorded yet)';
  if (qcPool.length > 0) {
    const accepted = qcPool.filter((q) => q.status === 'ACCEPTED').length;
    const reviewDue = qcPool.filter((q) => q.status === 'REVIEW DUE').length;
    const issues = qcPool.filter((q) => q.status === 'ISSUE').length;
    const weightedPass = (accepted * 1 + reviewDue * 0.55) / qcPool.length;
    qcPts = Math.round(weightedPass * 40) - issues * 4;
    qcPts = Math.max(8, Math.min(40, qcPts));
    qcNote = `${accepted}/${qcPool.length} QC inspections accepted`;
  }

  // 3. Document & Verification Compliance (0 - 15 pts)
  let compliancePts = 0;
  if (fpo.verificationStatus === 'Verified' && fpo.docsVerified) {
    compliancePts = 15;
  } else if (fpo.verificationStatus === 'Verified' || fpo.docsVerified) {
    compliancePts = 12;
  } else if (fpo.verificationStatus === 'Under Review') {
    compliancePts = 7;
  }

  const total = Math.max(0, Math.min(100, gradePts + qcPts + compliancePts));
  return {
    score: total,
    explanation: `Quality ${total}/100: ${gradeNote}; ${qcNote}.`,
  };
}

function evaluateDeliveryScore(
  fpo: RegisteredFpoRecord,
  ingredient: SupplierIngredient | null,
  req: ProcurementRequirement,
  locationResult: { status: 'PASS' | 'PARTIAL' | 'FAIL'; proximityPoints: number }
): { score: number; estimatedDays: number; estimatedLabel: string; explanation: string } {
  const estimatedDays =
    ingredient?.estimatedDeliveryDays ??
    parseLeadDays(ingredient?.leadTime, fpo.estimatedLeadDays || 3);
  const estimatedLabel =
    ingredient?.leadTime?.trim() || `${estimatedDays}–${estimatedDays + 1} working days`;

  // 1. Historical Delivery Performance (0 - 45 pts)
  const shipments: ShipmentTracking[] = fpo.shipments;
  let historyPts = 32; // neutral baseline if no completed shipments yet
  let historyNote = 'Baseline SLA (no prior shipment records)';
  if (shipments.length > 0) {
    const delivered = shipments.filter((s) => s.status === 'DELIVERED').length;
    const active = shipments.filter((s) => s.status === 'IN TRANSIT' || s.status === 'PREPARING').length;
    const rate = (delivered * 1 + active * 0.85) / shipments.length;
    historyPts = Math.max(15, Math.min(45, Math.round(rate * 45)));
    historyNote = `${delivered}/${shipments.length} shipments delivered on schedule`;
  }

  // 2. Lead-Time Fit vs Required Delivery Date (0 - 40 pts)
  const daysRemaining = daysUntilDate(req.requiredDeliveryDate);
  let leadPts = 32;
  let leadNote = `Est. ${estimatedLabel}`;
  if (daysRemaining !== null) {
    const slack = daysRemaining - estimatedDays;
    if (slack >= 2) {
      leadPts = 40;
      leadNote = `Arrives ~${slack}d before target date (${estimatedLabel})`;
    } else if (slack >= 0) {
      leadPts = 34;
      leadNote = `Meets target delivery window (${estimatedLabel})`;
    } else if (slack >= -2) {
      leadPts = 18;
      leadNote = `Tight timeline: ${Math.abs(slack)}d beyond target date`;
    } else {
      leadPts = 6;
      leadNote = `Lead time (${estimatedDays}d) exceeds target window`;
    }
  }

  // 3. Location / Corridor Proximity (0 - 15 pts)
  const proximityPts = locationResult.proximityPoints;

  const total = Math.max(0, Math.min(100, historyPts + leadPts + proximityPts));
  return {
    score: total,
    estimatedDays,
    estimatedLabel,
    explanation: `Delivery ${total}/100: ${leadNote}; ${historyNote}.`,
  };
}

function evaluatePriceScore(
  effectivePrice: number,
  maxBudget: number,
  minPeerPrice: number,
  reqUnit: ProcurementUnit,
  isQuoted: boolean
): { score: number; explanation: string } {
  if (effectivePrice <= 0 || maxBudget <= 0) {
    return { score: 0, explanation: 'Price unavailable for comparison.' };
  }

  const ratio = effectivePrice / maxBudget;
  const sourceTag = isQuoted ? 'Quoted' : 'Listed';

  if (ratio <= 1) {
    // 65 at exact budget, up to 100 at 25%+ savings
    const savingsRatio = Math.min(0.35, Math.max(0, 1 - ratio));
    const budgetPts = 65 + (savingsRatio / 0.25) * 35;
    const clampedBudgetPts = Math.min(100, budgetPts);

    const peerPts =
      minPeerPrice > 0 ? Math.min(100, Math.round((minPeerPrice / effectivePrice) * 100)) : clampedBudgetPts;

    const total = Math.max(0, Math.min(100, Math.round(clampedBudgetPts * 0.7 + peerPts * 0.3)));
    const pctBelow = Math.round((1 - ratio) * 100);
    return {
      score: total,
      explanation:
        pctBelow > 0
          ? `Price ${total}/100: ${sourceTag} ₹${effectivePrice}/${reqUnit} is ${pctBelow}% below ₹${maxBudget} budget.`
          : `Price ${total}/100: ${sourceTag} ₹${effectivePrice}/${reqUnit} meets max budget.`,
    };
  }

  // Over budget penalty
  const overPct = ratio - 1;
  const total = Math.max(0, Math.round(52 - overPct * 140));
  return {
    score: total,
    explanation: `Price ${total}/100: ${sourceTag} ₹${effectivePrice}/${reqUnit} exceeds ₹${maxBudget} budget by ${Math.round(overPct * 100)}%.`,
  };
}

function evaluateAvailabilityScore(
  availableQty: number,
  requiredQty: number,
  minOrderQty: number,
  reqUnit: ProcurementUnit
): { score: number; explanation: string } {
  if (availableQty <= 0 || requiredQty <= 0) {
    return {
      score: 0,
      explanation: `Availability 0/100: Out of stock (0 ${reqUnit} available).`,
    };
  }

  const coverage = availableQty / requiredQty;
  let score = 0;
  let note = '';

  if (coverage >= 1.5) {
    score = 100;
    note = `${availableQty.toLocaleString('en-IN')} ${reqUnit} ready (${Math.round(coverage * 100)}% of requirement)`;
  } else if (coverage >= 1.0) {
    score = Math.round(88 + ((coverage - 1.0) / 0.5) * 11);
    note = `${availableQty.toLocaleString('en-IN')} ${reqUnit} ready (full quantity covered)`;
  } else {
    score = Math.max(10, Math.min(74, Math.round(coverage * 75)));
    note = `Partial stock: ${availableQty.toLocaleString('en-IN')}/${requiredQty.toLocaleString('en-IN')} ${reqUnit} (${Math.round(coverage * 100)}% coverage)`;
  }

  if (minOrderQty > requiredQty) {
    score = Math.max(5, score - 15);
    note += `; MOQ (${minOrderQty} ${reqUnit}) exceeds required qty`;
  }

  return {
    score,
    explanation: `Availability ${score}/100: ${note}.`,
  };
}

export function evaluateFposForRequirement(
  req: ProcurementRequirement,
  fpos: RegisteredFpoRecord[]
): FpoRankingResult[] {
  if (!fpos || fpos.length === 0) return [];

  // Pre-compute peer prices across FPOs that supply the requested material
  const matchedPerFpo = fpos.map((fpo) => {
    const ing = pickBestIngredientForFpo(fpo, req);
    const quote = findMatchingQuote(fpo, req, ing);
    const converted = ing
      ? convertToRequestUnit(ing.availableKg, ing.pricePerKg, req.unit, ing.unit)
      : { qty: 0, price: 0 };
    const effectivePrice =
      quote?.offeredPricePerKg && quote.offeredPricePerKg > 0
        ? quote.offeredPricePerKg
        : converted.price;
    return { fpo, ing, quote, availableQty: converted.qty, effectivePrice };
  });

  const peerPrices = matchedPerFpo
    .filter((item) => item.ing !== null && item.effectivePrice > 0)
    .map((item) => item.effectivePrice);
  const minPeerPrice = peerPrices.length > 0 ? Math.min(...peerPrices) : 0;

  const results: FpoRankingResult[] = matchedPerFpo.map(({ fpo, ing, quote, availableQty, effectivePrice }) => {
    const locationCheck = checkLocationServiceability(fpo, ing, req);

    // 1. Product Supply Check
    const productCheck: EligibilityCheckItem = ing
      ? {
          key: 'product',
          label: 'Supplies product',
          status: 'PASS',
          detail: `Supplies ${ing.name} (${ing.grade})`,
        }
      : {
          key: 'product',
          label: 'Supplies product',
          status: 'FAIL',
          detail: `Does not currently list ${req.rawMaterial} (${req.unit})`,
        };

    // 2. Stock Availability Check
    let stockCheck: EligibilityCheckItem;
    if (!ing || availableQty <= 0 || ing.status === 'Unavailable') {
      stockCheck = {
        key: 'stock',
        label: 'Stock availability',
        status: 'FAIL',
        detail: `No available stock (0 ${req.unit})`,
      };
    } else if (ing.minOrderKg > req.requiredQuantity) {
      stockCheck = {
        key: 'stock',
        label: 'Stock availability',
        status: 'PARTIAL',
        detail: `${availableQty} ${req.unit} available, but MOQ is ${ing.minOrderKg} ${req.unit}`,
      };
    } else if (availableQty >= req.requiredQuantity) {
      stockCheck = {
        key: 'stock',
        label: 'Stock availability',
        status: 'PASS',
        detail: `${availableQty.toLocaleString('en-IN')} ${req.unit} ready (>= ${req.requiredQuantity.toLocaleString('en-IN')} ${req.unit})`,
      };
    } else {
      stockCheck = {
        key: 'stock',
        label: 'Stock availability',
        status: 'PARTIAL',
        detail: `Partial stock: ${availableQty.toLocaleString('en-IN')} ${req.unit} available (can join split PO)`,
      };
    }

    // 3. Location Delivery Check
    const deliveryLocationCheck: EligibilityCheckItem = {
      key: 'location',
      label: 'Delivery coverage',
      status: locationCheck.status,
      detail: locationCheck.detail,
    };

    // 4. Budget Check
    let budgetCheck: EligibilityCheckItem;
    if (!ing || effectivePrice <= 0) {
      budgetCheck = {
        key: 'budget',
        label: 'Budget fit',
        status: 'FAIL',
        detail: 'No active unit rate published',
      };
    } else if (effectivePrice <= req.maxPricePerUnit) {
      budgetCheck = {
        key: 'budget',
        label: 'Budget fit',
        status: 'PASS',
        detail: `₹${effectivePrice}/${req.unit} within ₹${req.maxPricePerUnit}/${req.unit} max budget`,
      };
    } else if (effectivePrice <= Math.round(req.maxPricePerUnit * 1.5)) {
      budgetCheck = {
        key: 'budget',
        label: 'Budget fit',
        status: 'PARTIAL',
        detail: `₹${effectivePrice}/${req.unit} is above ₹${req.maxPricePerUnit} target budget (negotiable via quote)`,
      };
    } else {
      budgetCheck = {
        key: 'budget',
        label: 'Budget fit',
        status: 'FAIL',
        detail: `₹${effectivePrice}/${req.unit} exceeds ₹${req.maxPricePerUnit} max budget`,
      };
    }

    // 5. Verification Documents Check
    let docCheck: EligibilityCheckItem;
    if (fpo.verificationStatus === 'Verified' && (fpo.docsVerified || fpo.aadhaarVerified)) {
      docCheck = {
        key: 'documents',
        label: 'Verification docs',
        status: 'PASS',
        detail: 'KYC, bank & FPO registration verified',
      };
    } else if (fpo.verificationStatus === 'Rejected') {
      docCheck = {
        key: 'documents',
        label: 'Verification docs',
        status: 'FAIL',
        detail: 'FPO verification rejected',
      };
    } else if (fpo.verificationStatus === 'Verified') {
      docCheck = {
        key: 'documents',
        label: 'Verification docs',
        status: 'PARTIAL',
        detail: 'Verified profile · supporting compliance docs pending',
      };
    } else {
      docCheck = {
        key: 'documents',
        label: 'Verification docs',
        status: 'PARTIAL',
        detail:
          fpo.verificationStatus === 'Under Review'
            ? 'Documents under review · Quote negotiation allowed, direct PO blocked until verified'
            : 'Verification pending · Quote negotiation allowed, direct PO blocked until verified',
      };
    }

    const checks: EligibilityCheckItem[] = [
      productCheck,
      stockCheck,
      deliveryLocationCheck,
      budgetCheck,
      docCheck,
    ];

    // Determine overall eligibility status:
    // - 'eligible': ALL 5 checks must PASS.
    // - 'ineligible': does not supply product, 0 stock / unavailable, cannot deliver to location, rejected verification, or >15% over budget.
    // - 'partially_eligible': supplies product with >0 stock and delivers, but has partial stock (supports split PO), pending/under-review docs (quote negotiation open, PO blocked), or slightly above budget (<=15%).
    const hardDisqualified =
      productCheck.status === 'FAIL' ||
      stockCheck.status === 'FAIL' ||
      deliveryLocationCheck.status === 'FAIL' ||
      docCheck.status === 'FAIL' ||
      budgetCheck.status === 'FAIL';

    let eligibilityStatus: EligibilityStatus;
    if (hardDisqualified) {
      eligibilityStatus = 'ineligible';
    } else if (checks.every((c) => c.status === 'PASS')) {
      eligibilityStatus = 'eligible';
    } else {
      eligibilityStatus = 'partially_eligible';
    }

    // Weighted Score Evaluation
    const qualityRes = evaluateQualityScore(fpo, ing, req);
    const deliveryRes = evaluateDeliveryScore(fpo, ing, req, locationCheck);
    const priceRes = evaluatePriceScore(
      effectivePrice,
      req.maxPricePerUnit,
      minPeerPrice,
      req.unit,
      Boolean(quote?.offeredPricePerKg)
    );
    const availRes = evaluateAvailabilityScore(
      availableQty,
      req.requiredQuantity,
      ing?.minOrderKg ?? 0,
      req.unit
    );

    const rawTotal =
      qualityRes.score * (FPO_RANKING_WEIGHTS.quality / 100) +
      deliveryRes.score * (FPO_RANKING_WEIGHTS.delivery / 100) +
      priceRes.score * (FPO_RANKING_WEIGHTS.price / 100) +
      availRes.score * (FPO_RANKING_WEIGHTS.availability / 100);

    const totalScore = Math.max(0, Math.min(100, Math.round(rawTotal)));

    const failedOrPartial = checks.filter((c) => c.status !== 'PASS');
    const eligibilitySummary =
      eligibilityStatus === 'eligible'
        ? 'Meets all product, stock, location, budget & compliance checks.'
        : failedOrPartial.map((c) => c.detail).join(' · ');

    return {
      id: `rk-${req.id}-${fpo.id}`,
      requestId: req.id,
      fpoId: fpo.id,
      fpoName: fpo.orgName,
      fpoLocation: fpo.locationLabel || [fpo.city, fpo.state].filter(Boolean).join(', ') || 'Andhra Pradesh',
      fssaiOrRegNo: fpo.fssaiOrRegNo || 'FPO-REG-PENDING',
      supplierType: fpo.supplierType,
      contactPerson: fpo.contactPerson,
      mobile: fpo.mobile,
      matchedIngredientId: ing?.id,
      matchedIngredientName: ing?.name,
      matchedGrade: ing?.grade,
      matchedLotId: ing?.lotId,
      unit: req.unit,
      pricePerUnit: effectivePrice,
      availableQuantity: availableQty,
      minOrderQuantity: ing?.minOrderKg ?? 0,
      estimatedDeliveryDays: deliveryRes.estimatedDays,
      estimatedDeliveryLabel: deliveryRes.estimatedLabel,
      verificationStatus: fpo.verificationStatus,
      docsVerified: fpo.docsVerified,
      eligibilityStatus,
      eligibilityChecks: checks,
      eligibilitySummary,
      rankPosition: 1,
      breakdown: {
        qualityScore: qualityRes.score,
        deliveryScore: deliveryRes.score,
        priceScore: priceRes.score,
        availabilityScore: availRes.score,
        totalScore,
        weights: FPO_RANKING_WEIGHTS,
      },
      explanationPoints: [
        qualityRes.explanation,
        deliveryRes.explanation,
        priceRes.explanation,
        availRes.explanation,
      ],
      activeQuote: quote,
      fpoRecord: fpo,
    };
  });

  const tierWeight: Record<EligibilityStatus, number> = {
    eligible: 0,
    partially_eligible: 1,
    ineligible: 2,
  };

  results.sort((a, b) => {
    if (tierWeight[a.eligibilityStatus] !== tierWeight[b.eligibilityStatus]) {
      return tierWeight[a.eligibilityStatus] - tierWeight[b.eligibilityStatus];
    }
    if (b.breakdown.totalScore !== a.breakdown.totalScore) {
      return b.breakdown.totalScore - a.breakdown.totalScore;
    }
    if (a.pricePerUnit !== b.pricePerUnit) {
      return a.pricePerUnit - b.pricePerUnit;
    }
    return b.availableQuantity - a.availableQuantity;
  });

  return results.map((item, idx) => ({
    ...item,
    rankPosition: idx + 1,
  }));
}

export function buildSplitAllocationPlan(
  req: ProcurementRequirement,
  rankedResults: FpoRankingResult[],
  selectedFpoIds?: string[]
): SplitAllocationPlan {
  const pool = rankedResults.filter((r) => {
    if (!r.matchedIngredientId || r.availableQuantity <= 0) return false;
    if (selectedFpoIds && selectedFpoIds.length > 0) {
      return selectedFpoIds.includes(r.fpoId);
    }
    // Auto-plan prefers eligible + partially_eligible (with deliverable stock)
    return r.eligibilityStatus !== 'ineligible';
  });

  let remaining = req.requiredQuantity;
  const allocations: SplitAllocationItem[] = [];

  for (const r of pool) {
    if (remaining <= 0) break;
    if (!r.matchedIngredientId || r.availableQuantity <= 0) continue;

    const allocQty = Math.min(remaining, r.availableQuantity);
    if (allocQty <= 0) continue;

    allocations.push({
      fpoId: r.fpoId,
      fpoName: r.fpoName,
      fpoLocation: r.fpoLocation,
      ingredientId: r.matchedIngredientId,
      lotId: r.matchedLotId ?? 'LOT-FPO',
      grade: r.matchedGrade ?? req.qualityGrade,
      unit: r.unit,
      allocatedQuantity: allocQty,
      availableQuantity: r.availableQuantity,
      pricePerUnit: r.pricePerUnit,
      lineTotal: allocQty * r.pricePerUnit,
      estimatedDeliveryLabel: r.estimatedDeliveryLabel,
      score: r.breakdown.totalScore,
      eligibilityStatus: r.eligibilityStatus,
    });
    remaining -= allocQty;
  }

  const allocatedQuantity = allocations.reduce((s, a) => s + a.allocatedQuantity, 0);
  const totalEstimatedCost = allocations.reduce((s, a) => s + a.lineTotal, 0);
  const weightedAvgPrice =
    allocatedQuantity > 0 ? Math.round(totalEstimatedCost / allocatedQuantity) : 0;

  return {
    requestId: req.id,
    rawMaterial: req.rawMaterial,
    unit: req.unit,
    targetQuantity: req.requiredQuantity,
    allocatedQuantity,
    shortfallQuantity: Math.max(0, req.requiredQuantity - allocatedQuantity),
    isFullyCovered: allocatedQuantity >= req.requiredQuantity,
    weightedAvgPrice,
    totalEstimatedCost,
    allocations,
  };
}

export function isListingActiveAndUnexpired(listing: FpoProductListing): boolean {
  if (listing.status === 'EXPIRED' || listing.status === 'ARCHIVED' || listing.status === 'SOLD_OUT') {
    return false;
  }
  if (listing.availableQuantity <= 0) return false;
  if (isIsoDatePast(listing.expiresAt)) return false;
  return true;
}

export function evaluateListingAgainstRequest(
  listing: FpoProductListing,
  req: ProcurementRequirement
): MarketplaceListingMatchEvaluation {
  const pseudoIngredient: SupplierIngredient = {
    id: listing.linkedIngredientId ?? listing.id,
    ownerId: listing.fpoId,
    fpoId: listing.fpoId,
    name: listing.rawMaterial,
    category: listing.category,
    grade: listing.qualityGrade,
    lotId: listing.lotId,
    availableKg: listing.availableQuantity,
    reservedKg: listing.reservedQuantity,
    minOrderKg: listing.minOrderQuantity,
    pricePerKg: listing.pricePerUnit,
    unit: listing.unit,
    status: listing.availableQuantity > 0 ? 'Available' : 'Unavailable',
    origin: listing.origin,
    leadTime: listing.expectedDeliveryLabel,
    estimatedDeliveryDays: listing.expectedDeliveryDays,
    serviceableLocations: listing.pickupDeliveryLocations,
    validUntil: listing.expiresAt,
    image: listing.productImages[0]?.url ?? '',
    description: listing.description,
    lastUpdated: listing.updatedAt ?? '',
  };

  const pseudoFpo: RegisteredFpoRecord = {
    id: listing.fpoId,
    orgName: listing.fpoName,
    supplierType: 'Farmer Producer Organization',
    contactPerson: listing.contactPerson ?? '',
    email: '',
    mobile: listing.mobile ?? '',
    city: listing.fpoCity ?? '',
    district: listing.fpoDistrict ?? '',
    state: listing.fpoState ?? '',
    pinCode: '',
    locationLabel:
      [listing.fpoCity || listing.fpoDistrict, listing.fpoState].filter(Boolean).join(', ') ||
      listing.origin,
    serviceableLocations: listing.pickupDeliveryLocations,
    estimatedLeadDays: listing.expectedDeliveryDays,
    fssaiOrRegNo: listing.fssaiOrRegNo ?? '',
    verificationStatus: listing.verificationStatus ?? 'Pending',
    aadhaarVerified: Boolean(listing.docsVerified),
    docsVerified: Boolean(listing.docsVerified || listing.verificationStatus === 'Verified'),
    description: listing.description,
    inventory: [pseudoIngredient],
    qualityRecords: [],
    shipments: [],
    quotations: [],
  };

  const matMatch = ingredientMatchesRequest(pseudoIngredient, req.rawMaterial, req.unit);
  const converted = convertToRequestUnit(
    listing.availableQuantity,
    listing.pricePerUnit,
    req.unit,
    listing.unit
  );
  const locationCheck = checkLocationServiceability(pseudoFpo, pseudoIngredient, req);
  const active = isListingActiveAndUnexpired(listing);

  const productCheck: EligibilityCheckItem = matMatch.matched
    ? {
        key: 'product',
        label: 'Product match',
        status: 'PASS',
        detail: `${listing.rawMaterial} matches ${req.rawMaterial}`,
      }
    : {
        key: 'product',
        label: 'Product match',
        status: 'FAIL',
        detail: `Listing offers ${listing.rawMaterial} (${listing.unit}), request needs ${req.rawMaterial} (${req.unit})`,
      };

  let stockCheck: EligibilityCheckItem;
  if (!active || converted.qty <= 0) {
    stockCheck = {
      key: 'stock',
      label: 'Stock availability',
      status: 'FAIL',
      detail: 'Listing expired or out of stock',
    };
  } else if (converted.qty >= req.requiredQuantity) {
    stockCheck = {
      key: 'stock',
      label: 'Stock availability',
      status: 'PASS',
      detail: `${converted.qty} ${req.unit} available (>= ${req.requiredQuantity} ${req.unit})`,
    };
  } else {
    stockCheck = {
      key: 'stock',
      label: 'Stock availability',
      status: 'PARTIAL',
      detail: `${converted.qty}/${req.requiredQuantity} ${req.unit} available`,
    };
  }

  const locationItem: EligibilityCheckItem = {
    key: 'location',
    label: 'Delivery location',
    status: locationCheck.status,
    detail: locationCheck.detail,
  };

  let budgetCheck: EligibilityCheckItem;
  if (converted.price <= req.maxPricePerUnit) {
    budgetCheck = {
      key: 'budget',
      label: 'Price vs budget',
      status: 'PASS',
      detail: `₹${converted.price}/${req.unit} within ₹${req.maxPricePerUnit} ceiling`,
    };
  } else if (converted.price <= Math.round(req.maxPricePerUnit * 1.15)) {
    budgetCheck = {
      key: 'budget',
      label: 'Price vs budget',
      status: 'PARTIAL',
      detail: `₹${converted.price}/${req.unit} slightly above ₹${req.maxPricePerUnit} (negotiable)`,
    };
  } else {
    budgetCheck = {
      key: 'budget',
      label: 'Price vs budget',
      status: 'FAIL',
      detail: `₹${converted.price}/${req.unit} exceeds ₹${req.maxPricePerUnit} max budget`,
    };
  }

  const docCheck: EligibilityCheckItem =
    pseudoFpo.verificationStatus === 'Verified'
      ? {
          key: 'documents',
          label: 'FPO verification',
          status: 'PASS',
          detail: 'Verified FPO · Direct PO enabled',
        }
      : pseudoFpo.verificationStatus === 'Rejected'
      ? {
          key: 'documents',
          label: 'FPO verification',
          status: 'FAIL',
          detail: 'FPO verification rejected',
        }
      : {
          key: 'documents',
          label: 'FPO verification',
          status: 'PARTIAL',
          detail: 'Verification pending · Quote negotiation allowed, direct PO blocked until verified',
        };

  const checks: EligibilityCheckItem[] = [
    productCheck,
    stockCheck,
    locationItem,
    budgetCheck,
    docCheck,
  ];

  const qualityRes = evaluateQualityScore(pseudoFpo, pseudoIngredient, req);
  const deliveryRes = evaluateDeliveryScore(pseudoFpo, pseudoIngredient, req, locationCheck);
  const priceRes = evaluatePriceScore(
    converted.price,
    req.maxPricePerUnit,
    converted.price,
    req.unit,
    false
  );
  const availRes = evaluateAvailabilityScore(
    converted.qty,
    req.requiredQuantity,
    listing.minOrderQuantity,
    req.unit
  );

  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        qualityRes.score * 0.3 +
          deliveryRes.score * 0.25 +
          priceRes.score * 0.25 +
          availRes.score * 0.2
      )
    )
  );

  const isHardBlocked =
    productCheck.status === 'FAIL' ||
    stockCheck.status === 'FAIL' ||
    locationItem.status === 'FAIL' ||
    docCheck.status === 'FAIL' ||
    budgetCheck.status === 'FAIL';

  const eligibilityStatus: EligibilityStatus = isHardBlocked
    ? 'ineligible'
    : checks.every((c) => c.status === 'PASS')
    ? 'eligible'
    : 'partially_eligible';

  const isMatch = !isHardBlocked && score >= 45;
  const summary =
    eligibilityStatus === 'eligible'
      ? `Strong match (${score}/100) for ${req.rawMaterial} (${req.requiredQuantity} ${req.unit}).`
      : checks
          .filter((c) => c.status !== 'PASS')
          .map((c) => c.detail)
          .join(' · ');

  return {
    listing,
    matchedRequest: isMatch ? req : null,
    isMatch,
    eligibilityStatus,
    score,
    breakdown: {
      qualityScore: qualityRes.score,
      deliveryScore: deliveryRes.score,
      priceScore: priceRes.score,
      availabilityScore: availRes.score,
      totalScore: score,
      weights: FPO_RANKING_WEIGHTS,
    },
    checks,
    summary,
  };
}

export function matchListingToOpenRequests(
  listing: FpoProductListing,
  openRequests: ProcurementRequirement[]
): ManufacturerListingMatch[] {
  if (!isListingActiveAndUnexpired(listing) || !openRequests || openRequests.length === 0) {
    return [];
  }

  const matches: ManufacturerListingMatch[] = [];
  for (const req of openRequests) {
    if (!req.manufacturerId) continue;
    if (!['EVALUATED', 'QUOTED', 'PARTIALLY_ORDERED'].includes(req.status)) continue;

    const evalRes = evaluateListingAgainstRequest(listing, req);
    if (!evalRes.isMatch) continue;

    matches.push({
      id: `mlm-${listing.id}-${req.id}`,
      listingId: listing.id,
      fpoId: listing.fpoId,
      fpoName: listing.fpoName,
      requestId: req.id,
      manufacturerId: req.manufacturerId,
      rawMaterial: listing.rawMaterial,
      matchScore: evalRes.score,
      eligibilityStatus: evalRes.eligibilityStatus,
      matchSummary: evalRes.summary,
      notified: true,
    });
  }

  return matches.sort((a, b) => b.matchScore - a.matchScore);
}

export function evaluateMarketplaceListingsForBuyer(
  listings: FpoProductListing[],
  openRequests: ProcurementRequirement[]
): MarketplaceListingMatchEvaluation[] {
  const activeListings = listings.filter(isListingActiveAndUnexpired);
  const activeReqs = openRequests.filter((r) => r.status !== 'ORDERED');

  const evaluations: MarketplaceListingMatchEvaluation[] = activeListings.map((listing) => {
    if (activeReqs.length === 0) {
      const verifiedBoost = listing.verificationStatus === 'Verified' ? 88 : 68;
      return {
        listing,
        matchedRequest: null,
        isMatch: false,
        eligibilityStatus: listing.verificationStatus === 'Verified' ? 'eligible' : 'partially_eligible',
        score: verifiedBoost,
        breakdown: {
          qualityScore: listing.qualityCertificates.length > 0 ? 90 : 75,
          deliveryScore: listing.expectedDeliveryDays <= 3 ? 90 : 78,
          priceScore: 80,
          availabilityScore: listing.availableQuantity >= 500 ? 90 : 72,
          totalScore: verifiedBoost,
          weights: FPO_RANKING_WEIGHTS,
        },
        checks: [],
        summary:
          listing.verificationStatus === 'Verified'
            ? 'Verified FPO supply ready for quote request or direct PO.'
            : 'FPO verification pending — request supply or negotiate quote.',
      };
    }

    const perReq = activeReqs.map((req) => evaluateListingAgainstRequest(listing, req));
    perReq.sort((a, b) => {
      if (a.isMatch !== b.isMatch) return a.isMatch ? -1 : 1;
      return b.score - a.score;
    });
    return perReq[0];
  });

  return evaluations.sort((a, b) => {
    if (a.isMatch !== b.isMatch) return a.isMatch ? -1 : 1;
    return b.score - a.score;
  });
}

