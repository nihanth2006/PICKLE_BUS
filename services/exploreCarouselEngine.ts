import { CustomerProduct } from '@/types';

/**
 * Exact 56 PicklePro varieties in the canonical Explore carousel order.
 * Do not rename, remove, duplicate, or alter spelling.
 */
export const EXACT_56_PICKLE_NAMES: readonly string[] = [
  'Chicken Pickle',
  'Gongura Chicken Pickle',
  'Gongura Pickle',
  'Boneless Chicken Pickle',
  'Garlic Pickle',
  'Andhra Avakaya',
  'Mutton Pickle',
  'Garlic Mango Pickle',
  'Mango Thokku',
  'Pandu Mirchi Pickle',
  'Prawn Pickle',
  'Gongura Garlic Pickle',
  'Ginger Pickle',
  'Gongura Prawn Pickle',
  'Classic Lemon Pickle',
  'Sweet Mango Pickle',
  'Green Mango Thokku',
  'Fish Pickle',
  'Red Chilli Pickle',
  'Nalla Karam Pickle',
  'Andhra Tomato Pickle',
  'Gongura Mango Pickle',
  'Magaya Pickle',
  'Usirikaya Niluva Pickle',
  'Cut Mango Pickle',
  'Green Chilli Pickle',
  'Pulihora Gongura Pickle',
  'Mango Ginger Pickle',
  'Mixed Vegetable Pickle',
  'Dosakaya Pickle',
  'Spicy Lemon Pickle',
  'Tamarind Pickle',
  'Curry Leaves Pickle',
  'Amla Heritage Pickle',
  'Ripe Mango Pickle',
  'Kakarakaya Pickle',
  'Stuffed Chilli Pickle',
  'Mint Pickle',
  'Sweet Lemon Pickle',
  'Jackfruit Pickle',
  'Coriander Pickle',
  'Curd Chilli Pickle',
  'Cauliflower Pickle',
  'Citron Pickle',
  'Onion Pickle',
  'Carrot Pickle',
  'Drumstick Pickle',
  'Lime Pickle',
  'Beetroot Pickle',
  'Gooseberry Pickle',
  'Cucumber Pickle',
  'Orange Peel Pickle',
  'Wood Apple Pickle',
  'Radish Pickle',
  'Indian Olive Pickle',
  'Mixed Fruit Pickle',
] as const;

export interface PickleJarVisualProfile {
  /** Base glass tint matching the natural pickle filling */
  fillDeep: string;
  /** Rich oil & spice mid-tone visible through glass */
  fillMid: string;
  /** Bright ingredient highlight inside glass */
  fillAccent: string;
  /** Decorative botanical/spice dot accent on cream label */
  labelAccent: string;
  /** Short ingredient cue color */
  oilGlow: string;
}

const DEFAULT_JAR_VISUAL: PickleJarVisualProfile = {
  fillDeep: '#7A1B0E',
  fillMid: '#B83214',
  fillAccent: '#E36B24',
  labelAccent: '#A8161A',
  oilGlow: 'rgba(242, 165, 58, 0.45)',
};

