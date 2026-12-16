import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

export {
  getProtectedRoleForPathname,
  isHardAuthSessionError,
  resolveAuthenticatedHomeRoute,
  resolveRoleBackAction,
  shouldRedirectUnauthenticatedToLogin,
  type AuthenticatedRouteInput,
  type AuthSessionStatus,
} from './newAuthSessionRules';

export interface ConfirmedSignOutOptions {
  router: {
    replace: (href: any) => void;
    dismissAll?: () => void;
    canDismiss?: () => boolean;
  };
  clearLocalSession: () => void;
  showToast?: (msg: string) => void;
  toastMessage?: string;
}

/**
 * Executes a clean, confirmed sign-out across Customer, Supplier, and Manufacturer roles:
 * 1. Signs out of Supabase Auth (awaiting completion so tokens are cleared from storage).
 * 2. Clears only local/in-memory session & role state (NEVER deletes any database records).
 * 3. Resets the navigation stack to /auth/login so Back cannot reopen protected screens.
 */
export async function performConfirmedSignOut(options: ConfirmedSignOutOptions): Promise<void> {
  if (supabase) {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      await supabase.auth.signOut().catch(() => {});
    }
  }

  // Clear local session state in store (does NOT delete any DB records)
  options.clearLocalSession();

  if (options.showToast) {
    options.showToast(options.toastMessage || 'Signed out of your PicklePro account');
  }

  try {
    if (typeof options.router.canDismiss === 'function' && options.router.canDismiss()) {
      options.router.dismissAll?.();
    }
  } catch {
    // Some web/router states do not support dismissAll; router.replace handles replacement below
  }

  options.router.replace('/auth/login');

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.history?.replaceState) {
    try {
      window.history.replaceState(null, '', '/auth/login');
    } catch {
      // Ignore restricted history API contexts
    }
  }
}
