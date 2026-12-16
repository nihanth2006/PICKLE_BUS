import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useAppStore } from '@/store/useAppStore';
import {
  resolveRoleBackAction,
  shouldRedirectUnauthenticatedToLogin,
} from '@/services/newAuthSessionHelper';
import type { Role } from '@/types';

/**
 * Validates whether the authenticated user has authorization for the target role
 * and enforces strict role locking across the application.
 */
export function validateRoleAccess(
  targetRole: Role,
  userRole?: string | null,
  isAdmin?: boolean,
  authorizedRoles?: Role[]
): boolean {
  if (!userRole && !authorizedRoles?.length) return false;
  if (isAdmin || userRole === 'admin') {
    return true;
  }
  if (targetRole === 'verification_admin') {
    return Boolean(
      isAdmin || userRole === 'verification_admin' || authorizedRoles?.includes('verification_admin')
    );
  }
  if (authorizedRoles && authorizedRoles.length > 0) {
    return authorizedRoles.includes(targetRole);
  }
  return userRole === targetRole;
}

/**
 * Hook for root dashboards to intercept Android hardware Back presses.
 * When the user is at the root dashboard of their authorized role, pressing Back
 * does NOT navigate to login, sign-up, or sign the user out.
 */
export function useRootBackProtection(roleDisplayName: string) {
  const pathname = usePathname();
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const normalized = (pathname || '').toLowerCase();
      // Customer, Supplier, and Manufacturer layouts manage Back uniformly via useProtectedRoleGuard
      if (
        normalized.startsWith('/customer') ||
        normalized.startsWith('/supplier') ||
        (normalized.startsWith('/manufacturer') && !normalized.startsWith('/manufacturer/admin-approvals'))
      ) {
        return false;
      }
      showToast(
        `You are already on the ${roleDisplayName} main screen. Use Sign Out in Profile to exit your account.`
      );
      return true;
    });

    return () => {
      subscription.remove();
    };
  }, [pathname, roleDisplayName, showToast]);
}

/**
 * Layout-level auth & Back navigation guard shared across Customer, Supplier, and Manufacturer layouts.
 * 1. Prevents unauthenticated users (or users who just signed out and pressed Back) from reopening protected screens.
 * 2. On Android, ensures pressing Back within secondary tabs returns to the role's Home tab instead of logging out or looping to Login.
 * 3. Preserves normal stack Back navigation on all nested screens (Orders, Returns, Profile details, etc.).
 */
export function useProtectedRoleGuard(role: 'customer' | 'supplier' | 'manufacturer') {
  const router = useRouter();
  const pathname = usePathname();
  const hasHydratedStore = useAppStore((s) => s._hasHydrated);
  const authSessionStatus = useAppStore((s) => s.authSessionStatus);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const customerUser = useAppStore((s) => s.customerUser);
  const passwordRecoveryActive = useAppStore((s) => s.passwordRecoveryActive);
  const showToast = useAppStore((s) => s.showToast);

  const shouldRedirect = shouldRedirectUnauthenticatedToLogin({
    authSessionStatus,
    hasHydratedStore,
    isAuthenticated,
    hasUser: Boolean(customerUser),
    pathname,
    passwordRecoveryActive,
  });

  useEffect(() => {
    if (shouldRedirect) {
      router.replace('/auth/login');
    }
  }, [shouldRedirect, router]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (!isAuthenticated || !customerUser) return;
    if ((pathname || '').toLowerCase().startsWith('/customer/newsplashanimation')) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      const decision = resolveRoleBackAction({
        pathname,
        role,
        canGoBack: router.canGoBack(),
      });

      if (decision.action === 'go_back') {
        router.back();
        return true;
      }

      if (decision.action === 'go_home_tab') {
        router.replace(decision.homeRoute as any);
        return true;
      }

      // Already on root Home tab: stay inside the app and never sign out or bounce to login
      const roleTitle =
        role === 'customer'
          ? 'Customer'
          : role === 'supplier'
          ? 'Supplier'
          : 'Manufacturer';
      showToast(
        `You are on the ${roleTitle} home screen. Use Sign Out in Profile to switch accounts.`
      );
      return true;
    });

    return () => {
      subscription.remove();
    };
  }, [isAuthenticated, customerUser, pathname, role, router, showToast]);
}

/**
 * Ensures session validity on app startup and guards against stale sessions or unauthorized deep links.
 */
export async function verifyActiveSession(): Promise<{ isValid: boolean; role?: Role }> {
  const store = useAppStore.getState();
  if (!store.isAuthenticated || !store.customerUser) {
    return { isValid: false };
  }
  const user = store.customerUser;
  const role: Role = (user.role as Role) || 'customer';
  return { isValid: true, role };
}
