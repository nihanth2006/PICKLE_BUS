import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXACT_56_PICKLE_NAMES,
  computeJarLayout,
  computeRopeSegments,
  evaluateRopeY,
  getActiveCarouselIndex,
  getJarVisualProfile,
  getVisibleJarSlots,
  normalizeCarouselPosition,
  orderCatalogToExact56,
  searchCarouselProducts,
  shortestCircularDelta,
  shortestTargetPosition,
} from './exploreCarouselEngine';
import { ALL_56_PICKLES } from '../data/mock/pickleList';
import { CustomerProduct } from '../types';

test('EXACT_56_PICKLE_NAMES contains exactly 56 unique pickle varieties in exact order', () => {
  assert.equal(EXACT_56_PICKLE_NAMES.length, 56);
  assert.equal(new Set(EXACT_56_PICKLE_NAMES).size, 56);
  assert.equal(EXACT_56_PICKLE_NAMES[0], 'Chicken Pickle');
  assert.equal(EXACT_56_PICKLE_NAMES[1], 'Gongura Chicken Pickle');
  assert.equal(EXACT_56_PICKLE_NAMES[2], 'Gongura Pickle');
  assert.equal(EXACT_56_PICKLE_NAMES[5], 'Andhra Avakaya');
  assert.equal(EXACT_56_PICKLE_NAMES[10], 'Prawn Pickle');
  assert.equal(EXACT_56_PICKLE_NAMES[55], 'Mixed Fruit Pickle');
});

test('orderCatalogToExact56 aligns database records to exact 56 order while preserving real IDs and prices', () => {
  // Simulate Supabase rows with custom UUIDs and reversed order
  const supabaseSimulated: CustomerProduct[] = [...ALL_56_PICKLES].reverse().map((p, idx) => ({
    ...p,
    id: `sb-uuid-${idx + 1}`,
    price: p.price + 10,
  }));

  const ordered = orderCatalogToExact56(supabaseSimulated);
  assert.equal(ordered.length, 56);
  assert.deepEqual(
    ordered.map((p) => p.name),
    [...EXACT_56_PICKLE_NAMES]
  );

  const chickenRow = supabaseSimulated.find((p) => p.name === 'Chicken Pickle')!;
  const gonguraRow = supabaseSimulated.find((p) => p.name === 'Gongura Pickle')!;
  assert.equal(ordered[0].id, chickenRow.id);
  assert.equal(ordered[0].price, chickenRow.price);
  assert.equal(ordered[2].id, gonguraRow.id);
  assert.equal(ordered[2].price, gonguraRow.price);
});

test('searchCarouselProducts supports exact, partial, case-insensitive, and no-match queries', () => {
  const ordered = orderCatalogToExact56(ALL_56_PICKLES);

  const exactChicken = searchCarouselProducts(ordered, 'Chicken Pickle');
  assert.equal(exactChicken.hasQuery, true);
  assert.equal(exactChicken.noMatch, false);
  assert.equal(exactChicken.bestIndex, 0);
  assert.equal(ordered[exactChicken.bestIndex!].name, 'Chicken Pickle');

  const partialLower = searchCarouselProducts(ordered, 'prawn');
  assert.equal(partialLower.noMatch, false);
  assert.equal(ordered[partialLower.bestIndex!].name, 'Prawn Pickle');
  assert.ok(partialLower.matches.some((m) => m.product.name === 'Gongura Prawn Pickle'));

  const partialGongura = searchCarouselProducts(ordered, 'GONGURA');
  assert.equal(partialGongura.noMatch, false);
  assert.equal(partialGongura.matches.length >= 4, true);

  const partialAvakaya = searchCarouselProducts(ordered, 'avaka');
  assert.equal(ordered[partialAvakaya.bestIndex!].name, 'Andhra Avakaya');

  const empty = searchCarouselProducts(ordered, '   ');
  assert.equal(empty.hasQuery, false);
  assert.equal(empty.bestIndex, null);

  const noMatch = searchCarouselProducts(ordered, 'blueberry jam xyz');
  assert.equal(noMatch.hasQuery, true);
  assert.equal(noMatch.noMatch, true);
  assert.equal(noMatch.bestIndex, null);
});

