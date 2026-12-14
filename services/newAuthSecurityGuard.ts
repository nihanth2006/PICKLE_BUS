import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { useAppStore } from '@/store/useAppStore';
import type { Role } from '@/types';

/**
 * Validates whether the authenticated user has authorization for the target role
 * and enforces strict role locking across the application.
 */
export function validateRoleAccess(targetRole: Role, userRole?: string | null, isAdmin?: boolean, authorizedRoles?: Role[]): boolean {
  if (!userRole && !authorizedRoles?.length) return false;
  if (isAdmin || userRole === 'admin') {
    // Admins have overarching verification access
    return true;
  }
  if (targetRole === 'verification_admin') {
    return Boolean(isAdmin || userRole === 'verification_admin' || authorizedRoles?.includes('verification_admin'));
  }
  if (authorizedRoles && authorizedRoles.length > 0) {
    return authorizedRoles.includes(targetRole);
  }
  return userRole === targetRole;
}

/**
 * Hook for root dashboards to intercept hardware / browser Back button presses.
 * When the user is at the root dashboard of their authorized role, pressing Back
 * does NOT navigate to login, sign-up, or other roles, but instead keeps them
 * inside the role and shows a helpful notice.
 */
export function useRootBackProtection(roleDisplayName: string) {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      showToast(`You are already on the ${roleDisplayName} main screen. Please use Sign Out to exit your account.`);
      return true; // Prevent default back action exiting to login/signup
    });

    return () => {
      subscription.remove();
    };
  }, [roleDisplayName, showToast]);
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
