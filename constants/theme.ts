import { Platform } from 'react-native';

export const Burgundy = {
  wineDeep: '#240605',
  wineDark: '#300B0A',
  burgundy: '#4A100C',
  burgundyMid: '#6E1613',
  chilliRed: '#A8161A',
  chilliGlow: '#D12B2B',
  cream: '#FFF3DF',
  creamSoft: 'rgba(255, 243, 223, 0.86)',
  creamMuted: 'rgba(255, 243, 223, 0.64)',
  creamSubtle: 'rgba(255, 243, 223, 0.14)',
  gold: '#F2B53A',
  goldLight: '#F8D070',
  goldSoft: 'rgba(242, 181, 58, 0.22)',
  // Ultra-translucent luminous frosted glass tokens
  glass: 'rgba(116, 24, 20, 0.27)',
  glassElevated: 'rgba(146, 30, 24, 0.34)',
  glassLight: 'rgba(255, 232, 208, 0.12)',
  glassDark: 'rgba(42, 8, 7, 0.56)',
  glassInput: 'rgba(54, 12, 11, 0.36)',
  glassCapsule: 'rgba(64, 14, 13, 0.44)',
  glassBorder: 'rgba(255, 236, 214, 0.28)',
  glassBorderBright: 'rgba(255, 246, 232, 0.42)',
  glassBorderStrong: 'rgba(248, 208, 112, 0.46)',
  glassHighlightTop: 'rgba(255, 244, 228, 0.22)',
  glassHighlightMid: 'rgba(255, 232, 204, 0.04)',
  glassGlowOuter: 'rgba(209, 43, 43, 0.26)',
  creamBtnBg: '#FFF3DF',
  creamBtnText: '#4A100C',
  mintText: '#A7E3B8',
  mintBg: 'rgba(34, 168, 96, 0.24)',
  mintBorder: 'rgba(167, 227, 184, 0.44)',
  amberText: '#F8D070',
  amberBg: 'rgba(242, 181, 58, 0.20)',
  amberBorder: 'rgba(248, 208, 112, 0.44)',
  redText: '#FFB4AC',
  redBg: 'rgba(204, 34, 38, 0.28)',
  redBorder: 'rgba(255, 180, 172, 0.44)',
  blueText: '#BCE0F7',
  blueBg: 'rgba(72, 160, 220, 0.24)',
  blueBorder: 'rgba(188, 224, 247, 0.42)',
  greyText: 'rgba(255, 243, 223, 0.84)',
  greyBg: 'rgba(255, 243, 223, 0.14)',
  greyBorder: 'rgba(255, 243, 223, 0.26)',
} as const;

export const Colors = {
  primaryGreen: '#A8161A',
  darkGreen: '#FFF3DF',
  paleGreen: 'rgba(168, 22, 26, 0.24)',
  softGreenBorder: 'rgba(255, 236, 214, 0.30)',
  turmericYellow: '#F2B53A',
  turmericSoft: 'rgba(242, 181, 58, 0.20)',
  turmericBanner: 'rgba(242, 181, 58, 0.16)',
  turmericText: '#F8D070',
  chiliRed: '#D12B2B',
  chiliRedDark: '#FFB4AC',
  chiliRedSoft: 'rgba(204, 34, 38, 0.28)',
  cream: '#300B0A',
  creamDark: '#4A100C',
  creamWarm: 'rgba(116, 24, 20, 0.28)',
  white: '#FFFFFF',
  ink: '#FFF3DF',
  muted: 'rgba(255, 243, 223, 0.78)',
  mutedLight: 'rgba(255, 243, 223, 0.58)',
  line: 'rgba(255, 236, 214, 0.22)',
  blue: '#7CC4F2',
  blueSoft: 'rgba(72, 160, 220, 0.24)',
  grey: 'rgba(255, 243, 223, 0.72)',
  greySoft: 'rgba(255, 243, 223, 0.14)',
  goldLight: '#F8D070',
  mintText: '#A7E3B8',
  // Unified MA INTI PACHALLU Role Theme Accents
  customerBurgundy: '#4A100C',
  customerChilli: '#A8161A',
  customerCream: '#FFF3DF',
  customerGold: '#F2B53A',
  mfgForestGreen: '#4A100C',
  mfgEmerald: '#A8161A',
  mfgSage: '#F8D070',
  mfgCream: '#FFF3DF',
  mfgGold: '#F2B53A',
  supplierOlive: '#4A100C',
  supplierAmber: '#F2B53A',
  supplierGold: '#F8D070',
  supplierCream: '#FFF3DF',
} as const;

