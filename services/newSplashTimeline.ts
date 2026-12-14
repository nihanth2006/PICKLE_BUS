export const SPLASH_TOTAL_DURATION_MS = 25000;
export const SPLASH_VIEW_WIDTH = 360;
export const SPLASH_WORLD_WIDTH = 2240;
export const SPLASH_MAX_CAMERA_X = SPLASH_WORLD_WIDTH - SPLASH_VIEW_WIDTH; // 1880

export type SplashChapterId =
  | 'supplier'
  | 'manufacturer'
  | 'delivery'
  | 'customer'
  | 'brand';

export interface SplashChapterMeta {
  id: SplashChapterId;
  startMs: number;
  endMs: number;
  title: string;
  subtitle: string;
  shortLabel: string;
  timeBadge: string;
}

export const SPLASH_CHAPTERS: readonly SplashChapterMeta[] = [
  {
    id: 'supplier',
    startMs: 0,
    endMs: 5000,
    title: 'Supplier',
    subtitle: 'Fresh Ingredients from Farmers',
    shortLabel: 'Supplier',
    timeBadge: '0 – 5 s',
  },
  {
    id: 'manufacturer',
    startMs: 5000,
    endMs: 11000,
    title: 'Manufacturer',
    subtitle: 'Crafted with Tradition',
    shortLabel: 'Manufacturer',
    timeBadge: '5 – 11 s',
  },
  {
    id: 'delivery',
    startMs: 11000,
    endMs: 15000,
    title: 'Delivery',
    subtitle: 'From Our Home to Yours',
    shortLabel: 'Delivery',
    timeBadge: '11 – 15 s',
  },
  {
    id: 'customer',
    startMs: 15000,
    endMs: 20000,
    title: 'Customer',
    subtitle: 'Happiness in Every Bite',
    shortLabel: 'Customer',
    timeBadge: '15 – 20 s',
  },
  {
    id: 'brand',
    startMs: 20000,
    endMs: 25000,
    title: 'MA INTI PACHALLU',
    subtitle: "From Fresh Ingredients to Your Family's Happiness.",
    shortLabel: 'Brand Reveal',
    timeBadge: '20 – 25 s',
  },
] as const;

