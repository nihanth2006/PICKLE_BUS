import type {
  CustomerProduct,
  ProductTasteAttributeValues,
  ProductTasteAttributes,
  ProductSizeOption,
  TasteProfile,
  TasteIngredient,
} from '@/types';

const HEAT_RANK: Record<TasteProfile['heatLevel'], number> = {
  Mild: 0,
  Medium: 1,
  Spicy: 2,
  'Extra spicy': 3,
};

const TANG_RANK: Record<ProductTasteAttributeValues['tanginess'], number> = {
  Mild: 0,
  Balanced: 1,
  Sharp: 2,
};

const TASTE_WEIGHTS = {
  spice: 25,
  tanginess: 20,
  oil: 15,
  ingredients: 25,
  garlic: 15,
} as const;

export interface TasteRecommendation {
  product: CustomerProduct;
  matchPercentage: number;
  reasons: string[];
  selectedSize: ProductSizeOption;
  preferredSizeAvailable: boolean;
}

export interface TasteRecommendationResults {
  recommendations: TasteRecommendation[];
  preferredSizeAvailable: boolean;
  hasPerfectTasteMatch: boolean;
}

function canonicalIngredient(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
  if (['chilli', 'chili', 'green chilli', 'red chilli'].includes(normalized)) return 'chilli';
  if (['amla', 'gooseberry'].includes(normalized)) return 'amla';
  if (['lemon', 'lime', 'citron'].includes(normalized)) return 'citrus';
  if (normalized === 'ripe mango') return 'mango';
  return normalized;
}

function profileIngredients(profile: TasteProfile): string[] {
  return [...new Set(profile.favouriteBase.map(canonicalIngredient))];
}

function attributeIngredients(attributes: ProductTasteAttributeValues): string[] {
  return [...new Set(attributes.heroIngredients.map(canonicalIngredient).filter(Boolean))];
}

function sizeInGrams(label: string): number | undefined {
  const normalized = label.toLowerCase().replace(/\s/g, '');
  if (normalized === '1kg' || normalized === '1000g') return 1000;
  const grams = normalized.match(/^(\d+(?:\.\d+)?)(g|kg)$/);
  if (!grams) return undefined;
  return Number(grams[1]) * (grams[2] === 'kg' ? 1000 : 1);
}

function productSizes(product: CustomerProduct): ProductSizeOption[] {
  if (product.sizes.length > 0) return product.sizes;
  const grams = sizeInGrams(product.weightLabel);
  if (grams === undefined) return [];
  return [{ label: product.weightLabel, grams, price: product.price }];
}

function matchingSize(
  sizes: ProductSizeOption[],
  preferredLabel: TasteProfile['jarSize']
): ProductSizeOption | undefined {
  const preferredGrams = sizeInGrams(preferredLabel);
  return sizes.find(
    (size) =>
      size.label.trim().toLowerCase() === preferredLabel.toLowerCase() ||
      (preferredGrams !== undefined && size.grams === preferredGrams)
  );
}

function closestSize(
  sizes: ProductSizeOption[],
  preferredLabel: TasteProfile['jarSize']
): ProductSizeOption | undefined {
  const preferredGrams = sizeInGrams(preferredLabel);
  if (preferredGrams === undefined || sizes.length === 0) return undefined;
  return [...sizes].sort(
    (first, second) =>
      Math.abs(first.grams - preferredGrams) - Math.abs(second.grams - preferredGrams)
  )[0];
}

export function isProductTasteAttributes(value: unknown): value is ProductTasteAttributes {
  const parsed = parseProductTasteAttributeValues(value);
  if (!parsed || !value || typeof value !== 'object') return false;
  const attributes = value as Record<string, unknown>;
  return (
    ['suggested', 'verified'].includes(String(attributes.verificationStatus))
  );
}

