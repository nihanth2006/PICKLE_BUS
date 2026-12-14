import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPLASH_CHAPTERS,
  SPLASH_MAX_CAMERA_X,
  SPLASH_TOTAL_DURATION_MS,
  STARTUP_SPLASH_ROUTE,
  TARGET_AUTH_ROUTE,
  computeCameraX,
  createSingleFireNavigator,
  elapsedMsToProgress,
  evaluateSplashFrame,
  formatSplashTimestamp,
  hasStartupSplashPlayed,
  markStartupSplashPlayed,
  progressToElapsedMs,
  resetStartupSplashSessionForTests,
  resolveRootStartupRoute,
  shouldFinishOnScrubRelease,
} from './newSplashTimeline';

test('total animation duration is exactly 25000ms covering the 5 requested story windows', () => {
  assert.equal(SPLASH_TOTAL_DURATION_MS, 25000);
  assert.deepEqual(
    SPLASH_CHAPTERS.map((c) => [c.id, c.startMs, c.endMs]),
    [
      ['supplier', 0, 5000],
      ['manufacturer', 5000, 11000],
      ['delivery', 11000, 15000],
      ['customer', 15000, 20000],
      ['brand', 20000, 25000],
    ]
  );
});

test('camera pans strictly left-to-right smoothly over 25 seconds without abrupt jumps', () => {
  let prevX = -1;
  for (let ms = 0; ms <= SPLASH_TOTAL_DURATION_MS; ms += 100) {
    const x = computeCameraX(ms);
    assert.ok(x >= prevX, `Camera moved backward at ${ms}ms (${x} < ${prevX})`);
    if (prevX >= 0) {
      assert.ok(x - prevX < 20, `Camera jumped too abruptly at ${ms}ms (${x - prevX})`);
    }
    prevX = x;
  }
  assert.equal(computeCameraX(0), 0);
  assert.equal(computeCameraX(SPLASH_TOTAL_DURATION_MS), SPLASH_MAX_CAMERA_X);
});

test('characters and vehicles never collide across the full 25s timeline', () => {
  for (let ms = 0; ms <= SPLASH_TOTAL_DURATION_MS; ms += 200) {
    const f = evaluateSplashFrame(ms);
    assert.ok(f.farmerX + 54 < f.tractorX - 82, `Farmer overlapped tractor at ${ms}ms`);
    assert.ok(f.tractorX + 42 < 624, `Tractor overlapped storage hut at ${ms}ms`);
    assert.ok(f.truckX - 86 > 1010, `Delivery truck overlapped Manufacturer shed at ${ms}ms`);
  }
  assert.equal(evaluateSplashFrame(20400).worldFadeForBrand, 0);
});

test('forward seeking and backward rewinding deterministically synchronize every object', () => {
  // Capture reference frame at 7.5s (Manufacturer)
  const initialManufacturer = evaluateSplashFrame(7500);
  assert.equal(initialManufacturer.chapter.id, 'manufacturer');

  // Seek forward to 17.5s (Customer Happiness)
  const soughtCustomer = evaluateSplashFrame(17500);
  assert.equal(soughtCustomer.chapter.id, 'customer');
  assert.ok(soughtCustomer.cameraX > initialManufacturer.cameraX);
  assert.ok(soughtCustomer.jarOpenProgress > 0.9);
  assert.ok(soughtCustomer.emojiReveal > 0.9);

  // Seek forward to 22.5s (Brand Reveal)
  const soughtBrand = evaluateSplashFrame(22500);
  assert.equal(soughtBrand.chapter.id, 'brand');
  assert.equal(soughtBrand.worldFadeForBrand, 0);
  assert.equal(soughtBrand.ribbonUnfurl, 1);

  // Rewind backward to 7.5s — every single animated property must match initial state identically!
  const rewoundManufacturer = evaluateSplashFrame(7500);
  assert.deepEqual(rewoundManufacturer, initialManufacturer);

  // Rewind all the way back to 1.5s (Supplier)
  const rewoundSupplier = evaluateSplashFrame(1500);
  assert.equal(rewoundSupplier.chapter.id, 'supplier');
  assert.equal(rewoundSupplier.brandRevealProgress, 0);
  assert.equal(rewoundSupplier.jarOpenProgress, 0);
  assert.ok(rewoundSupplier.farmerX < 150);
});

test('scrubber conversion, timestamp formatting, and release-at-end helpers work accurately', () => {
  assert.equal(progressToElapsedMs(0), 0);
  assert.equal(progressToElapsedMs(0.5), 12500);
  assert.equal(progressToElapsedMs(1), 25000);
  assert.equal(progressToElapsedMs(-0.2), 0);
  assert.equal(progressToElapsedMs(1.4), 25000);

  assert.equal(elapsedMsToProgress(12500), 0.5);
  assert.equal(formatSplashTimestamp(0), '0:00');
  assert.equal(formatSplashTimestamp(5000), '0:05');
  assert.equal(formatSplashTimestamp(17400), '0:17');
  assert.equal(formatSplashTimestamp(25000), '0:25');

  assert.equal(shouldFinishOnScrubRelease(24000), false);
  assert.equal(shouldFinishOnScrubRelease(24800), true);
  assert.equal(shouldFinishOnScrubRelease(25000), true);
});

test('startup guard plays once on launch, prevents replay, and blocks duplicate navigation', () => {
  resetStartupSplashSessionForTests();
  assert.equal(hasStartupSplashPlayed(), false);
  assert.equal(resolveRootStartupRoute({}), STARTUP_SPLASH_ROUTE);
  assert.equal(resolveRootStartupRoute({ autostartSkip: true }), TARGET_AUTH_ROUTE);

  const navigatedRoutes: string[] = [];
  const nav = createSingleFireNavigator((route) => navigatedRoutes.push(route));

  assert.equal(nav.trigger(), true);
  assert.equal(nav.trigger(), false);
  assert.deepEqual(navigatedRoutes, ['/auth/login']);
  assert.equal(hasStartupSplashPlayed(), true);
  assert.equal(resolveRootStartupRoute({}), TARGET_AUTH_ROUTE);

  resetStartupSplashSessionForTests();
  markStartupSplashPlayed();
  assert.equal(hasStartupSplashPlayed(), true);
  resetStartupSplashSessionForTests();
});
