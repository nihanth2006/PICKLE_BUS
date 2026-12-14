export type SupplierHubStockStatus = 'Available' | 'Reserved' | 'Sold Out';

export type SupplierHubRequirementStatus =
  | 'pending'
  | 'in_discussion'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'fulfilled';

export interface IngredientImageItem {
  path: string;
  url: string;
  name?: string;
}

export interface SupplierGodown {
  id: string;
  supplierUserId: string;
  godownName: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierHubIngredient {
  id: string;
  supplierUserId: string;
  godownId: string;
  supplierBusinessName: string;
  ingredientName: string;
  ingredientCategory: string;
  totalQuantityKg: number;
  availableQuantityKg: number;
  reservedQuantityKg: number;
  soldQuantityKg: number;
  qualityGrade: string;
  customQualitySpecs: string;
  pricePerKg: number | null;
  availableFromDate: string;
  godownName: string;
  godownAddress: string;
  city: string;
  state: string;
  postalCode: string;
  description: string;
  imageUrls: IngredientImageItem[];
  stockStatus: SupplierHubStockStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IngredientStockLog {
  id: string;
  ingredientId: string;
  supplierUserId: string;
  actorUserId?: string | null;
  changeType: string;
  deltaKg: number;
  previousAvailableKg: number;
  newAvailableKg: number;
  previousReservedKg: number;
  newReservedKg: number;
  referenceRequirementId?: string | null;
  note: string;
  createdAt: string;
}

export interface ManufacturerHubRequirement {
  id: string;
  manufacturerUserId: string;
  manufacturerBusinessName: string;
  supplierUserId: string;
  ingredientListingId: string;
  ingredientName: string;
  requiredQuantityKg: number;
  requiredQualityGrade: string;
  desiredPurchaseDate: string;
  desiredDeliveryDate: string;
  manufacturerDeliveryLocation: string;
  additionalRequirements: string;
  godownName: string;
  supplierCity: string;
  supplierState: string;
  status: SupplierHubRequirementStatus;
  supplierResponseNote: string;
  stockReservedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GodownInput {
  godownName: string;
  address: string;
  city: string;
  state: string;
  postalCode?: string;
}

export interface IngredientListingInput {
  ingredientName: string;
  ingredientCategory: string;
  availableQuantityKg: number;
  qualityGrade: string;
  customQualitySpecs?: string;
  pricePerKg?: number | null;
  availableFromDate: string;
  godownId?: string;
  godownName: string;
  godownAddress: string;
  city: string;
  state: string;
  postalCode?: string;
  description?: string;
  imageUrls?: IngredientImageItem[];
  stockStatus?: SupplierHubStockStatus;
}

export interface ManufacturerRequirementInput {
  ingredientListingId: string;
  requiredQuantityKg: number;
  desiredPurchaseDate: string;
  desiredDeliveryDate: string;
  requiredQualityGrade?: string;
  manufacturerDeliveryLocation: string;
  additionalRequirements?: string;
}

export interface IngredientFilterInput {
  search?: string;
  category?: string;
  qualityGrade?: string;
  minAvailableKg?: number;
  city?: string;
  state?: string;
  maxPricePerKg?: number;
  sortBy?: 'newest' | 'lowest_price' | 'highest_stock';
  includeSoldOut?: boolean;
}

export interface SupplierHubDashboardMetrics {
  activeListingsCount: number;
  totalAvailableKg: number;
  distinctIngredientsCount: number;
  reservedStockKg: number;
  soldOutCount: number;
  incomingEnquiriesCount: number;
  activeGodownsCount: number;
}

export const INGREDIENT_CATEGORIES = [
  'Fruits & Vegetables',
  'Meat & Poultry',
  'Spices & Chillies',
  'Oils & Mediums',
  'Salt, Jaggery & Herbs',
  'Pulses & Seeds',
] as const;

export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];

export interface CategorySelectionState {
  category: string;
  lastSuggestedCategory: IngredientCategory | null;
  isManualOverride: boolean;
}

const OIL_MEDIUM_RE =
  /\b(?:oils?|vinegar|ghee|gingelly\s+oil|til\s+oil|refined\s+oil|cold[\s-]*pressed\s+oil)\b/i;

const MEAT_POULTRY_RE =
  /\b(?:mutton|goat|lamb|meat|keema|kheema|chicken|poultry|broiler|kodi|duck|turkey|quail|beef|pork|bacon|ham|sausage|salami|fish|fishes|prawn|prawns|shrimp|shrimps|seafood|sea\s+food|shellfish|crab|crabs|lobster|squid|calamari|octopus|mussel|mussels|oyster|oysters|clam|clams|anchovy|anchovies|sardine|sardines|mackerel|pomfret|rohu|katla|catla|hilsa|tuna|salmon|seer|kingfish|king\s+fish|surmai|korameenu|bommidalu|nettali|bombay\s+duck|egg|eggs)\b/i;

const HERB_SALT_JAGGERY_RE =
  /\b(?:salt|rock\s+salt|sea\s+salt|crystal\s+salt|black\s+salt|kala\s+namak|sendha\s+namak|jaggery|gur|gud|bellam|sugar|curry\s+lea(?:f|ves)|coriander\s+lea(?:f|ves)|mint|pudina|basil|tulsi|oregano|thyme|rosemary|cilantro|dill|parsley|sage|herbs?)\b/i;

const PULSES_SEEDS_RE =
  /\b(?:mustard\s+seeds?|fenugreek\s+seeds?|methi\s+seeds?|sesame\s+seeds?|til\s+seeds?|flax\s+seeds?|chia\s+seeds?|sunflower\s+seeds?|pumpkin\s+seeds?|poppy\s+seeds?|kalonji\s+seeds?|seeds?|urad\s+dal|chana\s+dal|toor\s+dal|moong\s+dal|masoor\s+dal|dal|dals|lentils?|pulses?|chickpeas?|bengal\s+gram|green\s+gram|black\s+gram|peanuts?|groundnuts?)\b/i;

const FRUIT_VEG_SPECIAL_RE = /\b(?:bell\s+peppers?|capsicum)\b/i;

const SPICES_CHILLIES_RE =
  /\b(?:chill?i(?:es|s)?|mirchi?|pepper(?:corn|s)?|turmeric|haldi|cumin|jeera|coriander|dhania|cloves?|cinnamon|dalchini|cardamom|elaichi|asafoetida|hing|nutmeg|mace|star\s+anise|fennel|saunf|ajwain|carom|kalonji|nigella|bay\s+lea(?:f|ves)|tej\s+patta|saffron|kesar|paprika|cayenne|masala|spices?|guntur|byadgi|teja|sannam|amchur|mustard|fenugreek|methi)\b/i;

const FRUITS_VEGETABLES_RE =
  /\b(?:mangoe?s?|avakaya|totapuri|lemons?|limes?|citron|amla|gooseberr(?:y|ies)|usirikaya|tomato(?:es)?|gongura|sorrel|tamarind|ginger|garlic|onions?|shallots?|carrots?|radish|cauliflower|turnip|beetroot|brinjal|eggplant|aubergine|okra|bhindi|drumstick|moringa|bitter\s+gourd|karela|bottle\s+gourd|ridge\s+gourd|ivy\s+gourd|tindora|dondakaya|cucumber|pumpkin|papaya|jackfruit|pineapple|apples?|dates|plums?|starfruit|karonda|cranberr(?:y|ies)|bilimbi|hog\s+plum|ambarella|cabbage|potato(?:es)?|yam|lotus\s+stem|bamboo\s+shoot|peas?|beans|vegetables?|fruits?)\b/i;

export function suggestIngredientCategory(ingredientName?: string | null): IngredientCategory | null {
  const cleaned = normalizeText(ingredientName);
  if (!cleaned) return null;

  if (OIL_MEDIUM_RE.test(cleaned)) {
    return 'Oils & Mediums';
  }
  if (MEAT_POULTRY_RE.test(cleaned)) {
    return 'Meat & Poultry';
  }
  if (FRUIT_VEG_SPECIAL_RE.test(cleaned)) {
    return 'Fruits & Vegetables';
  }
  if (HERB_SALT_JAGGERY_RE.test(cleaned)) {
    return 'Salt, Jaggery & Herbs';
  }
  if (PULSES_SEEDS_RE.test(cleaned)) {
    return 'Pulses & Seeds';
  }
  if (SPICES_CHILLIES_RE.test(cleaned)) {
    return 'Spices & Chillies';
  }
  if (FRUITS_VEGETABLES_RE.test(cleaned)) {
    return 'Fruits & Vegetables';
  }

  return null;
}

export function resolveCategoryOnIngredientNameChange(
  ingredientName: string,
  state: CategorySelectionState
): CategorySelectionState {
  const trimmed = normalizeText(ingredientName);
  if (!trimmed) {
    return {
      category: state.category,
      lastSuggestedCategory: null,
      isManualOverride: false,
    };
  }

  const suggested = suggestIngredientCategory(trimmed);
  if (!suggested) {
    return state;
  }

  if (!state.isManualOverride || suggested !== state.lastSuggestedCategory) {
    return {
      category: suggested,
      lastSuggestedCategory: suggested,
      isManualOverride: false,
    };
  }

  return state;
}

export function applyManualCategorySelection(
  selectedCategory: string,
  currentIngredientName: string
): CategorySelectionState {
  const suggested = suggestIngredientCategory(currentIngredientName);
  return {
    category: selectedCategory,
    lastSuggestedCategory: suggested,
    isManualOverride: selectedCategory !== suggested,
  };
}

export const QUALITY_GRADE_OPTIONS = [
  'Grade A',
  'Grade B',
  'Grade C',
  'Custom Grade',
] as const;

export const STOCK_STATUS_OPTIONS: SupplierHubStockStatus[] = [
  'Available',
  'Reserved',
  'Sold Out',
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type SupplierHubMeasurementUnit = 'KG' | 'Liters';

export function normalizeText(value?: string | null): string {
  return String(value ?? '').trim();
}

export function isLiquidIngredientCategory(category?: string | null): boolean {
  const normalized = normalizeText(category).toLowerCase();
  return normalized === 'oils & mediums' || normalized.includes('oil');
}

export function getIngredientUnitMeta(category?: string | null): {
  unit: SupplierHubMeasurementUnit;
  shortUnit: 'kg' | 'L';
  singularLabel: 'KG' | 'Liter';
  pluralLabel: 'KG' | 'Liters';
} {
  if (isLiquidIngredientCategory(category)) {
    return {
      unit: 'Liters',
      shortUnit: 'L',
      singularLabel: 'Liter',
      pluralLabel: 'Liters',
    };
  }
  return {
    unit: 'KG',
    shortUnit: 'kg',
    singularLabel: 'KG',
    pluralLabel: 'KG',
  };
}

export function computeStockLeft(availableQty: number, soldQty: number): number {
  const avail = Number(availableQty);
  const sold = Number(soldQty);
  const safeAvail = Number.isFinite(avail) ? avail : 0;
  const safeSold = Number.isFinite(sold) ? sold : 0;
  return Math.max(0, Math.round((safeAvail - safeSold) * 100) / 100);
}

export function validateGodownInput(input: GodownInput): { ok: true; data: Required<GodownInput> } | { ok: false; error: string } {
  const godownName = normalizeText(input.godownName);
  const address = normalizeText(input.address);
  const city = normalizeText(input.city);
  const state = normalizeText(input.state);
  const postalCode = normalizeText(input.postalCode);

  if (godownName.length < 2) {
    return { ok: false, error: 'Godown / Warehouse Name is required (minimum 2 characters).' };
  }
  if (address.length < 3) {
    return { ok: false, error: 'Godown Location / Full Address is required.' };
  }
  if (city.length < 2) {
    return { ok: false, error: 'City is mandatory for physical godown stock location.' };
  }
  if (state.length < 2) {
    return { ok: false, error: 'State is mandatory for physical godown stock location.' };
  }
  if (postalCode && !/^[A-Za-z0-9\s-]{4,10}$/.test(postalCode)) {
    return { ok: false, error: 'Postal Code format is invalid.' };
  }

  return {
    ok: true,
    data: { godownName, address, city, state, postalCode },
  };
}

export function validateIngredientInput(
  input: IngredientListingInput
): { ok: true; data: IngredientListingInput & { stockStatus: SupplierHubStockStatus } } | { ok: false; error: string } {
  const ingredientName = normalizeText(input.ingredientName);
  const ingredientCategory = normalizeText(input.ingredientCategory);
  const qualityGrade = normalizeText(input.qualityGrade);
  const customQualitySpecs = normalizeText(input.customQualitySpecs);
  const availableFromDate = normalizeText(input.availableFromDate);
  const godownName = normalizeText(input.godownName);
  const godownAddress = normalizeText(input.godownAddress);
  const city = normalizeText(input.city);
  const state = normalizeText(input.state);
  const postalCode = normalizeText(input.postalCode);
  const description = normalizeText(input.description);

  if (ingredientName.length < 2) {
    return { ok: false, error: 'Ingredient Name is required (minimum 2 characters).' };
  }
  if (ingredientCategory.length < 2) {
    return { ok: false, error: 'Ingredient Category is required.' };
  }

  const unitMeta = getIngredientUnitMeta(ingredientCategory);
  const rawQty = Number(input.availableQuantityKg);
  if (!Number.isFinite(rawQty) || rawQty < 0) {
    return { ok: false, error: `Available Quantity (${unitMeta.pluralLabel}) must be zero or greater.` };
  }
  const availableQuantityKg = Math.round(rawQty * 100) / 100;

  if (qualityGrade.length < 2) {
    return { ok: false, error: 'Quality Grade is required.' };
  }
  if (qualityGrade === 'Custom Grade' && customQualitySpecs.length < 3) {
    return { ok: false, error: 'Custom Quality Specifications are required when Custom Grade is selected.' };
  }

  let pricePerKg: number | null = null;
  if (input.pricePerKg !== undefined && input.pricePerKg !== null && String(input.pricePerKg) !== '') {
    const parsedPrice = Number(input.pricePerKg);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      return { ok: false, error: `Price per ${unitMeta.singularLabel} must be greater than zero when provided.` };
    }
    pricePerKg = Math.round(parsedPrice * 100) / 100;
  }

  if (!ISO_DATE_RE.test(availableFromDate)) {
    return { ok: false, error: 'Available From Date must be in YYYY-MM-DD format.' };
  }

  const godownCheck = validateGodownInput({
    godownName,
    address: godownAddress,
    city,
    state,
    postalCode,
  });
  if (!godownCheck.ok) {
    return godownCheck;
  }

  const requestedStatus: SupplierHubStockStatus =
    input.stockStatus && STOCK_STATUS_OPTIONS.includes(input.stockStatus)
      ? input.stockStatus
      : 'Available';

  const normalizedStatus: SupplierHubStockStatus =
    availableQuantityKg <= 0 || requestedStatus === 'Sold Out'
      ? 'Sold Out'
      : requestedStatus;

  const finalQty = normalizedStatus === 'Sold Out' ? 0 : availableQuantityKg;

  const imageUrls: IngredientImageItem[] = Array.isArray(input.imageUrls)
    ? input.imageUrls
        .filter((img) => img && typeof img.url === 'string' && img.url.trim().length > 0)
        .map((img) => ({
          path: normalizeText(img.path),
          url: normalizeText(img.url),
          name: normalizeText(img.name) || undefined,
        }))
    : [];

  return {
    ok: true,
    data: {
      ingredientName,
      ingredientCategory,
      availableQuantityKg: finalQty,
      qualityGrade,
      customQualitySpecs,
      pricePerKg,
      availableFromDate,
      godownId: normalizeText(input.godownId) || undefined,
      godownName: godownCheck.data.godownName,
      godownAddress: godownCheck.data.address,
      city: godownCheck.data.city,
      state: godownCheck.data.state,
      postalCode: godownCheck.data.postalCode,
      description,
      imageUrls,
      stockStatus: normalizedStatus,
    },
  };
}

export function validateRequirementInput(
  input: ManufacturerRequirementInput,
  listing: Pick<
    SupplierHubIngredient,
    'id' | 'availableQuantityKg' | 'stockStatus' | 'isActive' | 'qualityGrade'
  > & { ingredientCategory?: string; soldQuantityKg?: number }
): { ok: true; data: ManufacturerRequirementInput } | { ok: false; error: string } {
  const unitMeta = getIngredientUnitMeta(listing.ingredientCategory);
  const stockLeft = computeStockLeft(listing.availableQuantityKg, listing.soldQuantityKg ?? 0);
  if (!listing.isActive || listing.stockStatus === 'Sold Out' || stockLeft <= 0) {
    return {
      ok: false,
      error: 'This ingredient listing is currently Sold Out or has no stock left and cannot accept procurement requests.',
    };
  }

  const qty = Number(input.requiredQuantityKg);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: `Required Quantity (${unitMeta.pluralLabel}) must be greater than zero.` };
  }
  if (qty > stockLeft) {
    return {
      ok: false,
      error: `Requested quantity (${qty} ${unitMeta.shortUnit}) exceeds stock left (${stockLeft} ${unitMeta.shortUnit}).`,
    };
  }