const VISUAL_PROFILES_BY_NAME: Record<string, PickleJarVisualProfile> = {
  'Chicken Pickle': {
    fillDeep: '#6A140B',
    fillMid: '#A62812',
    fillAccent: '#D95A22',
    labelAccent: '#9E1B16',
    oilGlow: 'rgba(232, 92, 34, 0.50)',
  },
  'Gongura Chicken Pickle': {
    fillDeep: '#3E2B10',
    fillMid: '#6E3514',
    fillAccent: '#58782B',
    labelAccent: '#2E5E24',
    oilGlow: 'rgba(186, 126, 42, 0.46)',
  },
  'Gongura Pickle': {
    fillDeep: '#1E3818',
    fillMid: '#3C5F24',
    fillAccent: '#A6341B',
    labelAccent: '#1E5B2A',
    oilGlow: 'rgba(130, 178, 72, 0.42)',
  },
  'Boneless Chicken Pickle': {
    fillDeep: '#6E180C',
    fillMid: '#B23318',
    fillAccent: '#E0742E',
    labelAccent: '#9E1B16',
    oilGlow: 'rgba(236, 110, 44, 0.50)',
  },
  'Garlic Pickle': {
    fillDeep: '#7A200E',
    fillMid: '#BA3F16',
    fillAccent: '#F0CFA0',
    labelAccent: '#B54218',
    oilGlow: 'rgba(245, 192, 98, 0.48)',
  },
  'Andhra Avakaya': {
    fillDeep: '#84140B',
    fillMid: '#C72C12',
    fillAccent: '#8FA832',
    labelAccent: '#A8161A',
    oilGlow: 'rgba(242, 98, 34, 0.52)',
  },
  'Mutton Pickle': {
    fillDeep: '#4B120A',
    fillMid: '#852414',
    fillAccent: '#BA4B1E',
    labelAccent: '#7A1612',
    oilGlow: 'rgba(210, 88, 38, 0.46)',
  },
  'Garlic Mango Pickle': {
    fillDeep: '#7C1E0C',
    fillMid: '#BE3A16',
    fillAccent: '#E5C68A',
    labelAccent: '#A82616',
    oilGlow: 'rgba(242, 148, 52, 0.48)',
  },
  'Mango Thokku': {
    fillDeep: '#8C280B',
    fillMid: '#CC4E14',
    fillAccent: '#E89B2E',
    labelAccent: '#B83D12',
    oilGlow: 'rgba(246, 166, 52, 0.50)',
  },
  'Pandu Mirchi Pickle': {
    fillDeep: '#8C0D0A',
    fillMid: '#D41E14',
    fillAccent: '#FF542E',
    labelAccent: '#B81414',
    oilGlow: 'rgba(255, 78, 42, 0.54)',
  },
  'Prawn Pickle': {
    fillDeep: '#7D190E',
    fillMid: '#C6381C',
    fillAccent: '#F28A54',
    labelAccent: '#B52B18',
    oilGlow: 'rgba(245, 126, 66, 0.52)',
  },
  'Gongura Garlic Pickle': {
    fillDeep: '#243C1A',
    fillMid: '#4A6126',
    fillAccent: '#E8C994',
    labelAccent: '#245828',
    oilGlow: 'rgba(164, 178, 84, 0.44)',
  },
  'Ginger Pickle': {
    fillDeep: '#6B2B0D',
    fillMid: '#A64D16',
    fillAccent: '#E3B056',
    labelAccent: '#9A4816',
    oilGlow: 'rgba(232, 168, 66, 0.48)',
  },
  'Gongura Prawn Pickle': {
    fillDeep: '#352C14',
    fillMid: '#6E3E1C',
    fillAccent: '#E07442',
    labelAccent: '#2C5C26',
    oilGlow: 'rgba(218, 124, 58, 0.48)',
  },
  'Classic Lemon Pickle': {
    fillDeep: '#8A5608',
    fillMid: '#C98A14',
    fillAccent: '#F5CF4A',
    labelAccent: '#B87A10',
    oilGlow: 'rgba(248, 206, 74, 0.52)',
  },
  'Sweet Mango Pickle': {
    fillDeep: '#8E4108',
    fillMid: '#C86E12',
    fillAccent: '#F2B23A',
    labelAccent: '#B86210',
    oilGlow: 'rgba(246, 186, 62, 0.50)',
  },
  'Green Mango Thokku': {
    fillDeep: '#5C5410',
    fillMid: '#997E18',
    fillAccent: '#B6C442',
    labelAccent: '#4A7222',
    oilGlow: 'rgba(198, 208, 72, 0.46)',
  },
  'Fish Pickle': {
    fillDeep: '#741C0E',
    fillMid: '#B5381A',
    fillAccent: '#DF7A3A',
    labelAccent: '#A62816',
    oilGlow: 'rgba(234, 124, 56, 0.48)',
  },
  'Red Chilli Pickle': {
    fillDeep: '#820B08',
    fillMid: '#C91A12',
    fillAccent: '#F24A24',
    labelAccent: '#B01412',
    oilGlow: 'rgba(245, 72, 42, 0.54)',
  },
  'Nalla Karam Pickle': {
    fillDeep: '#33120A',
    fillMid: '#5E2012',
    fillAccent: '#9E3818',
    labelAccent: '#631D12',
    oilGlow: 'rgba(180, 74, 38, 0.44)',
  },
  'Andhra Tomato Pickle': {
    fillDeep: '#8C150C',
    fillMid: '#CE2E18',
    fillAccent: '#F0683A',
    labelAccent: '#B82014',
    oilGlow: 'rgba(246, 98, 52, 0.52)',
  },
  'Gongura Mango Pickle': {
    fillDeep: '#304418',
    fillMid: '#686A22',
    fillAccent: '#C95422',
    labelAccent: '#2D6124',
    oilGlow: 'rgba(176, 178, 66, 0.46)',
  },
  'Magaya Pickle': {
    fillDeep: '#7E2B0A',
    fillMid: '#BA4F14',
    fillAccent: '#E29E32',
    labelAccent: '#A64612',
    oilGlow: 'rgba(238, 158, 54, 0.48)',
  },
  'Usirikaya Niluva Pickle': {
    fillDeep: '#6A4E10',
    fillMid: '#9E781E',
    fillAccent: '#C5B84B',
    labelAccent: '#567022',
    oilGlow: 'rgba(210, 192, 74, 0.46)',
  },
  'Cut Mango Pickle': {
    fillDeep: '#801C0C',
    fillMid: '#C23416',
    fillAccent: '#9CB23B',
    labelAccent: '#A82214',
    oilGlow: 'rgba(236, 112, 42, 0.48)',
  },
  'Green Chilli Pickle': {
    fillDeep: '#1E4A1A',
    fillMid: '#3C7E28',
    fillAccent: '#98CC48',
    labelAccent: '#1E6424',
    oilGlow: 'rgba(148, 212, 76, 0.48)',
  },
  'Pulihora Gongura Pickle': {
    fillDeep: '#2C3F16',
    fillMid: '#5A6D22',
    fillAccent: '#D9A228',
    labelAccent: '#2B5E22',
    oilGlow: 'rgba(212, 168, 54, 0.46)',
  },
  'Mango Ginger Pickle': {
    fillDeep: '#7E4A0E',
    fillMid: '#BA781A',
    fillAccent: '#ECC258',
    labelAccent: '#9E6214',
    oilGlow: 'rgba(242, 196, 86, 0.48)',
  },
  'Mixed Vegetable Pickle': {
    fillDeep: '#6E2B0E',
    fillMid: '#AE4E18',
    fillAccent: '#7FA836',
    labelAccent: '#8F3C14',
    oilGlow: 'rgba(224, 138, 54, 0.48)',
  },
  'Dosakaya Pickle': {
    fillDeep: '#805A0C',
    fillMid: '#BF9018',
    fillAccent: '#F0D254',
    labelAccent: '#A67812',
    oilGlow: 'rgba(244, 210, 78, 0.48)',
  },
  'Spicy Lemon Pickle': {
    fillDeep: '#8E280B',
    fillMid: '#CC5214',
    fillAccent: '#F0BD38',
    labelAccent: '#B53812',
    oilGlow: 'rgba(246, 152, 48, 0.50)',
  },
  'Tamarind Pickle': {
    fillDeep: '#471C0B',
    fillMid: '#783416',
    fillAccent: '#B35E24',
    labelAccent: '#6E2E12',
    oilGlow: 'rgba(196, 108, 46, 0.46)',
  },
  'Curry Leaves Pickle': {
    fillDeep: '#143B1B',
    fillMid: '#28642D',
    fillAccent: '#66A844',
    labelAccent: '#185A26',
    oilGlow: 'rgba(104, 186, 82, 0.46)',
  },
  'Amla Heritage Pickle': {
    fillDeep: '#5A4A10',
    fillMid: '#8F7B1E',
    fillAccent: '#BFD04E',
    labelAccent: '#4C6E22',
    oilGlow: 'rgba(196, 206, 78, 0.46)',
  },
  'Ripe Mango Pickle': {
    fillDeep: '#8E480A',
    fillMid: '#D47B14',
    fillAccent: '#F8BC32',
    labelAccent: '#BC6610',
    oilGlow: 'rgba(248, 186, 52, 0.52)',
  },
  'Kakarakaya Pickle': {
    fillDeep: '#363C12',
    fillMid: '#685E1A',
    fillAccent: '#9EA838',
    labelAccent: '#3D5E1E',
    oilGlow: 'rgba(168, 174, 62, 0.44)',
  },
  'Stuffed Chilli Pickle': {
    fillDeep: '#5C1E0B',
    fillMid: '#A63A14',
    fillAccent: '#689A2C',
    labelAccent: '#8F2612',
    oilGlow: 'rgba(218, 106, 44, 0.48)',
  },
  'Mint Pickle': {
    fillDeep: '#104422',
    fillMid: '#1F7A3B',
    fillAccent: '#58C46A',
    labelAccent: '#146B30',
    oilGlow: 'rgba(92, 204, 114, 0.48)',
  },
  'Sweet Lemon Pickle': {
    fillDeep: '#7C4D0A',
    fillMid: '#BD8016',
    fillAccent: '#F2C64C',
    labelAccent: '#A66C12',
    oilGlow: 'rgba(244, 198, 76, 0.50)',
  },
  'Jackfruit Pickle': {
    fillDeep: '#7A3E0C',
    fillMid: '#B86A18',
    fillAccent: '#E8B648',
    labelAccent: '#9E5414',
    oilGlow: 'rgba(238, 180, 72, 0.48)',
  },
  'Coriander Pickle': {
    fillDeep: '#15441C',
    fillMid: '#2D7832',
    fillAccent: '#72BD52',
    labelAccent: '#1B6626',
    oilGlow: 'rgba(116, 198, 86, 0.46)',
  },
  'Curd Chilli Pickle': {
    fillDeep: '#6B4818',
    fillMid: '#A87A32',
    fillAccent: '#E4CCA0',
    labelAccent: '#8E6222',
    oilGlow: 'rgba(228, 198, 134, 0.46)',
  },
  'Cauliflower Pickle': {
    fillDeep: '#7A3C10',
    fillMid: '#BA661E',
    fillAccent: '#F0DCB4',
    labelAccent: '#9E4E16',
    oilGlow: 'rgba(242, 196, 128, 0.46)',
  },
  'Citron Pickle': {
    fillDeep: '#785E0C',
    fillMid: '#B4941A',
    fillAccent: '#E6D454',
    labelAccent: '#8F7614',
    oilGlow: 'rgba(234, 212, 82, 0.48)',
  },
  'Onion Pickle': {
    fillDeep: '#691826',
    fillMid: '#A82E42',
    fillAccent: '#E48A9A',
    labelAccent: '#8C1E32',
    oilGlow: 'rgba(232, 126, 146, 0.48)',
  },
  'Carrot Pickle': {
    fillDeep: '#8A300A',
    fillMid: '#D25814',
    fillAccent: '#F89232',
    labelAccent: '#B84610',
    oilGlow: 'rgba(248, 146, 52, 0.52)',
  },
  'Drumstick Pickle': {
    fillDeep: '#364A16',
    fillMid: '#6E7A22',
    fillAccent: '#C46824',
    labelAccent: '#3D6220',
    oilGlow: 'rgba(188, 168, 64, 0.46)',
  },
  'Lime Pickle': {
    fillDeep: '#665C0C',
    fillMid: '#A49218',
    fillAccent: '#DCE04C',
    labelAccent: '#7C7412',
    oilGlow: 'rgba(222, 224, 78, 0.48)',
  },
  'Beetroot Pickle': {
    fillDeep: '#5C0B24',
    fillMid: '#96163E',
    fillAccent: '#D44872',
    labelAccent: '#801234',
    oilGlow: 'rgba(218, 72, 118, 0.50)',
  },
  'Gooseberry Pickle': {
    fillDeep: '#4E5412',
    fillMid: '#848C22',
    fillAccent: '#C6D456',
    labelAccent: '#486A22',
    oilGlow: 'rgba(202, 214, 86, 0.46)',
  },
  'Cucumber Pickle': {
    fillDeep: '#1E4D24',
    fillMid: '#3C823E',
    fillAccent: '#8ED276',
    labelAccent: '#226B2C',
    oilGlow: 'rgba(142, 212, 118, 0.46)',
  },
  'Orange Peel Pickle': {
    fillDeep: '#943A08',
    fillMid: '#DC6B12',
    fillAccent: '#FFA62E',
    labelAccent: '#C4560E',
    oilGlow: 'rgba(255, 166, 52, 0.52)',
  },
  'Wood Apple Pickle': {
    fillDeep: '#522C12',
    fillMid: '#8A4E22',
    fillAccent: '#C88A46',
    labelAccent: '#783E18',
    oilGlow: 'rgba(208, 146, 76, 0.46)',
  },
  'Radish Pickle': {
    fillDeep: '#7A3E14',
    fillMid: '#B86A24',
    fillAccent: '#F2E0C4',
    labelAccent: '#9A541C',
    oilGlow: 'rgba(240, 206, 148, 0.46)',
  },
  'Indian Olive Pickle': {
    fillDeep: '#3C4D14',
    fillMid: '#6E8222',
    fillAccent: '#B4C446',
    labelAccent: '#486A1E',
    oilGlow: 'rgba(182, 198, 74, 0.46)',
  },
  'Mixed Fruit Pickle': {
    fillDeep: '#7E2414',
    fillMid: '#C24A22',
    fillAccent: '#F0A838',
    labelAccent: '#A6361A',
    oilGlow: 'rgba(244, 166, 62, 0.50)',
  },
};

