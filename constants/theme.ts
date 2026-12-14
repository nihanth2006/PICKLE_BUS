import { Platform } from 'react-native';
import { BrandPalette, ZoneGradients } from './newTheme';

export { BrandPalette, ZoneGradients };

/**
 * Legacy `Burgundy` export preserved for backward compatibility across all 70+ screens,
 * remapped cleanly to the official MA INTI PACHALLU Three-Colour Vertical Design System:
 * - Emerald Green (#10B981) Top Zone
 * - Blue (#2563EB) Middle Zone
 * - Purple (#7C3AED) Bottom Zone
 * - White (#FFFFFF) / Warm Cream (#FFF2D9) Light Surfaces with Dark Text (#1F2937)
 */
export const Burgundy = {
  // Zone primaries & structural anchors
  wineDeep: BrandPalette.emeraldDeep,
  wineDark: BrandPalette.emeraldDark,
  burgundy: BrandPalette.emerald,
  burgundyMid: BrandPalette.blue,
  chilliRed: BrandPalette.emerald,
  chilliGlow: BrandPalette.blue,

  // Text hierarchy on light White/Warm Cream surfaces (WCAG AA compliant)
  cream: BrandPalette.darkText,
  creamSoft: BrandPalette.textSecondary,
  creamMuted: BrandPalette.textMuted,
  creamSubtle: BrandPalette.surfaceMuted,

  // Accent highlights (Blue middle-zone accent, readable on white & cream)
  gold: BrandPalette.blue,
  goldLight: BrandPalette.blueDark,
  goldSoft: BrandPalette.blueSoft,

  // Crisp light card & form surfaces
  glass: BrandPalette.white,
  glassElevated: BrandPalette.white,
  glassLight: BrandPalette.warmCream,
  glassDark: BrandPalette.blueSoft,
  glassInput: BrandPalette.white,
  glassCapsule: BrandPalette.purple,

  // Clean light-mode borders
  glassBorder: BrandPalette.borderLight,
  glassBorderBright: BrandPalette.borderMedium,
  glassBorderStrong: BrandPalette.blueBorder,
  glassHighlightTop: 'rgba(255, 255, 255, 0.90)',
  glassHighlightMid: 'rgba(255, 255, 255, 0.25)',
  glassGlowOuter: 'rgba(37, 99, 235, 0.14)',

  // Primary action button tokens (Emerald Green + White text)
  creamBtnBg: BrandPalette.emerald,
  creamBtnText: BrandPalette.white,

  // Semantic light-mode badge & feedback tokens
  mintText: BrandPalette.emeraldDeep,
  mintBg: BrandPalette.emeraldSoft,
  mintBorder: BrandPalette.emeraldBorder,
  amberText: BrandPalette.amberText,
  amberBg: BrandPalette.amberBg,
  amberBorder: BrandPalette.amberBorder,
  redText: BrandPalette.dangerDark,
  redBg: BrandPalette.dangerBg,
  redBorder: BrandPalette.dangerBorder,
  blueText: BrandPalette.blueDark,
  blueBg: BrandPalette.blueSoft,
  blueBorder: BrandPalette.blueBorder,
  purpleText: BrandPalette.purpleDark,
  purpleBg: BrandPalette.purpleSoft,
  purpleBorder: BrandPalette.purpleBorder,
  greyText: BrandPalette.textSecondary,
  greyBg: BrandPalette.surfaceMuted,
  greyBorder: BrandPalette.borderMedium,
} as const;

export const Colors = {
  primaryGreen: BrandPalette.emerald,
  darkGreen: BrandPalette.darkText,
  paleGreen: BrandPalette.emeraldSoft,
  softGreenBorder: BrandPalette.emeraldBorder,
  turmericYellow: BrandPalette.blue,
  turmericSoft: BrandPalette.blueSoft,
  turmericBanner: BrandPalette.warmCream,
  turmericText: BrandPalette.blueDark,
  chiliRed: BrandPalette.danger,
  chiliRedDark: BrandPalette.dangerDark,
  chiliRedSoft: BrandPalette.dangerBg,
  cream: BrandPalette.canvasBg,
  creamDark: BrandPalette.warmCream,
  creamWarm: BrandPalette.warmCream,
  white: BrandPalette.white,
  ink: BrandPalette.darkText,
  muted: BrandPalette.textSecondary,
  mutedLight: BrandPalette.textMuted,
  line: BrandPalette.borderLight,
  blue: BrandPalette.blue,
  blueSoft: BrandPalette.blueSoft,
  purple: BrandPalette.purple,
  purpleSoft: BrandPalette.purpleSoft,
  grey: BrandPalette.textMuted,
  greySoft: BrandPalette.surfaceMuted,
  goldLight: BrandPalette.blueDark,
  mintText: BrandPalette.emeraldDeep,

  // Unified MA INTI PACHALLU Three-Colour Role Theme Accents
  customerBurgundy: BrandPalette.emerald,
  customerChilli: BrandPalette.blue,
  customerCream: BrandPalette.warmCream,
  customerGold: BrandPalette.purple,
  mfgForestGreen: BrandPalette.emerald,
  mfgEmerald: BrandPalette.blue,
  mfgSage: BrandPalette.purple,
  mfgCream: BrandPalette.warmCream,
  mfgGold: BrandPalette.blue,
  supplierOlive: BrandPalette.emerald,
  supplierAmber: BrandPalette.blue,
  supplierGold: BrandPalette.purple,
  supplierCream: BrandPalette.warmCream,
} as const;