  const desiredPurchaseDate = normalizeText(input.desiredPurchaseDate);
  const desiredDeliveryDate = normalizeText(input.desiredDeliveryDate);
  if (!ISO_DATE_RE.test(desiredPurchaseDate)) {
    return { ok: false, error: 'Desired Purchase Date must be in YYYY-MM-DD format.' };
  }
  if (!ISO_DATE_RE.test(desiredDeliveryDate)) {
    return { ok: false, error: 'Desired Delivery Date must be in YYYY-MM-DD format.' };
  }
  if (desiredDeliveryDate < desiredPurchaseDate) {
    return { ok: false, error: 'Desired Delivery Date cannot be earlier than Desired Purchase Date.' };
  }

  const manufacturerDeliveryLocation = normalizeText(input.manufacturerDeliveryLocation);
  if (manufacturerDeliveryLocation.length < 3) {
    return { ok: false, error: 'Manufacturer Delivery Location is required.' };
  }

  return {
    ok: true,
    data: {
      ingredientListingId: listing.id,
      requiredQuantityKg: Math.round(qty * 100) / 100,
      desiredPurchaseDate,
      desiredDeliveryDate,
      requiredQualityGrade: normalizeText(input.requiredQualityGrade) || listing.qualityGrade,
      manufacturerDeliveryLocation,
      additionalRequirements: normalizeText(input.additionalRequirements),
    },
  };
}