export function parseProductTasteAttributes(value: unknown): ProductTasteAttributes | undefined {
  const parsed = parseProductTasteAttributeValues(value);
  if (!parsed || !value || typeof value !== 'object') return undefined;
  const attributes = value as Record<string, unknown>;
  if (!['suggested', 'verified'].includes(String(attributes.verificationStatus))) return undefined;
  return {
    ...parsed,
    verificationStatus: attributes.verificationStatus as ProductTasteAttributes['verificationStatus'],
    verifiedAt: typeof attributes.verifiedAt === 'string' ? attributes.verifiedAt : undefined,
  };
}

export function parseProductTasteAttributeValues(
  value: unknown
): ProductTasteAttributeValues | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const attributes = value as Record<string, unknown>;
  if (
    !['Mild', 'Medium', 'Spicy', 'Extra spicy'].includes(String(attributes.spiceLevel)) ||
    !['Mild', 'Balanced', 'Sharp'].includes(String(attributes.tanginess)) ||
    !['Sesame', 'Groundnut', 'Mustard'].includes(String(attributes.oilBase)) ||
    !Array.isArray(attributes.heroIngredients) ||
    !attributes.heroIngredients.every((ingredient) => typeof ingredient === 'string') ||
    typeof attributes.containsGarlic !== 'boolean'
  ) {
    return undefined;
  }
  return {
    spiceLevel: attributes.spiceLevel as ProductTasteAttributeValues['spiceLevel'],
    tanginess: attributes.tanginess as ProductTasteAttributeValues['tanginess'],
    oilBase: attributes.oilBase as ProductTasteAttributeValues['oilBase'],
    heroIngredients: attributes.heroIngredients as string[],
    containsGarlic: attributes.containsGarlic,
  };
}

export function parseTasteProfile(value: unknown): TasteProfile | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const profile = value as Record<string, unknown>;
  const allowedIngredients: TasteIngredient[] = [
    'Mango',
    'Gongura',
    'Lemon',
    'Amla',
    'Chilli',
    'Tomato',
  ];
  const favouriteBases = Array.isArray(profile.favouriteBase)
    ? profile.favouriteBase
    : [profile.favouriteBase];
  if (
    !['Mild', 'Medium', 'Spicy', 'Extra spicy'].includes(String(profile.heatLevel)) ||
    !['Mildly tangy', 'Balanced', 'Sharp & sour'].includes(String(profile.tanginess)) ||
    !['Sesame oil', 'Groundnut oil', 'Mustard oil'].includes(String(profile.oilBase)) ||
    favouriteBases.length === 0 ||
    !favouriteBases.every(
      (ingredient): ingredient is TasteIngredient =>
        typeof ingredient === 'string' && allowedIngredients.includes(ingredient as TasteIngredient)
    ) ||
    !['With garlic', 'No garlic / Jain'].includes(String(profile.garlicPreference)) ||
    !['250 g', '500 g', '1 kg'].includes(String(profile.jarSize))
  ) {
    return undefined;
  }
  return {
    heatLevel: profile.heatLevel as TasteProfile['heatLevel'],
    tanginess: profile.tanginess as TasteProfile['tanginess'],
    oilBase: profile.oilBase as TasteProfile['oilBase'],
    favouriteBase: favouriteBases as TasteProfile['favouriteBase'],
    garlicPreference: profile.garlicPreference as TasteProfile['garlicPreference'],
    jarSize: profile.jarSize as TasteProfile['jarSize'],
  };
}

