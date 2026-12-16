/**
 * MA INTI PACHALLU — Official 3-Zone Emerald / Blue / Purple + Warm Cream Design System
 *
 * 1. Top Zone (Headers, Navigation TopBar, Primary CTAs): Emerald Green (#059669 -> #047857)
 * 2. Middle Zone (Interactive Highlight, Active Selection, Badges, Section Links): Blue (#2563EB -> #1D4ED8)
 * 3. Bottom Zone (Floating Bottom Navigation Capsule & Secondary Accents): Purple (#7C3AED -> #6D28D9)
 * 4. Page & Frosted Card Surfaces: Warm Cream (#FFFDF7) & Crisp White (#FFFFFF) with Charcoal Text (#111827)
 */

export const PRIMARY_MINT = '#D1FAE5' as const;
export const PRIMARY_FOREST = '#0E6626' as const;
export const PRIMARY_CREAM = '#FFFDF7' as const;
export const PRIMARY_LIGHT_MINT = '#ECFDF5' as const;

/**
 * Global Forest Green Header Redesign Tokens:
 * Forest Green: #0E6626 (Exact required header primary background)
 * Secondary Division: #0A4B1C (Subtle darker forest-green shade)
 * Antique Gold Border: #D4AF37
 */
export const FOREST_GREEN_HEADER = '#0E6626' as const;
export const FOREST_GREEN_HEADER_DARK = '#0A4B1C' as const;
export const HEADER_BORDER_GOLD = '#D4AF37' as const;
export const HEADER_GOLD_ACCENT = '#D4AF37' as const;

export const FreshMintTheme = {
  mint: PRIMARY_MINT,
  forest: '#111827',
  cream: PRIMARY_CREAM,
  lightMint: PRIMARY_LIGHT_MINT,

  forestDark: '#047857',
  forestMid: '#059669',
  forestSoftText: '#4B5563',
  forestMutedText: '#6B7280',
  mintDeep: '#10B981',
  mintBorder: '#A7F3D0',
  lightMintBorder: '#E5E7EB',
  creamSurface: '#FFFDF7',
  cardWhite: '#FFFFFF',
  forestShadow: 'rgba(17, 24, 39, 0.08)',
  forestShadowStrong: 'rgba(5, 150, 105, 0.24)',
} as const;

export const BrandPalette = {
  // Core MA INTI PACHALLU 3-Zone Brand Tokens
  emerald: '#059669',
  blue: '#2563EB',
  purple: '#7C3AED',
  white: '#FFFFFF',
  warmCream: '#FFFDF7',
  darkText: '#111827',

  // Compatibility token names
  mint: PRIMARY_MINT,
  forest: '#059669',
  cream: '#FFFDF7',
  lightMint: PRIMARY_LIGHT_MINT,
  forestDark: '#047857',
  forestMid: '#10B981',

  // Emerald scale (Zone 1 — Top Header & Primary Actions)
  emeraldDark: '#047857',
  emeraldDeep: '#065F46',
  emeraldSoft: '#ECFDF5',
  emeraldTint: '#D1FAE5',
  emeraldBorder: '#A7F3D0',
  borderEmerald: '#A7F3D0',

  // Blue scale (Zone 2 — Interactive Links, Selected Borders & Badges)
  blueDark: '#1D4ED8',
  blueDeep: '#1E40AF',
  blueSoft: '#EFF6FF',
  blueTint: '#DBEAFE',
  blueBorder: '#93C5FD',
  borderBlue: '#93C5FD',

  // Purple scale (Zone 3 — Floating Bottom Tab Capsule & Status Accents)
  purpleDark: '#6D28D9',
  purpleDeep: '#5B21B6',
  purpleSoft: '#F5F3FF',
  purpleTint: '#EDE9FE',
  purpleBorder: '#C4B5FD',
  borderPurple: '#C4B5FD',

  // Neutral Surfaces, Warm Cream Canvas & High-Contrast Typography
  canvasBg: '#FFFDF7',
  surfaceMuted: '#F9FAFB',
  creamDeep: '#FEF9EE',
  creamBorder: '#E5E7EB',
  borderCream: '#FDE68A',
  textDark: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textOnColor: '#FFFFFF',
  textOnColorSoft: 'rgba(255, 255, 255, 0.90)',
  textOnColorMuted: 'rgba(255, 255, 255, 0.78)',
  border: '#E5E7EB',
  borderLight: '#F3F4F6',
  borderMedium: '#D1D5DB',

  // Semantic accents
  warning: '#D97706',
  amberText: '#B45309',
  amberBg: '#FEF3C7',
  amberBorder: '#FDE68A',
  danger: '#DC2626',
  dangerDark: '#B91C1C',
  dangerBg: '#FEF2F2',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
} as const;

export const ZoneGradients = {
  forestHeader: ['#0E6626', '#0E6626'] as const,
  mintHighlight: ['#ECFDF5', '#D1FAE5'] as const,
  creamSurface: ['#FFFDF7', '#F9FAFB'] as const,

  emeraldTop: ['#0E6626', '#0E6626'] as const,
  blueMiddle: ['#2563EB', '#1D4ED8'] as const,
  purpleBottom: ['#7C3AED', '#6D28D9', '#5B21B6'] as const,
  verticalBackdrop: [
    '#FFFDF7',
    '#FEF9EE',
    '#F9FAFB',
    '#EFF6FF',
    '#F5F3FF',
  ] as const,
  mangoPromo: ['#064E3B', '#047857', '#059669'] as const,
} as const;
