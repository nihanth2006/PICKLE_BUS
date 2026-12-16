import {
  resolveDashboardRouteForRole,
  type DashboardRouteTarget,
} from '@/services/authRoleRouting';
import type { ManufacturerApplicationStatus, Role } from '@/types';

export type AuthSessionStatus = 'idle' | 'hydrating' | 'authenticated' | 'unauthenticated';

export interface AuthenticatedRouteInput {
  isAuthenticated: boolean;
  hasUser: boolean;
  role: Role;
  authorizedRoles?: Role[];
  manufacturerApprovalStatus: ManufacturerApplicationStatus | null;
}

/**
 * Pure resolver for the role-specific dashboard route of an authenticated user.
 * Returns null if the user does not have an active authenticated session.
 */
export function resolveAuthenticatedHomeRoute(
  input: AuthenticatedRouteInput
): DashboardRouteTarget | null {
  if (!input.isAuthenticated || !input.hasUser) {
    return null;
  }

  const authorized =
    Array.isArray(input.authorizedRoles) && input.authorizedRoles.length > 0
      ? input.authorizedRoles
      : [input.role];

  const effectiveRole: Role = authorized.includes(input.role)
    ? input.role
    : authorized[0] ?? 'customer';

  return resolveDashboardRouteForRole(effectiveRole, input.manufacturerApprovalStatus);
}

/**
 * Identifies which role owns a protected route pathname.
 * Explicitly returns null for public routes (auth, onboarding, reset-password, splash).
 */
export function getProtectedRoleForPathname(pathname: string): Role | null {
  const normalized = (pathname || '').trim().toLowerCase();
  if (!normalized || normalized === '/') return null;

  // Splash animation lives under /customer/newSplashAnimation but is a public startup screen
  if (normalized.startsWith('/customer/newsplashanimation')) {
    return null;
  }
  if (
    normalized.startsWith('/auth') ||
    normalized.startsWith('/onboarding') ||
    normalized.startsWith('/reset-password')
  ) {
    return null;
  }

  if (normalized.startsWith('/customer')) return 'customer';
  if (normalized.startsWith('/supplier')) return 'supplier';
  if (normalized.startsWith('/manufacturer')) return 'manufacturer';
  if (normalized.startsWith('/shop-owner')) return 'shop_owner';

  return null;
}

/**
 * Pure guard check: determines if a protected role screen should redirect to /auth/login.
 * Never redirects while initial session restoration is still in progress.
 */
export function shouldRedirectUnauthenticatedToLogin(input: {
  authSessionStatus: AuthSessionStatus;
  hasHydratedStore: boolean;
  isAuthenticated: boolean;
  hasUser: boolean;
  pathname: string;
  passwordRecoveryActive?: boolean;
}): boolean {
  if (input.passwordRecoveryActive) return false;
  if (!input.hasHydratedStore) return false;
  if (input.authSessionStatus === 'idle' || input.authSessionStatus === 'hydrating') {
    return false;
  }
  const protectedRole = getProtectedRoleForPathname(input.pathname);
  if (!protectedRole) return false;

  return !input.isAuthenticated || !input.hasUser;
}

/**
 * Determines whether a Supabase Auth error represents a genuinely invalid, expired,
 * or revoked session (as opposed to a transient network/offline failure).
 */
export function isHardAuthSessionError(error: unknown): boolean {
  if (!error) return false;
  const errObj = error as { status?: number; code?: string; name?: string; message?: string };
  const status = typeof errObj.status === 'number' ? errObj.status : 0;
  const code = String(errObj.code ?? '').toLowerCase();
  const name = String(errObj.name ?? '').toLowerCase();
  const msg = String(errObj.message ?? '').toLowerCase();

  if (status === 401 || status === 403) return true;
  if (
    code.includes('session_not_found') ||
    code.includes('refresh_token_not_found') ||
    code.includes('invalid_jwt') ||
    code.includes('user_not_found') ||
    code.includes('bad_jwt')
  ) {
    return true;
  }
  if (name.includes('authsessionmissingerror')) return true;
  if (
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('session from session_id claim in jwt does not exist') ||
    msg.includes('invalid refresh token') ||
    msg.includes('refresh token not found') ||
    msg.includes('user from sub claim in jwt does not exist') ||
    msg.includes('auth session missing')
  ) {
    return true;
  }
  return false;
}

/**
 * Pure decision for Android hardware Back handling inside role tab navigators.
 * - If on a non-home tab (e.g. Profile, Explore, Deliveries, Workflow, More), go to the role's Home tab.
 * - If already on the role's Home tab, stay inside the app (never navigate to /auth/login or sign out).
 */
export function resolveRoleBackAction(input: {
  pathname: string;
  role: 'customer' | 'supplier' | 'manufacturer';
  canGoBack: boolean;
}): { action: 'go_back' | 'go_home_tab' | 'stay_on_root'; homeRoute: string } {
  const path = (input.pathname || '').replace(/\/+$/, '');
  const homeRoute =
    input.role === 'customer'
      ? '/customer/(tabs)'
      : input.role === 'supplier'
      ? '/supplier/(tabs)'
      : '/manufacturer/(tabs)';

  const rootTabAliases: Record<'customer' | 'supplier' | 'manufacturer', string[]> = {
    customer: ['/customer', '/customer/(tabs)', '/customer/(tabs)/index'],
    supplier: ['/supplier', '/supplier/(tabs)', '/supplier/(tabs)/index'],
    manufacturer: ['/manufacturer', '/manufacturer/(tabs)', '/manufacturer/(tabs)/index'],
  };

  const secondaryTabPaths: Record<'customer' | 'supplier' | 'manufacturer', string[]> = {
    customer: [
      '/customer/(tabs)/explore',
      '/customer/(tabs)/taste',
      '/customer/(tabs)/profile',
      '/customer/explore',
      '/customer/taste',
      '/customer/profile',
    ],
    supplier: [
      '/supplier/(tabs)/orders',
      '/supplier/(tabs)/deliveries',
      '/supplier/(tabs)/more',
      '/supplier/orders',
      '/supplier/deliveries',
      '/supplier/more',
    ],
    manufacturer: [
      '/manufacturer/(tabs)/newWorkflow',
      '/manufacturer/(tabs)/newInventory',
      '/manufacturer/(tabs)/newBusinessChat',
      '/manufacturer/(tabs)/more',
      '/manufacturer/newWorkflow',
      '/manufacturer/newInventory',
      '/manufacturer/newBusinessChat',
      '/manufacturer/more',
    ],
  };

  if (rootTabAliases[input.role].includes(path)) {
    return { action: 'stay_on_root', homeRoute };
  }

  if (secondaryTabPaths[input.role].includes(path)) {
    return { action: 'go_home_tab', homeRoute };
  }

  if (input.canGoBack) {
    return { action: 'go_back', homeRoute };
  }

  return { action: 'go_home_tab', homeRoute };
}
