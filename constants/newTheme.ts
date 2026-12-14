/**
 * MA INTI PACHALLU — Official Three-Colour Vertical Brand Design System
 *
 * 1. Emerald Green (#10B981) — Top section: branding, headers, welcome, search
 * 2. Blue          (#2563EB) — Middle section: categories, content panels, dashboards
 * 3. Purple        (#7C3AED) — Bottom section: navigation, popular picks, highlights
 *
 * Supporting neutrals:
 * - White      (#FFFFFF) — cards, forms, readable surfaces
 * - Warm Cream (#FFF2D9) — food-related backgrounds & product sections
 * - Dark Text  (#1F2937) — main text on light surfaces
 */

export const BrandPalette = {
  // Official Brand Colours (exact HEX values)
  emerald: '#10B981',
  blue: '#2563EB',
  purple: '#7C3AED',
  white: '#FFFFFF',
  warmCream: '#FFF2D9',
  darkText: '#1F2937',

  // Emerald Green scale (Top zone)
  emeraldDark: '#059669',
  emeraldDeep: '#047857',
  emeraldSoft: '#ECFDF5',
  emeraldTint: '#D1FAE5',
  emeraldBorder: '#A7F3D0',
  borderEmerald: '#A7F3D0',

  // Blue scale (Middle zone)
  blueDark: '#1D4ED8',
  blueDeep: '#1E40AF',
  blueSoft: '#EFF6FF',
  blueTint: '#DBEAFE',
  blueBorder: '#BFDBFE',
  borderBlue: '#BFDBFE',

  // Purple scale (Bottom zone)
  purpleDark: '#6D28D9',
  purpleDeep: '#5B21B6',
  purpleSoft: '#F5F3FF',
  purpleTint: '#EDE9FE',
  purpleBorder: '#DDD6FE',
  borderPurple: '#DDD6FE',

  // Supporting neutrals & text hierarchy
  canvasBg: '#F8FAFC',
  surfaceMuted: '#F3F4F6',
  creamDeep: '#FDE6BD',
  creamBorder: '#F3D4A0',
  borderCream: '#F3D4A0',
  textDark: '#1F2937',
  textSecondary: '#374151',
  textMuted: '#6B7280',
  textOnColor: '#FFFFFF',
  textOnColorSoft: 'rgba(255, 255, 255, 0.90)',
  textOnColorMuted: 'rgba(255, 255, 255, 0.76)',
  border: '#E5E7EB',
  borderLight: '#E5E7EB',
  borderMedium: '#D1D5DB',

  // Semantic accents (WCAG AA on light surfaces)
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
  emeraldTop: ['#10B981', '#059669'] as const,
  blueMiddle: ['#2563EB', '#1D4ED8'] as const,
  purpleBottom: ['#7C3AED', '#6D28D9'] as const,
  verticalBackdrop: ['#ECFDF5', '#F8FAFC', '#EFF6FF', '#F5F3FF', '#EDE9FE'] as const,
  mangoPromo: ['#1D4ED8', '#2563EB', '#3B82F6'] as const,
} as const;
