export type DropletPhase = 'assembling' | 'assembled' | 'dissolving';

export interface DropletParticle {
  id: number;
  /** Spawn offset relative to panel center (px) when assembling */
  spawnX: number;
  spawnY: number;
  /** Dock position inside the glass panel surface (px relative to center) */
  dockX: number;
  dockY: number;
  /** Outward dispersion offset relative to panel center (px) when dissolving */
  burstX: number;
  burstY: number;
  radius: number;
  aspectRatio: number;
  delayFraction: number;
  tint: 'crystal' | 'gold' | 'rose';
}

export interface EvaluatedDropletFrame {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  rotationDeg: number;
}

export interface EvaluatedGlassPanelFrame {
  opacity: number;
  scale: number;
  translateY: number;
  rippleOpacity: number;
  rippleScale: number;
}

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export const DROPLET_ASSEMBLE_DURATION_MS = 820;
export const DROPLET_DISSOLVE_DURATION_MS = 640;

/**
 * Generates deterministic water droplets arranged evenly around the perimeter and interior
 * of the glass sign-in panel for both assembly and dissolve animations.
 */
export function buildDropletParticles(count = 20): DropletParticle[] {
  const particles: DropletParticle[] = [];
  const tints: DropletParticle['tint'][] = ['crystal', 'gold', 'crystal', 'rose'];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.14);
    const ringFactor = 0.72 + ((i * 37) % 10) * 0.04;
    const spawnDistX = 165 * ringFactor;
    const spawnDistY = 195 * ringFactor;
    const dockDistX = 112 * (0.35 + ((i * 23) % 7) * 0.1);
    const dockDistY = 128 * (0.3 + ((i * 19) % 8) * 0.09);

    particles.push({
      id: i,
      spawnX: Math.round(Math.cos(angle) * spawnDistX),
      spawnY: Math.round(Math.sin(angle) * spawnDistY - 18),
      dockX: Math.round(Math.cos(angle + 0.35) * dockDistX),
      dockY: Math.round(Math.sin(angle + 0.35) * dockDistY),
      burstX: Math.round(Math.cos(angle + 0.18) * (spawnDistX * 1.18)),
      burstY: Math.round(Math.sin(angle + 0.18) * (spawnDistY * 1.16) - 24),
      radius: 5 + (i % 4) * 2.5,
      aspectRatio: 1.15 + (i % 3) * 0.12,
      delayFraction: ((i * 13) % count) / (count * 2.6),
      tint: tints[i % tints.length],
    });
  }

  return particles;
}

export const DEFAULT_DROPLET_PARTICLES = buildDropletParticles(20);

export function evaluateGlassPanelFrame(
  phase: DropletPhase,
  rawProgress: number
): EvaluatedGlassPanelFrame {
  const p = clamp01(rawProgress);

  if (phase === 'assembled') {
    return {
      opacity: 1,
      scale: 1,
      translateY: 0,
      rippleOpacity: 0,
      rippleScale: 1,
    };
  }

  if (phase === 'assembling') {
    // Glass surface materializes smoothly as droplets coalesce (0.35 -> 1.0)
    const coalesceT = easeOutCubic((p - 0.32) / 0.68);
    const rippleT = easeOutCubic((p - 0.45) / 0.55);
    return {
      opacity: coalesceT,
      scale: lerp(0.92, 1, coalesceT),
      translateY: lerp(14, 0, coalesceT),
      rippleOpacity: rippleT > 0 && rippleT < 1 ? Math.sin(rippleT * Math.PI) * 0.68 : 0,
      rippleScale: lerp(0.86, 1.07, rippleT),
    };
  }

  // 'dissolving': glass softens and breaks apart into outward water droplets
  const dissolveT = easeInOutCubic(clamp01(p / 0.78));
  const rippleT = easeOutCubic(p);
  return {
    opacity: lerp(1, 0, dissolveT),
    scale: lerp(1, 0.92, dissolveT),
    translateY: lerp(0, -10, dissolveT),
    rippleOpacity: rippleT < 0.92 ? Math.sin(rippleT * Math.PI) * 0.72 : 0,
    rippleScale: lerp(0.96, 1.12, rippleT),
  };
}

export function evaluateDropletFrame(
  particle: DropletParticle,
  phase: DropletPhase,
  rawProgress: number
): EvaluatedDropletFrame {
  const p = clamp01(rawProgress);

  if (phase === 'assembled') {
    return {
      x: particle.dockX,
      y: particle.dockY,
      scaleX: 0.25,
      scaleY: 0.25,
      opacity: 0,
      rotationDeg: 0,
    };
  }

  if (phase === 'assembling') {
    const localT = clamp01((p - particle.delayFraction) / (1 - particle.delayFraction));
    const moveT = easeInOutCubic(localT);
    const x = lerp(particle.spawnX, particle.dockX, moveT);
    const y = lerp(particle.spawnY, particle.dockY, moveT);

    // Visible while flying in; softly absorbs into glass surface at the end
    const fadeIn = clamp01(localT / 0.22);
    const absorbOut = clamp01((1 - localT) / 0.26);
    const opacity = Math.min(fadeIn, absorbOut) * 0.92;
    const stretch = 1 + Math.sin(localT * Math.PI) * 0.22;
    const scaleBase = lerp(0.85, 0.45, Math.max(0, (localT - 0.72) / 0.28));

    return {
      x,
      y,
      scaleX: scaleBase * (1 / Math.sqrt(stretch)),
      scaleY: scaleBase * stretch,
      opacity,
      rotationDeg: (Math.atan2(particle.dockY - particle.spawnY, particle.dockX - particle.spawnX) * 180) / Math.PI + 90,
    };
  }

  // 'dissolving': droplets emerge from the breaking glass card and scatter outward
  const localT = clamp01((p - particle.delayFraction * 0.65) / (1 - particle.delayFraction * 0.65));
  const moveT = easeOutCubic(localT);
  const x = lerp(particle.dockX, particle.burstX, moveT);
  const y = lerp(particle.dockY, particle.burstY, moveT);

  const emerge = clamp01(localT / 0.18);
  const evaporate = clamp01((1 - localT) / 0.34);
  const opacity = Math.min(emerge, evaporate) * 0.95;
  const scaleBase = lerp(0.55, 1.08, Math.sin(localT * Math.PI * 0.65));

  return {
    x,
    y,
    scaleX: scaleBase,
    scaleY: scaleBase * particle.aspectRatio,
    opacity,
    rotationDeg: (Math.atan2(particle.burstY - particle.dockY, particle.burstX - particle.dockX) * 180) / Math.PI + 90,
  };
}