const UNIFIED_BURGUNDY_ROLE_THEME = {
  primary: '#A8161A',
  deep: '#4A100C',
  wine: '#300B0A',
  cream: '#FFF3DF',
  gold: '#F2B53A',
  canvas: '#300B0A',
  glassBg: 'rgba(116, 24, 20, 0.28)',
  glassBorder: 'rgba(255, 236, 214, 0.28)',
  heroBg: 'rgba(146, 30, 24, 0.34)',
  heroBorder: 'rgba(248, 208, 112, 0.46)',
  pillActive: '#A8161A',
  shadow: '#1A0404',
} as const;

export const RoleThemes = {
  customer: UNIFIED_BURGUNDY_ROLE_THEME,
  manufacturer: UNIFIED_BURGUNDY_ROLE_THEME,
  supplier: UNIFIED_BURGUNDY_ROLE_THEME,
  verification_admin: UNIFIED_BURGUNDY_ROLE_THEME,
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
      shadowColor: '#160303',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.38,
      shadowRadius: 18,
    },
    android: {
      elevation: 6,
    },
    default: {
      shadowColor: '#160303',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.38,
      shadowRadius: 18,
    },
  }),
  primaryBtn: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 12,
    },
    android: {
      elevation: 5,
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 12,
    },
  }),
  toast: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.45,
      shadowRadius: 20,
    },
    android: {
      elevation: 10,
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.45,
      shadowRadius: 20,
    },
  }),
};

export type StatusTone = 'green' | 'amber' | 'red' | 'blue' | 'grey';

export const StatusColors: Record<
  StatusTone,
  { bg: string; text: string; border: string }
> = {
  green: {
    bg: 'rgba(34, 168, 96, 0.24)',
    text: '#A7E3B8',
    border: 'rgba(167, 227, 184, 0.44)',
  },
  amber: {
    bg: 'rgba(242, 181, 58, 0.20)',
    text: '#F8D070',
    border: 'rgba(248, 208, 112, 0.44)',
  },
  red: {
    bg: 'rgba(204, 34, 38, 0.28)',
    text: '#FFB4AC',
    border: 'rgba(255, 180, 172, 0.44)',
  },
  blue: {
    bg: 'rgba(72, 160, 220, 0.24)',
    text: '#BCE0F7',
    border: 'rgba(188, 224, 247, 0.42)',
  },
  grey: {
    bg: 'rgba(255, 243, 223, 0.14)',
    text: 'rgba(255, 243, 223, 0.86)',
    border: 'rgba(255, 243, 223, 0.26)',
  },
};

export const WebGlassStyle = {
  card: (blurPx = 22) =>
    Platform.OS === 'web'
      ? ({
          backdropFilter: `blur(${blurPx}px) saturate(145%)`,
          WebkitBackdropFilter: `blur(${blurPx}px) saturate(145%)`,
          boxShadow:
            'inset 0 1px 1px rgba(255, 244, 228, 0.28), inset 0 -1px 0 rgba(42, 8, 7, 0.22), 0 10px 28px rgba(16, 3, 3, 0.42), 0 0 22px rgba(209, 43, 43, 0.14)',
        } as any)
      : undefined,
  elevated: (blurPx = 24) =>
    Platform.OS === 'web'
      ? ({
          backdropFilter: `blur(${blurPx}px) saturate(155%)`,
          WebkitBackdropFilter: `blur(${blurPx}px) saturate(155%)`,
          boxShadow:
            'inset 0 1px 1px rgba(255, 244, 228, 0.36), 0 14px 34px rgba(16, 3, 3, 0.48), 0 0 26px rgba(242, 181, 58, 0.12)',
        } as any)
      : undefined,
  input: (blurPx = 18) =>
    Platform.OS === 'web'
      ? ({
          backdropFilter: `blur(${blurPx}px) saturate(135%)`,
          WebkitBackdropFilter: `blur(${blurPx}px) saturate(135%)`,
          boxShadow:
            'inset 0 1px 1px rgba(255, 243, 223, 0.18), 0 4px 16px rgba(16, 3, 3, 0.26)',
        } as any)
      : undefined,
  capsule: (blurPx = 28) =>
    Platform.OS === 'web'
      ? ({
          backdropFilter: `blur(${blurPx}px) saturate(165%)`,
          WebkitBackdropFilter: `blur(${blurPx}px) saturate(165%)`,
          boxShadow:
            'inset 0 1px 1px rgba(255, 244, 228, 0.34), inset 0 -1px 0 rgba(36, 6, 5, 0.35), 0 16px 38px rgba(14, 2, 2, 0.56), 0 0 28px rgba(168, 22, 26, 0.24)',
        } as any)
      : undefined,
};
