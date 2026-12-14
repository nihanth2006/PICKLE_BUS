/**
 * Exact user-supplied Indian Agricultural Supplier background illustration for
 * the Supplier role across MA INTI PACHALLU.
 * Portrait illustration showing a traditional mango farm, farmer harvesting
 * mangoes from a ladder, playful monkeys swinging from the mango tree, bunches
 * of green mangoes, agricultural warehouse & tractor, and baskets of fresh raw
 * ingredients (mangoes, chillies, lemons, garlic, ginger, spices) in a warm
 * golden-cream atmosphere.
 */
export const SUPPLIER_THEME_BACKGROUND_URI =
  '/assets/aistudio/Playful_Monkey_Swinging_with_Mango_0f88e271.png';

export interface SupplierBackgroundContext {
  pathname?: string | null;
  role?: string | null;
  isAdmin?: boolean;
}

/**
 * Determines whether the current screen should render the Supplier
 * agricultural background illustration.
 *
 * Strictly scoped to the Supplier role:
 * - Applies to all Supplier routes (/supplier and /supplier/*).
 * - Applies to shared routes (/shared/notifications, /shared/chat,
 *   /shared/conversations, /shared/chat-attachment) ONLY when the active
 *   role is 'supplier' (and not Super Admin).
 * - Never applies to Customer, Manufacturer, Super Admin, Auth, or Onboarding.
 */
export function shouldApplySupplierThemeBackground(
  ctx: SupplierBackgroundContext
): boolean {
  if (ctx.isAdmin) {
    return false;
  }

  const normalizedRole = String(ctx.role ?? '').trim().toLowerCase();
  if (normalizedRole === 'admin' || normalizedRole === 'verification_admin') {
    return false;
  }

  const normalizedPath = String(ctx.pathname ?? '').trim().toLowerCase();

  if (
    normalizedPath === '/supplier' ||
    normalizedPath.startsWith('/supplier/')
  ) {
    return true;
  }

  if (
    normalizedRole === 'supplier' &&
    (normalizedPath === '/shared' || normalizedPath.startsWith('/shared/'))
  ) {
    return true;
  }

  return false;
}