export function getJarVisualProfile(productName: string, category?: string): PickleJarVisualProfile {
  const exact = VISUAL_PROFILES_BY_NAME[productName.trim()];
  if (exact) return exact;
  const lower = `${productName} ${category ?? ''}`.toLowerCase();
  if (lower.includes('gongura') || lower.includes('mint') || lower.includes('coriander') || lower.includes('curry')) {
    return VISUAL_PROFILES_BY_NAME['Gongura Pickle'];
  }
  if (lower.includes('lemon') || lower.includes('lime') || lower.includes('citron')) {
    return VISUAL_PROFILES_BY_NAME['Classic Lemon Pickle'];
  }
  if (lower.includes('chicken') || lower.includes('mutton') || lower.includes('prawn') || lower.includes('fish')) {
    return VISUAL_PROFILES_BY_NAME['Chicken Pickle'];
  }
  if (lower.includes('garlic')) {
    return VISUAL_PROFILES_BY_NAME['Garlic Pickle'];
  }
  if (lower.includes('mango') || lower.includes('avakaya')) {
    return VISUAL_PROFILES_BY_NAME['Andhra Avakaya'];
  }
  return DEFAULT_JAR_VISUAL;
}

function normalizeNameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Aligns the live product catalogue (from Supabase `customer_products` or seed fallback)
 * to the exact 56 pickle varieties in the specified carousel order, preserving real
 * database product IDs, prices, sizes, images, descriptions, and availability.
 */