function getScore(
  product: CustomerProduct,
  preference: TasteProfile,
  attributes: ProductTasteAttributeValues
): { points: number; reasons: string[] } {
  const spiceMatch =
    1 -
    Math.abs(HEAT_RANK[preference.heatLevel] - HEAT_RANK[attributes.spiceLevel]) /
      (Object.keys(HEAT_RANK).length - 1);
  const preferredTanginess =
    preference.tanginess === 'Mildly tangy'
      ? 'Mild'
      : preference.tanginess === 'Sharp & sour'
        ? 'Sharp'
        : 'Balanced';
  const tanginessMatch =
    1 -
    Math.abs(TANG_RANK[preferredTanginess] - TANG_RANK[attributes.tanginess]) /
      (Object.keys(TANG_RANK).length - 1);
  const preferredOil = preference.oilBase.replace(' oil', '');
  const oilMatch = preferredOil === attributes.oilBase ? 1 : 0;
  const preferredIngredients = profileIngredients(preference);
  const availableIngredients = attributeIngredients(attributes);
  const ingredientMatches = preferredIngredients.filter((ingredient) =>
    availableIngredients.includes(ingredient)
  ).length;
  const ingredientMatch =
    preferredIngredients.length === 0 ? 0 : ingredientMatches / preferredIngredients.length;
  const garlicMatch =
    (preference.garlicPreference === 'With garlic') === attributes.containsGarlic ? 1 : 0;

  const points =
    spiceMatch * TASTE_WEIGHTS.spice +
    tanginessMatch * TASTE_WEIGHTS.tanginess +
    oilMatch * TASTE_WEIGHTS.oil +
    ingredientMatch * TASTE_WEIGHTS.ingredients +
    garlicMatch * TASTE_WEIGHTS.garlic;

  const reasons = [
    spiceMatch === 1
      ? 'Your preferred heat level'
      : spiceMatch > 0
        ? 'A similar heat level'
        : `A ${attributes.spiceLevel.toLowerCase()} heat level`,
    tanginessMatch === 1
      ? 'Your preferred tanginess'
      : tanginessMatch > 0
        ? 'A similar tanginess'
        : `${attributes.tanginess.toLowerCase()} tanginess`,
    oilMatch === 1 ? `${attributes.oilBase} oil` : `${attributes.oilBase} oil instead`,
    ingredientMatch > 0
      ? `${attributes.heroIngredients.join(', ')} ingredient match`
      : `${attributes.heroIngredients.join(', ')} as a different ingredient`,
    garlicMatch === 1
      ? attributes.containsGarlic
        ? 'Contains garlic, as preferred'
        : 'Garlic-free, as preferred'
      : attributes.containsGarlic
        ? 'Contains garlic'
        : 'Garlic-free',
  ];

  return { points: Math.round(points), reasons };
}

export function rankTasteProducts(
  products: CustomerProduct[],
  preference: TasteProfile
): TasteRecommendationResults {
  const ranked = products
    .filter((product) => product.isAvailable)
    .map((product) => {
      const attributes = product.tasteAttributes;
      if (!isProductTasteAttributes(attributes)) {
        throw new Error(`Missing or invalid taste attributes for ${product.name}`);
      }
      const sizes = productSizes(product);
      if (sizes.length === 0) {
        throw new Error(`No jar sizes or prices are available for ${product.name}`);
      }
      const matchedSize = matchingSize(sizes, preference.jarSize);
      const selectedSize = matchedSize ?? closestSize(sizes, preference.jarSize);
      if (!selectedSize) {
        throw new Error(`Unable to select an available jar size for ${product.name}`);
      }
      const { points, reasons } = getScore(product, preference, attributes);
      return {
        product,
        matchPercentage: points,
        reasons,
        selectedSize,
        preferredSizeAvailable: Boolean(matchedSize),
      };
    });

  const exactSizeMatches = ranked.filter((item) => item.preferredSizeAvailable);
  const recommendations = exactSizeMatches.length > 0 ? exactSizeMatches : ranked;
  recommendations.sort(
    (first, second) =>
      second.matchPercentage - first.matchPercentage ||
      first.product.name.localeCompare(second.product.name)
  );

  return {
    recommendations,
    preferredSizeAvailable: exactSizeMatches.length > 0,
    hasPerfectTasteMatch: recommendations.some((item) => item.matchPercentage === 100),
  };
}
