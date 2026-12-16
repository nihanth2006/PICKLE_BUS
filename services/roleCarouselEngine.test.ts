import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_SECURITY_NOTICE,
  AUTO_SLIDE_INTERVAL_MS,
  ROLE_SLIDES,
  computeCoverFlowCardTransform,
  computeNextAutoSlidePosition,
  computePaginationDotMetrics,
  computeRoleCardDimensions,
  computeShortestTargetPosition,
  normalizeRoleIndex,
  resolveSwipeSnapPosition,
  shortestCircularDelta,
} from './roleCarouselEngine';

test('ROLE_SLIDES defines only the 3 public registration role cards with required copy and unique images', () => {
  assert.equal(ROLE_SLIDES.length, 3);
  assert.equal(AUTO_SLIDE_INTERVAL_MS, 4000);
  assert.deepEqual(
    ROLE_SLIDES.map((s) => s.id),
    ['customer', 'supplier', 'manufacturer']
  );

  const uniqueImages = new Set(ROLE_SLIDES.map((s) => s.imageUri));
  assert.equal(uniqueImages.size, 3);

  assert.equal(ROLE_SLIDES[0].title, 'Customer');
  assert.equal(ROLE_SLIDES[0].badge, 'INSTANT ACCESS');
  assert.equal(ROLE_SLIDES[0].ctaLabel, 'Continue as Customer');
  assert.equal(ROLE_SLIDES[0].features.length, 3);

  assert.equal(ROLE_SLIDES[1].title, 'FPO / Supplier');
  assert.equal(ROLE_SLIDES[1].badge, 'B2B PARTNER');
  assert.equal(ROLE_SLIDES[1].ctaLabel, 'Continue as FPO / Supplier');
  assert.equal(ROLE_SLIDES[1].features.length, 3);

  assert.equal(ROLE_SLIDES[2].title, 'Manufacturer');
  assert.equal(ROLE_SLIDES[2].badge, 'APPROVAL REQUIRED');
  assert.equal(ROLE_SLIDES[2].ctaLabel, 'Continue as Manufacturer');
  assert.equal(ROLE_SLIDES[2].features.length, 3);

  assert.ok(ADMIN_SECURITY_NOTICE.includes('invitation-only'));
  assert.ok(ADMIN_SECURITY_NOTICE.includes('Super Admin'));
});

test('normalizeRoleIndex and shortestCircularDelta wrap cleanly across 3 roles', () => {
  assert.equal(normalizeRoleIndex(-1, 3), 2);
  assert.equal(normalizeRoleIndex(3, 3), 0);
  assert.equal(normalizeRoleIndex(4, 3), 1);

  // From index 0 (Customer): index 2 (Manufacturer) peeks left (-1), index 1 (Supplier) peeks right (+1)
  assert.equal(shortestCircularDelta(0, 0, 3), 0);
  assert.equal(shortestCircularDelta(1, 0, 3), 1);
  assert.equal(shortestCircularDelta(2, 0, 3), -1);
});