export function filterAndSortHubIngredients(
  listings: SupplierHubIngredient[],
  filter: IngredientFilterInput = {}
): SupplierHubIngredient[] {
  const search = normalizeText(filter.search).toLowerCase();
  const category = normalizeText(filter.category).toLowerCase();
  const qualityGrade = normalizeText(filter.qualityGrade).toLowerCase();
  const city = normalizeText(filter.city).toLowerCase();
  const state = normalizeText(filter.state).toLowerCase();
  const minAvail = filter.minAvailableKg != null ? Number(filter.minAvailableKg) : 0;
  const maxPrice = filter.maxPricePerKg != null ? Number(filter.maxPricePerKg) : null;
  const includeSoldOut = filter.includeSoldOut !== false;

  const filtered = listings.filter((item) => {
    if (!item.isActive) return false;
    const stockLeft = computeStockLeft(item.availableQuantityKg, item.soldQuantityKg);
    if (!includeSoldOut && (item.stockStatus === 'Sold Out' || stockLeft <= 0)) {
      return false;
    }
    if (search) {
      const hay = `${item.ingredientName} ${item.ingredientCategory} ${item.supplierBusinessName} ${item.godownName} ${item.city} ${item.state}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (category && category !== 'all') {
      if (item.ingredientCategory.toLowerCase() !== category) return false;
    }
    if (qualityGrade && qualityGrade !== 'all') {
      if (!item.qualityGrade.toLowerCase().includes(qualityGrade)) return false;
    }
    if (minAvail > 0 && stockLeft < minAvail) {
      return false;
    }
    if (city && !item.city.toLowerCase().includes(city)) {
      return false;
    }
    if (state && !item.state.toLowerCase().includes(state)) {
      return false;
    }
    if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice > 0) {
      if (item.pricePerKg !== null && item.pricePerKg > maxPrice) return false;
    }
    return true;
  });

  const sortBy = filter.sortBy || 'newest';
  return [...filtered].sort((a, b) => {
    if (sortBy === 'lowest_price') {
      const aPrice = a.pricePerKg ?? Number.MAX_SAFE_INTEGER;
      const bPrice = b.pricePerKg ?? Number.MAX_SAFE_INTEGER;
      if (aPrice !== bPrice) return aPrice - bPrice;
    } else if (sortBy === 'highest_stock') {
      const bLeft = computeStockLeft(b.availableQuantityKg, b.soldQuantityKg);
      const aLeft = computeStockLeft(a.availableQuantityKg, a.soldQuantityKg);
      if (bLeft !== aLeft) {
        return bLeft - aLeft;
      }
    }
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

export interface LocationAvailabilityComparisonRow {
  city: string;
  state: string;
  suppliersCount: number;
  listingsCount: number;
  totalAvailableKg: number;
  lowestPricePerKg: number | null;
}

export function buildLocationComparison(
  listings: SupplierHubIngredient[]
): LocationAvailabilityComparisonRow[] {
  const byCityState = new Map<
    string,
    {
      city: string;
      state: string;
      suppliers: Set<string>;
      listingsCount: number;
      totalAvailableKg: number;
      lowestPricePerKg: number | null;
    }
  >();

  for (const item of listings) {
    const stockLeft = computeStockLeft(item.availableQuantityKg, item.soldQuantityKg);
    if (!item.isActive || stockLeft <= 0 || item.stockStatus === 'Sold Out') {
      continue;
    }
    const key = `${item.city.trim().toLowerCase()}||${item.state.trim().toLowerCase()}`;
    const existing = byCityState.get(key) ?? {
      city: item.city.trim(),
      state: item.state.trim(),
      suppliers: new Set<string>(),
      listingsCount: 0,
      totalAvailableKg: 0,
      lowestPricePerKg: null,
    };
    existing.suppliers.add(item.supplierUserId);
    existing.listingsCount += 1;
    existing.totalAvailableKg += stockLeft;
    if (
      item.pricePerKg !== null &&
      (existing.lowestPricePerKg === null || item.pricePerKg < existing.lowestPricePerKg)
    ) {
      existing.lowestPricePerKg = item.pricePerKg;
    }
    byCityState.set(key, existing);
  }

  return Array.from(byCityState.values())
    .map((entry) => ({
      city: entry.city,
      state: entry.state,
      suppliersCount: entry.suppliers.size,
      listingsCount: entry.listingsCount,
      totalAvailableKg: Math.round(entry.totalAvailableKg * 100) / 100,
      lowestPricePerKg: entry.lowestPricePerKg,
    }))
    .sort((a, b) => b.totalAvailableKg - a.totalAvailableKg);
}

export function computeSupplierDashboardMetrics(
  godowns: SupplierGodown[],
  listings: SupplierHubIngredient[],
  requirements: ManufacturerHubRequirement[]
): SupplierHubDashboardMetrics {
  const activeListings = listings.filter((l) => l.isActive && l.stockStatus !== 'Sold Out');
  const distinctIngredients = new Set(
    listings.filter((l) => l.isActive).map((l) => l.ingredientName.trim().toLowerCase())
  );

  return {
    activeListingsCount: activeListings.length,
    totalAvailableKg: Math.round(
      listings.filter((l) => l.isActive).reduce((sum, l) => sum + Number(l.availableQuantityKg || 0), 0) * 100
    ) / 100,
    distinctIngredientsCount: distinctIngredients.size,
    reservedStockKg: Math.round(
      listings.reduce((sum, l) => sum + Number(l.reservedQuantityKg || 0), 0) * 100
    ) / 100,
    soldOutCount: listings.filter((l) => l.stockStatus === 'Sold Out' || l.availableQuantityKg === 0).length,
    incomingEnquiriesCount: requirements.filter((r) => r.status === 'pending' || r.status === 'in_discussion').length,
    activeGodownsCount: godowns.filter((g) => g.isActive).length,
  };
}

export function canAccessPrivateConversation(
  conversation: { manufacturerUserId?: string; supplierUserId?: string },
  callerUserId?: string | null
): boolean {
  const uid = normalizeText(callerUserId);
  if (!uid) return false;
  return (
    normalizeText(conversation.manufacturerUserId) === uid ||
    normalizeText(conversation.supplierUserId) === uid
  );
}