export interface SplashFrameState {
  elapsedMs: number;
  progress: number; // 0..1
  chapter: SplashChapterMeta;
  chapterProgress: number; // 0..1 within active chapter
  chapterTitleOpacity: number; // 0..1 smooth crossfade for top narrative label
  cameraX: number; // 0..1880 continuous left-to-right world pan
  farHillsX: number; // 0.30x parallax
  midTreesX: number; // 0.65x parallax
  foregroundGrassX: number; // 1.12x parallax
  // Scene 1: Supplier & Transport (0–5s)
  farmerX: number;
  farmerStrideRad: number;
  farmerBobY: number;
  tractorX: number;
  tractorWheelDeg: number;
  tractorBounceY: number;
  // Scene 2: Manufacturer (5–11s)
  stirPhaseRad: number;
  steamPhase: number;
  lanternSwayDeg: number;
  jarFillProgress: number; // 0..1
  // Scene 3: Delivery (11–15s)
  truckX: number;
  truckWheelDeg: number;
  truckBounceY: number;
  routeDashOffset: number;
  palmSwayDeg: number;
  // Scene 4: Customer Happiness (15–20s)
  jarOpenProgress: number; // 0..1 lid lifts smoothly off the pickle jar
  spoonLift: number; // 0..1
  fatherNodDeg: number;
  childBounceY: number;
  smileGlow: number; // 0..1 joyful smile accent
  emojiReveal: number; // 0..1
  heartFloatY: number;
  // Scene 5: Brand Reveal (20–25s)
  brandRevealProgress: number; // 0..1
  brandScale: number;
  ribbonUnfurl: number; // 0..1
  sunburstOpacity: number;
  mangoBranchSwayDeg: number;
  // Global sky & completion
  birdFlightProgress: number; // 0..1
  worldFadeForBrand: number; // 1 -> 0 gently clears passing village silhouettes for brand reveal
  exitOpacity: number; // 1 -> 0 gently before automatic sign-in transition (24.5s..25.0s)
  isComplete: boolean;
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutBack(t: number): number {
  const x = clamp(t, 0, 1);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function progressToElapsedMs(progress: number): number {
  return clamp(progress, 0, 1) * SPLASH_TOTAL_DURATION_MS;
}

export function elapsedMsToProgress(elapsedMs: number): number {
  return clamp(elapsedMs, 0, SPLASH_TOTAL_DURATION_MS) / SPLASH_TOTAL_DURATION_MS;
}

export function formatSplashTimestamp(elapsedMs: number): string {
  const clampedSec = Math.round(clamp(elapsedMs, 0, SPLASH_TOTAL_DURATION_MS) / 1000);
  const mins = Math.floor(clampedSec / 60);
  const secs = clampedSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function shouldFinishOnScrubRelease(elapsedMs: number): boolean {
  return clamp(elapsedMs, 0, SPLASH_TOTAL_DURATION_MS) >= SPLASH_TOTAL_DURATION_MS - 250;
}

export function getActiveChapter(elapsedMs: number): SplashChapterMeta {
  const t = clamp(elapsedMs, 0, SPLASH_TOTAL_DURATION_MS);
  for (let i = 0; i < SPLASH_CHAPTERS.length; i++) {
    const ch = SPLASH_CHAPTERS[i];
    if (t < ch.endMs || i === SPLASH_CHAPTERS.length - 1) {
      return ch;
    }
  }
  return SPLASH_CHAPTERS[0];
}

/**
 * Pure, strictly monotonic, continuous camera X pan across the 2240-wide panoramic village world
 * over exactly 25,000ms. Because it is a pure function of elapsedMs, seeking forward or rewinding
 * backward deterministically places the camera and all parallax layers at the exact frame.
 */
export function computeCameraX(elapsedMs: number): number {
  const t = clamp(elapsedMs, 0, SPLASH_TOTAL_DURATION_MS);

  // Keyframe waypoints along the 2240-wide world (viewport width = 360)
  // 0.0s  -> 0      (Supplier orchard + farmer harvesting mangoes)
  // 5.0s  -> 420    (Tractor arriving at manufacturing unit)
  // 11.0s -> 910    (Manufacturer shed, woman stirring + filling jars)
  // 15.0s -> 1360   (Delivery truck travelling through village toward customer home)
  // 20.0s -> 1780   (Customer receiving, opening & enjoying pickle + ❤️ 😍 😊)
  // 25.0s -> 1880   (Final MA INTI PACHALLU brand logo & tagline reveal)
  const segments: Array<[number, number, number, number]> = [
    [0, 5000, 0, 420],
    [5000, 11000, 420, 910],
    [11000, 15000, 910, 1360],
    [15000, 20000, 1360, 1780],
    [20000, 25000, 1780, SPLASH_MAX_CAMERA_X],
  ];

  for (const [t0, t1, x0, x1] of segments) {
    if (t <= t1) {
      const local = (t - t0) / (t1 - t0);
      const smooth = local * 0.78 + easeInOutCubic(local) * 0.22;
      return lerp(x0, x1, smooth);
    }
  }
  return SPLASH_MAX_CAMERA_X;
}

/**
 * Pure deterministic frame evaluation at any seekable elapsed time in [0, 25000]ms.
 */
export function evaluateSplashFrame(rawElapsedMs: number): SplashFrameState {
  const elapsedMs = clamp(rawElapsedMs, 0, SPLASH_TOTAL_DURATION_MS);
  const progress = elapsedMs / SPLASH_TOTAL_DURATION_MS;
  const seconds = elapsedMs / 1000;
  const chapter = getActiveChapter(elapsedMs);
  const chapterDuration = Math.max(1, chapter.endMs - chapter.startMs);
  const chapterProgress = clamp((elapsedMs - chapter.startMs) / chapterDuration, 0, 1);

  // Smooth cross-fade for upper chapter titles (14% fade in/out)
  let chapterTitleOpacity = 1;
  if (chapter.id === 'brand') {
    chapterTitleOpacity = 0;
  } else {
    const fadeIn = clamp(chapterProgress / 0.14, 0, 1);
    const fadeOut = clamp((1 - chapterProgress) / 0.14, 0, 1);
    chapterTitleOpacity = easeInOutCubic(Math.min(fadeIn, fadeOut));
  }

  const cameraX = computeCameraX(elapsedMs);
  const farHillsX = cameraX * 0.3;
  const midTreesX = cameraX * 0.65;
  const foregroundGrassX = cameraX * 1.12;

  // 1. SUPPLIER (0–5s): Farmer walks slowly and naturally through the mango orchard (world X: 94 -> 244)
  const supplierT = clamp(elapsedMs / 5400, 0, 1);
  const farmerX = lerp(94, 244, supplierT);
  const farmerStrideRad = seconds * 3.4;
  const farmerBobY = Math.abs(Math.sin(farmerStrideRad)) * -3.0;

  // 1 -> 2 BRIDGE: Tractor brings fresh mango baskets to manufacturing unit (world X: 392 -> 566)
  const tractorT = clamp(elapsedMs / 7200, 0, 1);
  const tractorX = lerp(392, 566, tractorT);
  const tractorWheelDeg = seconds * 115;
  const tractorBounceY = Math.sin(seconds * 12) * 0.95;

  // 2. MANUFACTURER (5–11s): Woman slowly stirring vessel, rising steam, steady jar filling
  const stirPhaseRad = seconds * 2.2;
  const steamPhase = (seconds * 0.38) % 1;
  const lanternSwayDeg = Math.sin(seconds * 1.15) * 4.8;
  const jarFillProgress = clamp((elapsedMs - 5350) / 4800, 0, 1);

  // 3. DELIVERY (11–15s): Delivery truck moving smoothly toward village house (world X: 1165 -> 1395)
  const deliveryT = clamp((elapsedMs - 10100) / 5600, 0, 1);
  const truckX = lerp(1165, 1395, deliveryT);
  const truckWheelDeg = seconds * 165;
  const truckBounceY = Math.sin(seconds * 13) * 1.05;
  const routeDashOffset = -(seconds * 18);
  const palmSwayDeg = Math.sin(seconds * 1.1) * 3.4;

  // 4. CUSTOMER HAPPINESS (15–20s): Customer opens jar, tastes pickle, smiles happily + ❤️ 😍 😊
  const customerT = clamp((elapsedMs - 14800) / 5000, 0, 1);
  const jarOpenProgress = easeOutCubic(clamp((elapsedMs - 15250) / 1300, 0, 1));
  const spoonLift = (Math.sin(seconds * 1.9) + 1) * 0.5;
  const fatherNodDeg = Math.sin(seconds * 1.8) * 3.8;
  const childBounceY = Math.abs(Math.sin(seconds * 2.5)) * -2.8;
  const smileGlow = easeOutCubic(clamp((elapsedMs - 16000) / 1300, 0, 1));
  const emojiReveal = easeOutBack(clamp((elapsedMs - 16150) / 1200, 0, 1));
  const heartFloatY = Math.sin(seconds * 1.8) * -4.2 - customerT * 10;

  // 5. FINAL BRAND REVEAL (20–25s): Prominent official MA INTI PACHALLU logo & tagline reveal
  const brandRaw = clamp((elapsedMs - 19950) / 1200, 0, 1);
  const brandRevealProgress = easeOutCubic(brandRaw);
  const brandScale = lerp(0.9, 1.0, easeOutCubic(clamp((elapsedMs - 19950) / 1250, 0, 1)));
  const ribbonUnfurl = easeOutCubic(clamp((elapsedMs - 20650) / 1050, 0, 1));
  const sunburstOpacity =
    easeOutCubic(clamp((elapsedMs - 20400) / 1000, 0, 1)) * (0.8 + Math.sin(seconds * 2.2) * 0.2);
  const mangoBranchSwayDeg = Math.sin(seconds * 1.0) * 2.3;

  // Gentle 850ms dissolve of the passing village silhouette before Brand Reveal takes center stage
  const worldFadeForBrand = lerp(1, 0, easeInOutCubic(clamp((elapsedMs - 19450) / 850, 0, 1)));

  // Smooth 500ms warm-cream fade right before automatic transition to /auth/login at 25.0s
  const exitOpacity =
    elapsedMs >= 24500
      ? lerp(1, 0.06, easeInOutCubic((elapsedMs - 24500) / (SPLASH_TOTAL_DURATION_MS - 24500)))
      : 1;

  return {
    elapsedMs,
    progress,
    chapter,
    chapterProgress,
    chapterTitleOpacity,
    cameraX,
    farHillsX,
    midTreesX,
    foregroundGrassX,
    farmerX,
    farmerStrideRad,
    farmerBobY,
    tractorX,
    tractorWheelDeg,
    tractorBounceY,
    stirPhaseRad,
    steamPhase,
    lanternSwayDeg,
    jarFillProgress,
    truckX,
    truckWheelDeg,
    truckBounceY,
    routeDashOffset,
    palmSwayDeg,
    jarOpenProgress,
    spoonLift,
    fatherNodDeg,
    childBounceY,
    smileGlow,
    emojiReveal,
    heartFloatY,
    brandRevealProgress,
    brandScale,
    ribbonUnfurl,
    sunburstOpacity,
    mangoBranchSwayDeg,
    birdFlightProgress: progress,
    worldFadeForBrand,
    exitOpacity,
    isComplete: elapsedMs >= SPLASH_TOTAL_DURATION_MS,
  };
}

export const TARGET_AUTH_ROUTE = '/auth/login' as const;
export const STARTUP_SPLASH_ROUTE = '/customer/newSplashAnimation' as const;

let startupSplashCompletedInSession = false;

export function hasStartupSplashPlayed(): boolean {
  return startupSplashCompletedInSession;
}

export function markStartupSplashPlayed(): void {
  startupSplashCompletedInSession = true;
}

export function resetStartupSplashSessionForTests(): void {
  startupSplashCompletedInSession = false;
}

export function resolveRootStartupRoute(options: {
  autostartSkip?: boolean;
  alreadyPlayed?: boolean;
}): typeof STARTUP_SPLASH_ROUTE | typeof TARGET_AUTH_ROUTE {
  const alreadyPlayed = options.alreadyPlayed ?? startupSplashCompletedInSession;
  if (options.autostartSkip || alreadyPlayed) {
    return TARGET_AUTH_ROUTE;
  }
  return STARTUP_SPLASH_ROUTE;
}

export function createSingleFireNavigator(onNavigate: (route: typeof TARGET_AUTH_ROUTE) => void) {
  let fired = false;
  return {
    trigger(): boolean {
      if (fired) return false;
      fired = true;
      markStartupSplashPlayed();
      onNavigate(TARGET_AUTH_ROUTE);
      return true;
    },
    hasFired(): boolean {
      return fired;
    },
  };
}
