export type RoleSlideId = 'customer' | 'supplier' | 'manufacturer';

export type PublicRegistrableRole = RoleSlideId;

export type RoleIconName = 'cart' | 'leaf' | 'business';

export type RoleBadgeIconName = 'flash' | 'people' | 'shield-checkmark';

export interface RoleSlideDefinition {
  id: RoleSlideId;
  order: number;
  title: string;
  compactTitle: string;
  badge: string;
  badgeIcon: RoleBadgeIconName;
  description: string;
  features: readonly [string, string, string];
  ctaLabel: string;
  imageUri: string;
  iconName: RoleIconName;
  iconBg: string;
  iconColor: string;
  badgeBg: string;
  badgeTextColor: string;
  badgeBorderColor: string;
  ctaBg: string;
  ctaBorderColor: string;
  ctaTextColor: string;
  checkBg: string;
  checkColor: string;
  fallbackGradient: readonly [string, string];
}

export const AUTO_SLIDE_INTERVAL_MS = 4000;

export const ROLE_CAROUSEL_SPRING = {
  damping: 20,
  stiffness: 135,
  mass: 0.95,
} as const;

export const ROLE_SLIDES: readonly RoleSlideDefinition[] = [
  {
    id: 'customer',
    order: 1,
    title: 'Customer',
    compactTitle: 'Customer',
    badge: 'INSTANT ACCESS',
    badgeIcon: 'flash',
    description:
      'Discover authentic Andhra pickles and enjoy homemade taste.',
    features: [
      'Browse 56+ pickle varieties.',
      'Save taste preferences.',
      'Track orders and deliveries.',
    ],
    ctaLabel: 'Continue as Customer',
    imageUri: '/assets/roles/customer.jpg',
    iconName: 'cart',
    iconBg: '#B86A1A',
    iconColor: '#FFF7E8',
    badgeBg: '#3D7A22',
    badgeTextColor: '#FFF7E8',
    badgeBorderColor: '#5BA337',
    ctaBg: '#A8161A',
    ctaBorderColor: '#D42A2F',
    ctaTextColor: '#FFF7E8',
    checkBg: '#3D7A22',
    checkColor: '#FFF7E8',
    fallbackGradient: ['#6E1612', '#B86A1A'],
  },
  {
    id: 'supplier',
    order: 2,
    title: 'FPO / Supplier',
    compactTitle: 'FPO / Supplier',
    badge: 'B2B PARTNER',
    badgeIcon: 'people',
    description:
      'Supply quality agricultural raw materials to manufacturers.',
    features: [
      'List farm produce and raw materials.',
      'Receive procurement requests.',
      'Manage quotes and deliveries.',
    ],
    ctaLabel: 'Continue as FPO / Supplier',
    imageUri: '/assets/roles/supplier.jpg',
    iconName: 'leaf',
    iconBg: '#3A7420',
    iconColor: '#FFF7E8',
    badgeBg: '#F2B53A',
    badgeTextColor: '#3B0B0A',
    badgeBorderColor: '#D99920',
    ctaBg: '#2E6E24',
    ctaBorderColor: '#48933A',
    ctaTextColor: '#FFF7E8',
    checkBg: '#2E6E24',
    checkColor: '#FFF7E8',
    fallbackGradient: ['#234D1A', '#568B33'],
  },
  {
    id: 'manufacturer',
    order: 3,
    title: 'Manufacturer',
    compactTitle: 'Manufacturer',
    badge: 'APPROVAL REQUIRED',
    badgeIcon: 'shield-checkmark',
    description:
      'Register your pickle production business and grow with PicklePro.',
    features: [
      'Register with FSSAI, GST and PAN.',
      'Access procurement and production tools.',
      'Manage batches, costs and sales.',
    ],
    ctaLabel: 'Continue as Manufacturer',
    imageUri: '/assets/roles/manufacturer.jpg',
    iconName: 'business',
    iconBg: '#8E1318',
    iconColor: '#FFF7E8',
    badgeBg: '#F2B53A',
    badgeTextColor: '#3B0B0A',
    badgeBorderColor: '#D99920',
    ctaBg: '#A8161A',
    ctaBorderColor: '#D42A2F',
    ctaTextColor: '#FFF7E8',
    checkBg: '#8E1318',
    checkColor: '#FFF7E8',
    fallbackGradient: ['#5E0D0D', '#A8161A'],
  },
] as const;

