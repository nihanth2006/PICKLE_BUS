import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNextIndex,
  calculatePrevIndex,
  resolveSwipeDirection,
  formatGalleryCounter,
  buildProductGallerySlides,
} from './newProductImageGalleryService';
import { CustomerProduct, ProductImageRecord } from '@/types';

test('Right to Left swipe increments index until max index is reached', () => {
  // 3 images: indices 0, 1, 2
  assert.equal(calculateNextIndex(0, 3), 1);
  assert.equal(calculateNextIndex(1, 3), 2);
  // Clamping at boundary: swiping past last image does not produce an invalid index
  assert.equal(calculateNextIndex(2, 3), 2);
});

test('Left to Right swipe decrements index until 0 is reached', () => {
  // 3 images: indices 0, 1, 2
  assert.equal(calculatePrevIndex(2, 3), 1);
  assert.equal(calculatePrevIndex(1, 3), 0);
  // Clamping at boundary: swiping before first image does not produce negative index
  assert.equal(calculatePrevIndex(0, 3), 0);
});

test('Single image product safely stays at index 0 for both directions', () => {
  assert.equal(calculateNextIndex(0, 1), 0);
  assert.equal(calculatePrevIndex(0, 1), 0);
});

test('Two image product toggles smoothly between 0 and 1', () => {
  assert.equal(calculateNextIndex(0, 2), 1);
  assert.equal(calculateNextIndex(1, 2), 1);
  assert.equal(calculatePrevIndex(1, 2), 0);
  assert.equal(calculatePrevIndex(0, 2), 0);
});

test('resolveSwipeDirection correctly classifies swipe vs vertical scroll', () => {
  // Pure right-to-left swipe (dx = -60, dy = 10)
  assert.equal(resolveSwipeDirection(-60, 10, 30), 'NEXT');

  // Pure left-to-right swipe (dx = 60, dy = 5)
  assert.equal(resolveSwipeDirection(60, 5, 30), 'PREV');

  // Vertical scroll dominant (dx = 20, dy = 80) -> must allow page scroll
  assert.equal(resolveSwipeDirection(20, 80, 30), 'VERTICAL_SCROLL');

  // Diagonal with vertical bias (dx = -40, dy = 50) -> allows vertical scroll
  assert.equal(resolveSwipeDirection(-40, 50, 30), 'VERTICAL_SCROLL');

  // Insufficient swipe (dx = -15, dy = 2) -> NONE
  assert.equal(resolveSwipeDirection(-15, 2, 30), 'NONE');
});

test('formatGalleryCounter produces exact string format e.g. 1 / 2, 2 / 2', () => {
  assert.equal(formatGalleryCounter(0, 2), '1 / 2');
  assert.equal(formatGalleryCounter(1, 2), '2 / 2');
  assert.equal(formatGalleryCounter(0, 1), '1 / 1');
  assert.equal(formatGalleryCounter(2, 3), '3 / 3');
});

test('buildProductGallerySlides maintains sort order from Supabase records and filters strictly for the product', () => {
  const dummyProduct: CustomerProduct = {
    id: 'prod-lemon-test',
    name: 'Classic Lemon Pickle',
    subtitle: 'Zesty cured lemon pickle',
    category: 'Lemon',
    price: 199,
    weightLabel: '500 g',
    rating: 4.8,
    reviewsCount: 150,
    maker: 'Sri Lakshmi Foods',
    origin: 'Telangana',
    fssai: '12345678901234',
    image: 'https://example.com/lemon-jar.jpg',
    description: 'Fresh lemon pickle',
    ingredients: 'Lemon, salt, chilli',
    storage: 'Cool dry place',
    allergens: 'None',
    traceability: 'Batch 1',
    sizes: [{ label: '500 g', grams: 500, price: 199 }],
    isAvailable: true,
    spiceLevel: 'Medium',
    tangyLevel: 'Tangy',
  };

  const dummySupabaseImages: ProductImageRecord[] = [
    {
      id: 'img-order-2',
      productId: 'prod-lemon-test',
      imageUrl: 'https://example.com/lemon-slice.jpg',
      label: 'Sliced lemons',
      sortOrder: 2,
      isPrimary: false,
    },
    {
      id: 'img-order-1',
      productId: 'prod-lemon-test',
      imageUrl: 'https://example.com/lemon-close-up.jpg',
      label: 'Close up',
      sortOrder: 1,
      isPrimary: false,
    },
    {
      id: 'img-other-prod',
      productId: 'prod-other',
      imageUrl: 'https://example.com/mango.jpg',
      label: 'Other product',
      sortOrder: 0,
      isPrimary: false,
    },
  ];

  const slides = buildProductGallerySlides(dummyProduct, dummySupabaseImages);

  // Should have primary jar first
  assert.equal(slides[0].isStudioJar, true);
  // Should NOT contain images from prod-other
  assert.ok(!slides.some((s) => s.uri === 'https://example.com/mango.jpg'));
  // Should order sortOrder 1 before sortOrder 2
  const closeUpIdx = slides.findIndex((s) => s.uri === 'https://example.com/lemon-close-up.jpg');
  const sliceIdx = slides.findIndex((s) => s.uri === 'https://example.com/lemon-slice.jpg');
  assert.ok(closeUpIdx !== -1);
  assert.ok(sliceIdx !== -1);
  assert.ok(closeUpIdx < sliceIdx);
});