export function orderCatalogToExact56(products: CustomerProduct[]): CustomerProduct[] {
  const byName = new Map<string, CustomerProduct>();
  for (const product of products) {
    const key = normalizeNameKey(product.name);
    if (!byName.has(key)) {
      byName.set(key, product);
    }
  }

  const ordered: CustomerProduct[] = [];
  const usedIds = new Set<string>();

  for (const canonicalName of EXACT_56_PICKLE_NAMES) {
    const key = normalizeNameKey(canonicalName);
    const match = byName.get(key);
    if (match) {
      ordered.push(match);
      usedIds.add(match.id);
    }
  }

  // If the database ever contains extra custom products beyond the 56, keep them accessible
  // without breaking the 1..56 canonical order when all 56 exist.
  if (ordered.length < EXACT_56_PICKLE_NAMES.length) {
    for (const product of products) {
      if (!usedIds.has(product.id)) {
        ordered.push(product);
        usedIds.add(product.id);
      }
    }
  }

  return ordered;
}

export interface CarouselSearchResult {
  query: string;
  hasQuery: boolean;
  matches: Array<{ product: CustomerProduct; index: number }>;
  bestIndex: number | null;
  noMatch: boolean;
}

/**
 * Performs case-insensitive partial matching against canonical English name,
 * localized translated name, category, subtitle, and ingredients.
 * Prioritizes exact name > startsWith name > includes name > localized/metadata match.
 */
