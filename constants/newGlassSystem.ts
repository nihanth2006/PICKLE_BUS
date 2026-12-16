import {
  BrandPalette,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
} from './newTheme';

/**
 * MA INTI PACHALLU — Frosted Warm-Cream & Clean Glass System
 * Preserves crisp translucent readability over role-specific background illustrations
 * while keeping Emerald Top / Blue Middle / Purple Bottom accents.
 */
export const GLASS_PALETTE = {
  mint: PRIMARY_MINT,
  forest: PRIMARY_FOREST,
  cream: PRIMARY_CREAM,
  lightMint: PRIMARY_LIGHT_MINT,

  // Clean frosted warm-cream & crisp white surfaces
  lightGlassBg: 'rgba(255, 253, 247, 0.88)',
  elevatedGlassBg: 'rgba(255, 255, 255, 0.90)',
  subtleGlassBg: 'rgba(255, 255, 255, 0.78)',
  inputGlassBg: 'rgba(255, 255, 255, 0.96)',
  darkForestGlassBg: BrandPalette.emerald,
  navCapsuleGlassBg: BrandPalette.purpleDark,

  // Crisp subtle borders
  reflectiveWhiteBorder: 'rgba(255, 255, 255, 0.92)',
  reflectiveWhiteSoft: 'rgba(255, 255, 255, 0.76)',
  luminousMintBorder: '#E5E7EB',
  luminousMintRim: 'rgba(229, 231, 235, 0.85)',

  // Soft shadows
  mintHalo: 'rgba(16, 185, 129, 0.36)',
  forestDepth: 'rgba(17, 24, 39, 0.08)',
} as const;

export const GLASS_GRADIENTS = {
  lightCard: [
    'rgba(255, 255, 255, 0.92)',
    'rgba(255, 253, 247, 0.86)',
    'rgba(249, 250, 251, 0.84)',
  ] as const,
  elevatedCard: [
    'rgba(255, 255, 255, 0.94)',
    'rgba(255, 253, 247, 0.88)',
    'rgba(249, 250, 251, 0.86)',
  ] as const,
  darkForestHeader: [
    '#059669',
    '#047857',
  ] as const,
  primaryButton: [
    '#059669',
    '#047857',
  ] as const,
  darkForestButton: [
    '#059669',
    '#047857',
  ] as const,
  secondaryButton: [
    'rgba(255, 255, 255, 0.96)',
    'rgba(249, 250, 251, 0.92)',
  ] as const,
  activeNavPill: [
    '#FFFFFF',
    '#FFFFFF',
  ] as const,
  purpleCapsule: [
    '#7C3AED',
    '#6D28D9',
    '#5B21B6',
  ] as const,
  ambientCanvas: [
    '#FFFDF7',
    '#FEF9EE',
    '#F9FAFB',
    '#EFF6FF',
    '#F5F3FF',
  ] as const,
} as const;

const isWeb = typeof document !== 'undefined';

export const UltraGlass = {
  card: (blurPx = 14) =>
    isWeb
      ? ({
          backdropFilter: `blur(${blurPx}px)`,
          WebkitBackdropFilter: `blur(${blurPx}px)`,
          boxShadow: '0 4px 16px rgba(17, 24, 39, 0.06)',
          transition: 'transform 160ms ease, box-shadow 180ms ease, border-color 180ms ease',
        } as any)
      : undefined,

  elevated: (blurPx = 16) =>
    isWeb
      ? ({
          backdropFilter: `blur(${blurPx}px)`,
          WebkitBackdropFilter: `blur(${blurPx}px)`,
          boxShadow: '0 8px 24px rgba(17, 24, 39, 0.08)',
          transition: 'transform 160ms ease, box-shadow 180ms ease, border-color 180ms ease',
        } as any)
      : undefined,

  darkForest: (_blurPx = 14) =>
    isWeb
      ? ({
          boxShadow: '0 4px 14px rgba(5, 150, 105, 0.18)',
          transition: 'transform 160ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  capsule: (_blurPx = 18) =>
    isWeb
      ? ({
          boxShadow: '0 10px 26px rgba(109, 40, 217, 0.36)',
        } as any)
      : undefined,

  activeNavPill: () =>
    isWeb
      ? ({
          boxShadow: '0 2px 8px rgba(17, 24, 39, 0.10)',
        } as any)
      : undefined,

  input: (blurPx = 12) =>
    isWeb
      ? ({
          backdropFilter: `blur(${blurPx}px)`,
          WebkitBackdropFilter: `blur(${blurPx}px)`,
          boxShadow: '0 2px 10px rgba(17, 24, 39, 0.05)',
          transition: 'border-color 160ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  buttonPrimary: (_radiusOrBlur?: number) =>
    isWeb
      ? ({
          boxShadow: '0 4px 12px rgba(5, 150, 105, 0.24)',
          transition: 'transform 140ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  buttonSecondary: (_radiusOrBlur?: number) =>
    isWeb
      ? ({
          boxShadow: '0 2px 8px rgba(17, 24, 39, 0.06)',
          transition: 'transform 140ms ease, box-shadow 180ms ease',
        } as any)
      : undefined,

  pill: (_radiusOrBlur?: number) =>
    isWeb
      ? ({
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
        } as any)
      : undefined,

  avatarGlow: (_size?: number) =>
    isWeb
      ? ({
          boxShadow:
            '0 0 0 2px #FFFFFF, 0 0 22px rgba(16, 185, 129, 0.50), 0 4px 12px rgba(17, 24, 39, 0.14)',
        } as any)
      : undefined,
} as const;

let glassStylesInjected = false;

export function injectNewGlassStyles(): void {
  if (!isWeb || glassStylesInjected || typeof document === 'undefined') return;
  glassStylesInjected = true;
}
