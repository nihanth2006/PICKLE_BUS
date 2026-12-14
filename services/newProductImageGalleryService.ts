import { CustomerProduct, ProductImageRecord } from '@/types';
import { getPickleProImage, IMAGES } from '@/data/mock/images';

export interface GallerySlide {
  id: string;
  uri: string;
  label: string;
  isStudioJar?: boolean;
  sortOrder?: number;
}

export const CATEGORY_INGREDIENT_IMAGE: Record<string, string> = {
  Mango: IMAGES.mango,
  Lemon: IMAGES.lemon,
  Gongura: IMAGES.market,
  Chilli: IMAGES.chilli,
  Amla: IMAGES.spices,
  Tomato: IMAGES.tomato,
  Special: IMAGES.chilli,
  Prawns: IMAGES.market,
  Fish: IMAGES.market,
  Mutton: IMAGES.market,
  Chicken: IMAGES.market,
};

/**
 * Calculates next slide index when swiping Right to Left.
 * Clamps at `total - 1`, preventing invalid index.
 */
export function calculateNextIndex(currentIndex: number, total: number): number {
  if (total <= 1) return 0;
  return Math.min(currentIndex + 1, total - 1);
}

/**
 * Calculates previous slide index when swiping Left to Right.
 * Clamps at 0, preventing negative / invalid index.
 */
export function calculatePrevIndex(currentIndex: number, total: number): number {
  if (total <= 1) return 0;
  return Math.max(currentIndex - 1, 0);
}

/**
 * Resolves gesture intent from delta x and delta y.
 * Prioritizes vertical scrolling when vertical motion dominates, preventing conflicts.
 */
export function resolveSwipeDirection(
  dx: number,
  dy: number,
  threshold: number = 30
): 'NEXT' | 'PREV' | 'VERTICAL_SCROLL' | 'NONE' {
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // If vertical movement is greater than horizontal, allow outer page to scroll vertically
  if (absDy >= absDx) {
    return 'VERTICAL_SCROLL';
  }

  // Right to Left swipe (negative dx) -> Next
  if (dx <= -threshold) {
    return 'NEXT';
  }

  // Left to Right swipe (positive dx) -> Prev
  if (dx >= threshold) {
    return 'PREV';
  }

  return 'NONE';
}

/**
 * Formats counter text e.g. "1 / 2", "2 / 2"
 */
export function formatGalleryCounter(currentIndex: number, total: number): string {
  const safeTotal = Math.max(1, total);
  const safeIndex = Math.max(0, Math.min(currentIndex, safeTotal - 1));
  return `${safeIndex + 1} / ${safeTotal}`;
}

/**
 * Builds dynamic gallery slides for ANY product:
 * 1. Checks Supabase product_images / product.galleryImages, maintaining sort_order.
 * 2. Includes the studio jar representation with the product identity.
 * 3. Incorporates category ingredient and spice slides to ensure dynamic mult-slide gallery.
 * 4. Deduplicates by URI and guarantees slides belong strictly to this product.
 */
export function buildProductGallerySlides(
  product: CustomerProduct,
  supabaseImages?: ProductImageRecord[]
): GallerySlide[] {
  if (!product) return [];

  const primaryJarUri = getPickleProImage(product.name) ?? product.image;
  const ingredientImg = CATEGORY_INGREDIENT_IMAGE[product.category] ?? IMAGES.spices;

  // Merge product.galleryImages and supabaseImages, filtered strictly for this product
  const rawList: ProductImageRecord[] = [
    ...(product.galleryImages ?? []),
    ...(supabaseImages ?? []),
  ].filter((img) => img && (img.productId === product.id || !img.productId));

  // Sort by sort_order ascending
  const sorted = [...rawList].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const seenUris = new Set<string>();
  const slides: GallerySlide[] = [];

  // Primary Jar slide
  seenUris.add(primaryJarUri);
  slides.push({
    id: `studio-jar-${product.id}`,
    uri: primaryJarUri,
    label: 'Product jar',
    isStudioJar: true,
    sortOrder: 0,
  });

  // Add sorted product images
  for (const item of sorted) {
    if (item.imageUrl && !seenUris.has(item.imageUrl)) {
      seenUris.add(item.imageUrl);
      slides.push({
        id: `img-${item.id || item.sortOrder || slides.length}-${item.imageUrl.slice(-10)}`,
        uri: item.imageUrl,
        label: item.label || 'Product view',
        sortOrder: item.sortOrder,
      });
    }
  }

  // If fewer than 2 slides, include category-specific ingredient image
  if (slides.length < 2 && !seenUris.has(ingredientImg)) {
    seenUris.add(ingredientImg);
    slides.push({
      id: `ingredient-${product.id}`,
      uri: ingredientImg,
      label: `${product.category} ingredient`,
      sortOrder: 1,
    });
  }

  // If fewer than 3 slides, include authentic whole spices image
  if (slides.length < 3 && !seenUris.has(IMAGES.spices)) {
    seenUris.add(IMAGES.spices);
    slides.push({
      id: `spices-${product.id}`,
      uri: IMAGES.spices,
      label: 'Whole spices',
      sortOrder: 2,
    });
  }

  return slides;
}
