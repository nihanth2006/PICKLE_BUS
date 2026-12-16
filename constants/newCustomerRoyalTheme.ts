import { Platform, StyleSheet } from 'react-native';

/**
 * Traditional Royal Green-and-Gold Design System for MA INTI PACHALLU Customer Role.
 * Primary Reference: /assets/aistudio/image_b2d7ea71.png
 */
export const CustomerRoyalPalette = {
  // Primary Palette
  deepEmerald: '#006B35',
  royalForest: '#004D2B',
  richLeaf: '#008C45',
  royalGold: '#D4A62A',
  brightGold: '#FFD95A',
  warmCream: '#FFF4DF',
  ivoryWhite: '#FFFCF4',
  darkText: '#173C29',

  // Borders & Accents
  goldBorder: '#D4A62A',
  goldBorderLight: 'rgba(212, 166, 42, 0.55)',
  goldBorderSubtle: 'rgba(212, 166, 42, 0.30)',
  goldBorderRich: '#B3861B',
  goldHighlight: '#FFF3B3',
  goldGlow: 'rgba(212, 166, 42, 0.28)',

  // Badges & Actions
  notificationPurple: '#7C3AED',
  cartBlue: '#2563EB',
  dangerRed: '#DC2626',
  dangerRedBg: '#FEF2F2',
  dangerRedBorder: '#FCA5A5',
  successGreen: '#059669',
  successGreenBg: '#ECFDF5',
  amberWarning: '#D97706',
  amberBg: '#FEF3C7',
  textMuted: '#587365',
  textSecondary: '#365345',
} as const;

export const CustomerRoyalStyles = StyleSheet.create({
  // Solid Ivory / Warm Cream Card with Royal Gold Outline
  cardIvory: {
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    ...Platform.select({
      web: {
        boxShadow: '0 4px 16px rgba(0, 77, 43, 0.08), 0 1px 3px rgba(212, 166, 42, 0.15)',
      } as any,
      default: {
        shadowColor: CustomerRoyalPalette.royalForest,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 3,
      },
    }),
  },

  // Deep Forest Green Card with Royal Gold Outline
  cardForest: {
    backgroundColor: CustomerRoyalPalette.royalForest,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    ...Platform.select({
      web: {
        boxShadow: '0 8px 24px rgba(0, 40, 20, 0.22), inset 0 1px 1px rgba(255, 217, 90, 0.35)',
      } as any,
      default: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 14,
        elevation: 5,
      },
    }),
  },

  // Leaf Badge for section titles: 🌿 TEXT 🌿
  leafBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.royalForest,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
    alignSelf: 'flex-start',
  },
  leafBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 0.8,
    color: CustomerRoyalPalette.brightGold,
  },

  // Gold Pill Action Button (e.g., "All 56 ➔", "Explore ➔")
  goldPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.brightGold,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
  },
  goldPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    color: CustomerRoyalPalette.darkText,
  },

  // Green Emerald Pill Button (e.g., "Shop Mango ➔")
  greenPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.deepEmerald,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
  },
  greenPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11.5,
    color: '#FFFFFF',
  },

  // Cream Pill Button (e.g., "🎯 Taste Matcher")
  creamPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.warmCream,
    borderWidth: 1.2,
    borderColor: CustomerRoyalPalette.goldBorder,
  },
  creamPillText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11.5,
    color: CustomerRoyalPalette.darkText,
  },

  // Search Bar Shell
  searchBar: {
    height: 48,
    borderRadius: 999,
    backgroundColor: CustomerRoyalPalette.ivoryWhite,
    borderWidth: 1.5,
    borderColor: CustomerRoyalPalette.goldBorder,
    paddingLeft: 14,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  // Round Search Go Button
  searchGoBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: CustomerRoyalPalette.deepEmerald,
    borderWidth: 1,
    borderColor: CustomerRoyalPalette.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
