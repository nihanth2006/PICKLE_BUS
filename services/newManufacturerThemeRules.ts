/**
 * Exact user-supplied Pickle Manufacturing Background illustration for the
 * Manufacturer role across MA INTI PACHALLU.
 * Portrait illustration showing a traditional pickle maker stirring a large pot
 * over burning firewood, swirling red chilli powder, pickle jars, mango branches,
 * village scenery, and the Pickle Manufacturing Unit in warm cream & brown tones.
 */
export const MANUFACTURER_THEME_BACKGROUND_URI =
  '/assets/aistudio/Harvest_Day_Above_the_Pickle_Kitchen__1__907dc4e4.png';

/**
 * Super Admin routes nested under /manufacturer/ that must remain on the
 * standard admin canvas and never receive the Manufacturer background.
 */
const SUPER_ADMIN_MANUFACTURER_ROUTES = [
  '/manufacturer/admin-approvals',
  '/manufacturer/taste-approvals',
] as const;

export interface ManufacturerBackgroundContext {
  pathname?: string | null;
  role?: string | null;
  isAdmin?: boolean;
}

/**
 * Determines whether the current screen should render the Manufacturer
 * Pickle Manufacturing background illustration.
 *
 * Strictly scoped to the Manufacturer role:
 * - Applies to all Manufacturer routes (/manufacturer and /manufacturer/*)
 *   except Super Admin approval routes.
 * - Applies to shared screens (/shared/notifications, /shared/chat,
 *   /shared/conversations, /shared/chat-attachment) ONLY when the active
 *   session role is 'manufacturer' (and not Super Admin).
 * - Never applies to Customer, Supplier, Super Admin, Auth, or Onboarding.
 */
export function shouldApplyManufacturerThemeBackground(
  ctx: ManufacturerBackgroundContext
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
    SUPER_ADMIN_MANUFACTURER_ROUTES.some(
      (adminPath) =>
        normalizedPath === adminPath || normalizedPath.startsWith(`${adminPath}/`)
    )
  ) {
    return false;
  }

  if (
    normalizedPath === '/manufacturer' ||
    normalizedPath.startsWith('/manufacturer/')
  ) {
    return true;
  }

  if (
    normalizedRole === 'manufacturer' &&
    (normalizedPath === '/shared' || normalizedPath.startsWith('/shared/'))
  ) {
    return true;
  }

  return false;
}