test('computeCoverFlowCardTransform sets scale 1.0 center, 0.78 side cards, and invisible wrap at ±1.5', () => {
  const dims = computeRoleCardDimensions(390);
  const center = computeCoverFlowCardTransform({
    index: 0,
    position: 0,
    total: 3,
    stageWidth: 390,
    cardWidth: dims.cardWidth,
  });
  const rightNeighbor = computeCoverFlowCardTransform({
    index: 1,
    position: 0,
    total: 3,
    stageWidth: 390,
    cardWidth: dims.cardWidth,
  });
  const leftNeighbor = computeCoverFlowCardTransform({
    index: 2,
    position: 0,
    total: 3,
    stageWidth: 390,
    cardWidth: dims.cardWidth,
  });

  // Active center card: scale 1.0, centered, full brightness, frontmost zIndex
  assert.equal(center.isActive, true);
  assert.equal(center.translateX, 0);
  assert.equal(center.scale, 1);
  assert.equal(center.rotateYDeg, 0);
  assert.equal(center.opacity, 1);
  assert.ok(center.zIndex > leftNeighbor.zIndex);
  assert.ok(center.zIndex > rightNeighbor.zIndex);

  // Side cards: scale ~0.78, symmetrically peeking left & right
  assert.equal(leftNeighbor.isActive, false);
  assert.equal(rightNeighbor.isActive, false);
  assert.ok(Math.abs(leftNeighbor.scale - 0.78) < 0.001);
  assert.ok(Math.abs(rightNeighbor.scale - 0.78) < 0.001);
  assert.ok(leftNeighbor.translateX < -150);
  assert.ok(rightNeighbor.translateX > 150);
  assert.equal(Math.round(leftNeighbor.translateX), -Math.round(rightNeighbor.translateX));
  assert.equal(leftNeighbor.rotateYDeg, -rightNeighbor.rotateYDeg);

  // Wrapping card at position = 0.5 (index 2 has |delta| = 1.5) fades cleanly to opacity 0
  const wrappingCard = computeCoverFlowCardTransform({
    index: 2,
    position: 0.5,
    total: 3,
    stageWidth: 390,
    cardWidth: dims.cardWidth,
  });
  assert.equal(wrappingCard.opacity, 0);
  assert.equal(wrappingCard.isVisible, false);
});

test('computePaginationDotMetrics expands active dot into wider gold indicator for 3 dots', () => {
  const activeDot = computePaginationDotMetrics(1, 1, 3);
  const inactiveDot = computePaginationDotMetrics(2, 1, 3);
  const midDot = computePaginationDotMetrics(1, 1.5, 3);

  assert.equal(activeDot.width, 28);
  assert.equal(activeDot.activeRatio, 1);
  assert.equal(inactiveDot.width, 9);
  assert.equal(inactiveDot.activeRatio, 0);
  assert.ok(midDot.width > 9 && midDot.width < 28);
});

test('computeNextAutoSlidePosition advances monotonically so card 3 wraps forward to card 1', () => {
  assert.equal(computeNextAutoSlidePosition(0), 1);
  assert.equal(computeNextAutoSlidePosition(1), 2);
  const afterThird = computeNextAutoSlidePosition(2);
  assert.equal(afterThird, 3);
  assert.equal(normalizeRoleIndex(afterThird, 3), 0);
});

test('computeShortestTargetPosition rotates via shortest path across 3 roles', () => {
  assert.equal(computeShortestTargetPosition(0, 2, 3), -1);
  assert.equal(computeShortestTargetPosition(2, 0, 3), 3);
  assert.equal(computeShortestTargetPosition(0, 1, 3), 1);
});

test('resolveSwipeSnapPosition advances cleanly by 1 card on deliberate swipe or flick and returns on tiny nudge', () => {
  assert.equal(resolveSwipeSnapPosition(0.18, -450, -45, 260, 0), 1);
  assert.equal(resolveSwipeSnapPosition(0.95, -900, -195, 260, 0), 1);
  assert.equal(resolveSwipeSnapPosition(-0.18, 450, 45, 260, 0), -1);
  assert.equal(resolveSwipeSnapPosition(0.06, 20, -12, 260, 0), 0);
});

test('computeRoleCardDimensions scales cards proportionally when constrained by maxStageHeight and inner safe width', () => {
  const desktop = computeRoleCardDimensions(390, 460);
  const mobile = computeRoleCardDimensions(330, 410);
  const compact = computeRoleCardDimensions(306, 330);

  assert.ok(desktop.stageHeight <= 460);
  assert.ok(mobile.stageHeight <= 410);
  assert.ok(compact.stageHeight <= 330);
  assert.ok(compact.cardWidth < mobile.cardWidth);
  assert.ok(compact.cardHeight < mobile.cardHeight);
});