test('circular ring math wraps seamlessly across 56 items', () => {
  assert.equal(normalizeCarouselPosition(-1, 56), 55);
  assert.equal(normalizeCarouselPosition(56, 56), 0);
  assert.equal(normalizeCarouselPosition(57.5, 56), 1.5);

  assert.equal(getActiveCarouselIndex(55.8, 56), 0);
  assert.equal(getActiveCarouselIndex(-0.2, 56), 0);
  assert.equal(getActiveCarouselIndex(11.4, 56), 11);

  assert.equal(shortestCircularDelta(55, 0, 56), -1);
  assert.equal(shortestCircularDelta(0, 55, 56), 1);
  assert.equal(shortestTargetPosition(0.2, 55, 56), -1);
});

test('getVisibleJarSlots lazy-windows only nearby jars sorted back-to-front', () => {
  const slots = getVisibleJarSlots(0, 56, 3.2);
  assert.ok(slots.length >= 5 && slots.length <= 7);
  // Contains wrapped neighbors 55, 54 and forward neighbors 1, 2
  assert.ok(slots.some((s) => s.index === 0));
  assert.ok(slots.some((s) => s.index === 55));
  assert.ok(slots.some((s) => s.index === 1));
  // Sorted back-to-front so last item is center with highest zIndex
  assert.equal(slots[slots.length - 1].index, 0);
  for (let i = 1; i < slots.length; i++) {
    assert.ok(slots[i].zIndex >= slots[i - 1].zIndex);
  }
});

test('catenary rope and jar layout align hooks directly on the rope curve with center prominence', () => {
  const stageWidth = 390;
  const ropeTopY = 24;
  const sagPx = 38;

  const segments = computeRopeSegments(stageWidth, ropeTopY, sagPx, 28);
  assert.equal(segments.length, 28);

  const centerLayout = computeJarLayout({
    delta: 0,
    stageWidth,
    ropeTopY,
    sagPx,
    ambientSwingDeg: 0,
    velocitySwingDeg: 0,
    isFocusedZoom: false,
  });

  const sideLayout = computeJarLayout({
    delta: 1,
    stageWidth,
    ropeTopY,
    sagPx,
    ambientSwingDeg: 0,
    velocitySwingDeg: 0,
    isFocusedZoom: false,
  });

  const zoomedCenter = computeJarLayout({
    delta: 0,
    stageWidth,
    ropeTopY,
    sagPx,
    ambientSwingDeg: 0,
    velocitySwingDeg: 0,
    isFocusedZoom: true,
  });

  assert.equal(centerLayout.isCenter, true);
  assert.equal(centerLayout.hookTopY, evaluateRopeY(0, ropeTopY, sagPx));
  assert.ok(centerLayout.scale > sideLayout.scale);
  assert.ok(zoomedCenter.scale > centerLayout.scale);
  assert.ok(centerLayout.hookTopY > sideLayout.hookTopY);
});

test('every one of the 56 varieties resolves a distinct visual profile with valid colors', () => {
  for (const name of EXACT_56_PICKLE_NAMES) {
    const profile = getJarVisualProfile(name);
    assert.ok(profile.fillDeep.startsWith('#'));
    assert.ok(profile.fillMid.startsWith('#'));
    assert.ok(profile.fillAccent.startsWith('#'));
  }
  // Confirm distinct natural colors across contrasting varieties
  assert.notEqual(
    getJarVisualProfile('Chicken Pickle').fillMid,
    getJarVisualProfile('Mint Pickle').fillMid
  );
  assert.notEqual(
    getJarVisualProfile('Classic Lemon Pickle').fillMid,
    getJarVisualProfile('Gongura Pickle').fillMid
  );
});