export function searchCarouselProducts(
  orderedProducts: CustomerProduct[],
  rawQuery: string,
  translateName?: (name: string) => string
): CarouselSearchResult {
  const query = rawQuery.trim();
  if (!query) {
    return {
      query: '',
      hasQuery: false,
      matches: [],
      bestIndex: null,
      noMatch: false,
    };
  }

  const needle = query.toLowerCase();
  const scored: Array<{ product: CustomerProduct; index: number; score: number }> = [];

  for (let i = 0; i < orderedProducts.length; i++) {
    const product = orderedProducts[i];
    const nameLower = product.name.toLowerCase();
    const translatedLower = translateName ? translateName(product.name).toLowerCase() : '';
    const subtitleLower = (product.subtitle ?? '').toLowerCase();
    const categoryLower = (product.category ?? '').toLowerCase();
    const ingredientsLower = (product.ingredients ?? '').toLowerCase();

    let score = 0;
    if (nameLower === needle || (translatedLower && translatedLower === needle)) {
      score = 100;
    } else if (nameLower.startsWith(needle) || (translatedLower && translatedLower.startsWith(needle))) {
      score = 80;
    } else if (nameLower.includes(needle) || (translatedLower && translatedLower.includes(needle))) {
      score = 60;
    } else if (categoryLower.includes(needle)) {
      score = 35;
    } else if (subtitleLower.includes(needle) || ingredientsLower.includes(needle)) {
      score = 20;
    }

    if (score > 0) {
      scored.push({ product, index: i, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);

  return {
    query,
    hasQuery: true,
    matches: scored.map(({ product, index }) => ({ product, index })),
    bestIndex: scored.length > 0 ? scored[0].index : null,
    noMatch: scored.length === 0,
  };
}

/**
 * Wraps a continuous carousel floating position into [0, total).
 */
export function normalizeCarouselPosition(position: number, total: number): number {
  if (total <= 0) return 0;
  const mod = position % total;
  const wrapped = mod < 0 ? mod + total : mod;
  return wrapped === 0 ? 0 : wrapped;
}

/**
 * Returns the nearest integer index in [0, total - 1] for a floating position.
 */
export function getActiveCarouselIndex(position: number, total: number): number {
  if (total <= 0) return 0;
  return normalizeCarouselPosition(Math.round(position), total);
}

/**
 * Computes shortest signed distance from `centerPos` to `index` on a circular ring of length `total`.
 */
export function shortestCircularDelta(index: number, centerPos: number, total: number): number {
  if (total <= 0) return 0;
  const normCenter = normalizeCarouselPosition(centerPos, total);
  let delta = index - normCenter;
  const half = total / 2;
  if (delta > half) delta -= total;
  if (delta < -half) delta += total;
  return delta;
}

/**
 * Returns shortest signed step count to animate from current continuous position to target index.
 */
export function shortestTargetPosition(currentPos: number, targetIndex: number, total: number): number {
  if (total <= 0) return 0;
  const delta = shortestCircularDelta(targetIndex, currentPos, total);
  const target = currentPos + delta;
  const cleaned = Math.round(target * 1e9) / 1e9;
  return cleaned === 0 ? 0 : cleaned;
}

export interface VisibleJarSlot {
  index: number;
  delta: number;
  absDelta: number;
  zIndex: number;
}

/**
 * Lazy-window selector: returns only the jars within `visibleRadius` of `centerPos`,
 * sorted back-to-front by zIndex so foreground center jars paint cleanly over neighbors.
 */
export function getVisibleJarSlots(
  centerPos: number,
  total: number,
  visibleRadius = 3.2
): VisibleJarSlot[] {
  if (total <= 0) return [];
  const baseIdx = Math.round(centerPos);
  const maxStep = Math.min(Math.ceil(visibleRadius), Math.floor(total / 2));
  const seen = new Set<number>();
  const slots: VisibleJarSlot[] = [];

  for (let offset = -maxStep; offset <= maxStep; offset++) {
    const idx = normalizeCarouselPosition(baseIdx + offset, total);
    if (seen.has(idx)) continue;
    seen.add(idx);
    const delta = shortestCircularDelta(idx, centerPos, total);
    const absDelta = Math.abs(delta);
    if (absDelta <= visibleRadius) {
      slots.push({
        index: idx,
        delta,
        absDelta,
        zIndex: Math.round(100 - absDelta * 25),
      });
    }
  }

  return slots.sort((a, b) => a.zIndex - b.zIndex);
}

/**
 * Evaluates the exact Y coordinate along the hanging catenary rope for a normalized X in [-1, 1].
 * At xNorm = 0 (center), the rope sags lowest by `sagPx`.
 * At xNorm = +/-1 (screen edges), the rope rises to `ropeTopY`.
 */
export function evaluateRopeY(xNorm: number, ropeTopY: number, sagPx: number): number {
  const clamped = Math.max(-1.25, Math.min(1.25, xNorm));
  return ropeTopY + sagPx * (1 - clamped * clamped * 0.78);
}

export interface RopeSegment {
  x: number;
  y: number;
  angleDeg: number;
  length: number;
}

/**
 * Generates straight micro-segments approximating the continuous curved catenary rope.
 */
export function computeRopeSegments(
  stageWidth: number,
  ropeTopY: number,
  sagPx: number,
  segmentCount = 28
): RopeSegment[] {
  const segments: RopeSegment[] = [];
  const bleed = 20;
  const totalWidth = stageWidth + bleed * 2;
  const halfWidth = Math.max(stageWidth / 2, 1);

  for (let i = 0; i < segmentCount; i++) {
    const t0 = i / segmentCount;
    const t1 = (i + 1) / segmentCount;
    const x0 = -bleed + t0 * totalWidth;
    const x1 = -bleed + t1 * totalWidth;
    const y0 = evaluateRopeY((x0 - halfWidth) / halfWidth, ropeTopY, sagPx);
    const y1 = evaluateRopeY((x1 - halfWidth) / halfWidth, ropeTopY, sagPx);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy) + 1.5;
    const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    segments.push({
      x: (x0 + x1) / 2,
      y: (y0 + y1) / 2,
      angleDeg,
      length,
    });
  }

  return segments;
}

export interface JarTransformLayout {
  centerX: number;
  hookTopY: number;
  scale: number;
  opacity: number;
  rotateYDeg: number;
  swingDeg: number;
  isCenter: boolean;
  depthFactor: number;
}

/**
 * Computes the 3D circular carousel & gravity-hanging geometry for a single jar slot.
 */
export function computeJarLayout(params: {
  delta: number;
  stageWidth: number;
  ropeTopY: number;
  sagPx: number;
  ambientSwingDeg: number;
  velocitySwingDeg: number;
  isFocusedZoom: boolean;
}): JarTransformLayout {
  const {
    delta,
    stageWidth,
    ropeTopY,
    sagPx,
    ambientSwingDeg,
    velocitySwingDeg,
    isFocusedZoom,
  } = params;

  const absDelta = Math.abs(delta);
  const halfWidth = stageWidth / 2;

  // Circular horizontal arc projection (angle per slot ~ 27 degrees)
  const theta = delta * 0.46;
  const arcRadiusX = Math.min(stageWidth * 0.56, 250);
  const xOffset = Math.sin(theta) * arcRadiusX;
  const centerX = halfWidth + xOffset;

  const xNorm = xOffset / Math.max(halfWidth, 1);
  const hookTopY = evaluateRopeY(xNorm, ropeTopY, sagPx);

  // Smooth depth falloff: 1.0 at center -> ~0.77 at +/-1 -> ~0.58 at +/-2 -> ~0.43 at +/-3
  const baseScale = Math.max(0.42, 1 - absDelta * 0.21 + absDelta * absDelta * 0.016);
  const isCenter = absDelta < 0.42;
  const zoomMultiplier = isCenter && isFocusedZoom ? 1.13 : 1;
  const scale = baseScale * zoomMultiplier;

  const opacity = Math.max(0.18, Math.min(1, 1.04 - absDelta * 0.24));
  const rotateYDeg = Math.max(-44, Math.min(44, -delta * 15));

  // Natural gravity pendulum tilt + outward rope curve lean
  const ropeSlopeTilt = -xNorm * 6.5;
  const swingDeg = ropeSlopeTilt + ambientSwingDeg + velocitySwingDeg;

  // Depth factor: 1 = foreground center, 0 = far horizon
  const depthFactor = Math.max(0, Math.min(1, 1 - absDelta / 3.2));

  return {
    centerX,
    hookTopY,
    scale,
    opacity,
    rotateYDeg,
    swingDeg,
    isCenter,
    depthFactor,
  };
}