export const ADMIN_SECURITY_NOTICE =
  'Verification Administrator accounts are invitation-only and assigned exclusively by an authorized Super Admin.';

export interface CoverFlowTransformInput {
  index: number;
  position: number;
  total: number;
  stageWidth: number;
  cardWidth: number;
}

export interface CoverFlowTransformResult {
  delta: number;
  absDelta: number;
  translateX: number;
  translateY: number;
  scale: number;
  rotateYDeg: number;
  opacity: number;
  zIndex: number;
  isActive: boolean;
  isVisible: boolean;
}

/**
 * Wraps any real or integer index into [0, total).
 */
export function normalizeRoleIndex(index: number, total: number = ROLE_SLIDES.length): number {
  'worklet';
  if (total <= 0) return 0;
  const mod = index % total;
  return mod < 0 ? mod + total : mod;
}

/**
 * Shortest signed circular offset from `position` to `index` in (-total/2, total/2].
 * Positive delta means the card sits to the RIGHT of center; negative means LEFT.
 */
export function shortestCircularDelta(
  index: number,
  position: number,
  total: number = ROLE_SLIDES.length
): number {
  'worklet';
  if (total <= 0) return 0;
  const raw = normalizeRoleIndex(index - position, total);
  return raw > total / 2 ? raw - total : raw;
}

/**
 * Computes responsive card dimensions that preserve a mobile-first vertical hierarchy
 * without horizontal screen overflow.
 */
export function computeRoleCardDimensions(
  stageWidth: number,
  maxStageHeight?: number
): {
  cardWidth: number;
  cardHeight: number;
  stageHeight: number;
  sideStep: number;
} {
  const safeWidth = Math.max(276, Math.min(stageWidth, 440));
  let cardWidth = Math.round(Math.max(204, Math.min(266, safeWidth * 0.675)));
  let cardHeight = Math.round(Math.max(304, Math.min(388, cardWidth * 1.44)));
  if (typeof maxStageHeight === 'number' && maxStageHeight > 260) {
    const maxCardH = Math.max(280, Math.round(maxStageHeight - 18));
    if (cardHeight > maxCardH) {
      cardHeight = maxCardH;
      cardWidth = Math.round(Math.max(198, Math.min(cardWidth, cardHeight / 1.4)));
    }
  }
  const stageHeight = cardHeight + 18;
  const sideStep = Math.round(Math.min(cardWidth * 0.78, safeWidth * 0.52));
  return { cardWidth, cardHeight, stageHeight, sideStep };
}

/**
 * Pure 3D cover-flow geometry for each card relative to continuous `position`.
 * Worklet-compatible so react-native-reanimated executes it directly on the UI thread:
 * - Active center card (delta = 0): scale 1.0, translateX 0, rotateY 0, full brightness, zIndex 40.
 * - Previous/Next cards (|delta| = 1): scale 0.78, positioned partially off-screen left/right,
 *   angled gently inward (±14°), behind the active card (zIndex 20).
 * - Wrapping card (|delta| -> 1.42..1.5): fades cleanly to opacity 0 before crossing the rear
 *   wrap boundary so 3-card continuous sideways motion has zero jumps or flicker.
 */
