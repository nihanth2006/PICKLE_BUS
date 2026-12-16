import { Platform } from 'react-native';
import {
  BrandPalette,
  FOREST_GREEN_HEADER,
  FOREST_GREEN_HEADER_DARK,
  FreshMintTheme,
  HEADER_BORDER_GOLD,
  HEADER_GOLD_ACCENT,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
  ZoneGradients,
} from './newTheme';

import {
  GLASS_GRADIENTS,
  GLASS_PALETTE,
  UltraGlass,
  injectNewGlassStyles,
} from './newGlassSystem';

export { BurgundyCanvas } from '@/components/common/BurgundyCanvas';

export {
  BrandPalette,
  FOREST_GREEN_HEADER,
  FOREST_GREEN_HEADER_DARK,
  FreshMintTheme,
  GLASS_GRADIENTS,
  GLASS_PALETTE,
  HEADER_BORDER_GOLD,
  HEADER_GOLD_ACCENT,
  PRIMARY_CREAM,
  PRIMARY_FOREST,
  PRIMARY_LIGHT_MINT,
  PRIMARY_MINT,
  UltraGlass,
  ZoneGradients,
  injectNewGlassStyles,
};

/**
 * Restored MA INTI PACHALLU 3-Zone Palette compatibility mapping:
 * - Warm Cream & Crisp White frosted surfaces
 * - Dark Charcoal (#111827) headings & labels
 * - Emerald Green (#059669), Blue (#2563EB), Purple (#7C3AED) accents
 */
export const Burgundy = {
  wineDeep: BrandPalette.emeraldDeep,
  wineDark: BrandPalette.emeraldDark,
  burgundy: BrandPalette.emerald,
  burgundyMid: BrandPalette.emeraldDark,
  chilliRed: BrandPalette.emerald,
  chilliGlow: BrandPalette.blue,

  // High-contrast dark charcoal typography on light frosted surfaces
  cream: BrandPalette.darkText,
  creamSoft: BrandPalette.textSecondary,
  creamMuted: BrandPalette.textMuted,
  creamSubtle: BrandPalette.borderLight,

  // Accent highlights
  gold: BrandPalette.emerald,
  goldLight: BrandPalette.blue,
  goldSoft: BrandPalette.emeraldSoft,

  // Frosted white / warm cream surfaces
  glass: GLASS_PALETTE.lightGlassBg,
  glassElevated: GLASS_PALETTE.elevatedGlassBg,
  glassLight: 'rgba(255, 255, 255, 0.84)',
  glassDark: GLASS_PALETTE.subtleGlassBg,
  glassInput: GLASS_PALETTE.inputGlassBg,
  glassCapsule: GLASS_PALETTE.navCapsuleGlassBg,

  // Clean crisp borders
  glassBorder: '#E5E7EB',
  glassBorderBright: '#FFFFFF',
  glassBorderStrong: '#D1D5DB',
  glassHighlightTop: 'rgba(255, 255, 255, 0.92)',
  glassHighlightMid: 'rgba(255, 255, 255, 0.45)',
  glassGlowOuter: 'rgba(17, 24, 39, 0.06)',

  // Primary action button tokens (Emerald Green + White text)
  creamBtnBg: BrandPalette.emerald,
  creamBtnText: '#FFFFFF',

  // Semantic badge & feedback tokens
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
  greyBg: '#F3F4F6',
  greyBorder: '#E5E7EB',
} as const;

export const Colors = {
  primaryGreen: BrandPalette.emerald,
  darkGreen: BrandPalette.emeraldDark,
  paleGreen: BrandPalette.emeraldSoft,
  softGreenBorder: BrandPalette.emeraldBorder,
  turmericYellow: BrandPalette.warning,
  turmericSoft: BrandPalette.amberBg,
  turmericBanner: BrandPalette.warmCream,
  turmericText: BrandPalette.amberText,
  chiliRed: BrandPalette.danger,
  chiliRedDark: BrandPalette.dangerDark,
  chiliRedSoft: BrandPalette.dangerBg,
  cream: BrandPalette.warmCream,
  creamDark: '#F3F4F6',
  creamWarm: BrandPalette.warmCream,
  white: '#FFFFFF',
  ink: BrandPalette.darkText,
  muted: BrandPalette.textSecondary,
  mutedLight: BrandPalette.textMuted,
  line: BrandPalette.border,
  blue: BrandPalette.blue,
  blueSoft: BrandPalette.blueSoft,
  purple: BrandPalette.purple,
  purpleSoft: BrandPalette.purpleSoft,
  grey: BrandPalette.textMuted,
  greySoft: '#F3F4F6',
  goldLight: BrandPalette.blue,
  mintText: BrandPalette.emeraldDeep,

  // Role Accents
  customerBurgundy: BrandPalette.emerald,
  customerChilli: BrandPalette.blue,
  customerCream: BrandPalette.warmCream,
  customerGold: BrandPalette.purple,
  mfgForestGreen: BrandPalette.emerald,
  mfgEmerald: BrandPalette.emeraldDark,
  mfgSage: BrandPalette.emeraldSoft,
  mfgCream: BrandPalette.warmCream,
  mfgGold: BrandPalette.blue,
  supplierOlive: BrandPalette.emerald,
  supplierAmber: BrandPalette.blue,
  supplierGold: BrandPalette.purple,
  supplierCream: BrandPalette.warmCream,
} as const;

const RESTORED_ROLE_THEME = {
  primary: BrandPalette.emerald,
  deep: BrandPalette.emeraldDark,
  wine: BrandPalette.emerald,
  cream: BrandPalette.warmCream,
  gold: BrandPalette.blue,
  canvas: BrandPalette.warmCream,
  glassBg: '#FFFFFF',
  glassBorder: BrandPalette.border,
  heroBg: BrandPalette.emerald,
  heroBorder: BrandPalette.emeraldBorder,
  pillActive: '#FFFFFF',
  shadow: '#111827',
} as const;

export const RoleThemes = {
  customer: RESTORED_ROLE_THEME,
  manufacturer: RESTORED_ROLE_THEME,
  supplier: RESTORED_ROLE_THEME,
  verification_admin: RESTORED_ROLE_THEME,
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
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
  }),
  primaryBtn: Platform.select({
    ios: {
      shadowColor: BrandPalette.emerald,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.22,
      shadowRadius: 10,
    },
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: BrandPalette.emerald,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.22,
      shadowRadius: 10,
    },
  }),
  toast: Platform.select({
    ios: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.20,
      shadowRadius: 16,
    },
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.20,
      shadowRadius: 16,
    },
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 18,
    },
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 18,
    },
  }),
  floating: Platform.select({
    ios: {
      shadowColor: BrandPalette.purpleDark,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.28,
      shadowRadius: 20,
    },
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: BrandPalette.purpleDark,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.28,
      shadowRadius: 20,
    },
  }),
  soft: Platform.select({
    ios: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#111827',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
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
    bg: '#F3F4F6',
    text: BrandPalette.textSecondary,
    border: '#E5E7EB',
  },
};

export const WebGlassStyle = {
  card: (blurPx = 14) => UltraGlass.card(blurPx),
  elevated: (blurPx = 16) => UltraGlass.elevated(blurPx),
  input: (blurPx = 12) => UltraGlass.input(blurPx),
  capsule: (blurPx = 18) => UltraGlass.capsule(blurPx),
  darkForest: (blurPx = 14) => UltraGlass.darkForest(blurPx),
  pill: () => UltraGlass.pill(),
};
