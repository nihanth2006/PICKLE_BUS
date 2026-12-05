import { Platform } from 'react-native';

export const Colors = {
  primaryGreen: '#245C3A',
  darkGreen: '#173E29',
  paleGreen: '#E8F0E9',
  softGreenBorder: '#BAC8BD',
  turmericYellow: '#E6AD35',
  turmericSoft: '#FFF0CF',
  turmericBanner: '#FFF8E8',
  turmericText: '#895D0C',
  chiliRed: '#C74635',
  chiliRedDark: '#B83F31',
  chiliRedSoft: '#FDE9E6',
  cream: '#FAF8F2',
  creamDark: '#F1EEE5',
  creamWarm: '#F6F4EE',
  white: '#FFFFFF',
  ink: '#252923',
  muted: '#687368',
  mutedLight: '#879087',
  line: '#E4E6DF',
  blue: '#35617D',
  blueSoft: '#E7EFF5',
  grey: '#6D746E',
  greySoft: '#ECEEEA',
  goldLight: '#F1C45E',
  mintText: '#D8E0DA',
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
  lg: 14,
  xl: 18,
  xxl: 22,
  pill: 999,
} as const;

export const Shadows = {
  card: Platform.select({
    ios: {
      shadowColor: '#173E29',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#173E29',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
  }),
  primaryBtn: Platform.select({
    ios: {
      shadowColor: '#245C3A',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.18,
      shadowRadius: 12,
    },
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: '#245C3A',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.18,
      shadowRadius: 12,
    },
  }),
  toast: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
    },
    android: {
      elevation: 8,
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.25,
      shadowRadius: 16,
    },
  }),
};

export type StatusTone = 'green' | 'amber' | 'red' | 'blue' | 'grey';

export const StatusColors: Record<StatusTone, { bg: string; text: string }> = {
  green: { bg: '#E8F0E9', text: '#245C3A' },
  amber: { bg: '#FFF0CF', text: '#895D0C' },
  red: { bg: '#FDE9E6', text: '#A2382B' },
  blue: { bg: '#E7EFF5', text: '#35617D' },
  grey: { bg: '#ECEEEA', text: '#6D746E' },
};