export function computeCoverFlowCardTransform(
  input: CoverFlowTransformInput
): CoverFlowTransformResult {
  'worklet';
  const { index, position, total, stageWidth, cardWidth } = input;
  const delta = shortestCircularDelta(index, position, total);
  const absDelta = Math.abs(delta);

  const safeWidth = Math.max(276, Math.min(stageWidth, 440));
  const sideStep = Math.min(cardWidth * 0.78, safeWidth * 0.52);

  const sign = delta < 0 ? -1 : delta > 0 ? 1 : 0;
  const translateX =
    absDelta <= 1
      ? delta * sideStep
      : sign * (sideStep + (absDelta - 1) * (sideStep * 0.65));

  const translateY = Math.min(1.4, absDelta) * 10;

  // Active = 1.0, previous/next = 0.78, wrapping exit = 0.64
  const scale =
    absDelta <= 1
      ? 1 - absDelta * 0.22
      : Math.max(0.64, 0.78 - (absDelta - 1) * 0.28);

  const rawRotateY = Math.max(-22, Math.min(22, -delta * 14));
  const rotateYDeg = rawRotateY === 0 ? 0 : rawRotateY;

  // Full brightness at center (1.0), ~0.82 at side peek, fades to 0 before 3-card ±1.5 wrap
  let opacity = 1;
  if (absDelta <= 1) {
    opacity = 1 - absDelta * 0.18;
  } else if (absDelta < 1.42) {
    const t = (absDelta - 1) / 0.42;
    opacity = 0.82 * (1 - t);
  } else {
    opacity = 0;
  }

  const zIndex = Math.max(1, Math.round(40 - absDelta * 26));
  const isActive = absDelta < 0.4;
  const isVisible = opacity > 0.01;

  return {
    delta,
    absDelta,
    translateX,
    translateY,
    scale,
    rotateYDeg,
    opacity,
    zIndex,
    isActive,
    isVisible,
  };
}

/**
 * Computes animated pagination dot width (9px inactive -> 28px wider gold active pill)
 * synchronized directly to continuous carousel `position`.
 */
export function computePaginationDotMetrics(
  dotIndex: number,
  position: number,
  total: number = ROLE_SLIDES.length
): { width: number; activeRatio: number } {
  'worklet';
  const absDelta = Math.abs(shortestCircularDelta(dotIndex, position, total));
  const activeRatio = Math.max(0, Math.min(1, 1 - absDelta));
  const width = 9 + activeRatio * 19; // 9px -> 28px
  return { width, activeRatio };
}

/**
 * Resolves the target continuous snap position after a swipe gesture ends.
 * Positive velocityX / dragOffsetPx (swipe right) moves to previous card (lower position);
 * negative velocityX / dragOffsetPx (swipe left) moves to next card (higher position).
 * Single deliberate swipes step cleanly by 1 card from dragStartPosition.
 */
export function resolveSwipeSnapPosition(
  currentPosition: number,
  velocityX: number,
  dragOffsetPx: number,
  cardWidth: number,
  dragStartPosition: number = Math.round(currentPosition)
): number {
  'worklet';
  const startCard = Math.round(dragStartPosition);
  const movedCards = currentPosition - startCard;
  const velocityThreshold = 260;
  const dragThreshold = cardWidth * 0.16;

  if (Math.abs(movedCards) >= 1.45) {
    return Math.round(currentPosition);
  }

  if (velocityX <= -velocityThreshold || dragOffsetPx <= -dragThreshold) {
    return startCard + 1;
  }

  if (velocityX >= velocityThreshold || dragOffsetPx >= dragThreshold) {
    return startCard - 1;
  }

  return startCard;
}

/**
 * Computes the next continuous forward position for automatic 4-second sliding.
 * Always advances monotonically (+1) so the last card smoothly wraps forward to Card 1.
 */
export function computeNextAutoSlidePosition(currentPosition: number): number {
  'worklet';
  return Math.round(currentPosition) + 1;
}

/**
 * Computes the shortest continuous target position from `currentPosition` to a desired
 * modulo `targetIndex` (e.g. when tapping a side card or pagination dot).
 */
export function computeShortestTargetPosition(
  currentPosition: number,
  targetIndex: number,
  total: number = ROLE_SLIDES.length
): number {
  'worklet';
  const delta = shortestCircularDelta(targetIndex, currentPosition, total);
  return currentPosition + delta;
}