const UNIFIED_TRICOLOUR_ROLE_THEME = {
  primary: BrandPalette.emerald,
  deep: BrandPalette.emeraldDark,
  wine: BrandPalette.purple,
  cream: BrandPalette.warmCream,
  gold: BrandPalette.blue,
  canvas: BrandPalette.canvasBg,
  glassBg: BrandPalette.white,
  glassBorder: BrandPalette.borderLight,
  heroBg: BrandPalette.blue,
  heroBorder: BrandPalette.blueBorder,
  pillActive: BrandPalette.emerald,
  shadow: '#0F172A',
} as const;

export const RoleThemes = {
  customer: UNIFIED_TRICOLOUR_ROLE_THEME,
  manufacturer: UNIFIED_TRICOLOUR_ROLE_THEME,
  supplier: UNIFIED_TRICOLOUR_ROLE_THEME,
  verification_admin: UNIFIED_TRICOLOUR_ROLE_THEME,
} as const;

export const Fonts = {
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  serif: 'DMSerifDisplay_400Regular',
  serifItalic: 'DMSerifDisplay_400Regular_Italic',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
} as const;

export const Shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 14,
    },
    android: {
      elevation: 3,
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 14,
    },
  }),
  primaryBtn: Platform.select({
    ios: {
      shadowColor: '#059669',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.24,
      shadowRadius: 10,
    },
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: '#059669',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.24,
      shadowRadius: 10,
    },
  }),
  toast: Platform.select({
    ios: {
      shadowColor: '#5B21B6',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.24,
      shadowRadius: 18,
    },
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: '#5B21B6',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.24,
      shadowRadius: 18,
    },
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 20,
    },
    android: {
      elevation: 5,
    },
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 20,
    },
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#5B21B6',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.22,
      shadowRadius: 22,
    },
    android: {
      elevation: 7,
    },
    default: {
      shadowColor: '#5B21B6',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.22,
      shadowRadius: 22,
    },
  }),
};

export type StatusTone = 'green' | 'amber' | 'red' | 'blue' | 'grey' | 'purple';

export const StatusColors: Record<
  StatusTone,
  { bg: string; text: string; border: string }
> = {
  green: {
    bg: BrandPalette.emeraldSoft,
    text: BrandPalette.emeraldDeep,
    border: BrandPalette.emeraldBorder,
  },
  amber: {
    bg: BrandPalette.amberBg,
    text: BrandPalette.amberText,
    border: BrandPalette.amberBorder,
  },
  red: {
    bg: BrandPalette.dangerBg,
    text: BrandPalette.dangerDark,
    border: BrandPalette.dangerBorder,
  },
  blue: {
    bg: BrandPalette.blueSoft,
    text: BrandPalette.blueDark,
    border: BrandPalette.blueBorder,
  },
  purple: {
    bg: BrandPalette.purpleSoft,
    text: BrandPalette.purpleDark,
    border: BrandPalette.purpleBorder,
  },
  grey: {
    bg: BrandPalette.surfaceMuted,
    text: BrandPalette.textSecondary,
    border: BrandPalette.borderMedium,
  },
};

export const WebGlassStyle = {
  card: (_blurPx = 16) =>
    Platform.OS === 'web'
      ? ({
          boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)',
        } as any)
      : undefined,
  elevated: (_blurPx = 18) =>
    Platform.OS === 'web'
      ? ({
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.09), 0 2px 6px rgba(15, 23, 42, 0.05)',
        } as any)
      : undefined,
  input: (_blurPx = 12) =>
    Platform.OS === 'web'
      ? ({
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
        } as any)
      : undefined,
  capsule: (_blurPx = 22) =>
    Platform.OS === 'web'
      ? ({
          boxShadow: '0 10px 28px rgba(91, 33, 182, 0.28), 0 2px 8px rgba(15, 23, 42, 0.12)',
        } as any)
      : undefined,
};
