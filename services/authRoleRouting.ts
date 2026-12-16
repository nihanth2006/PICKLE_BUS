import type { ManufacturerApplicationStatus, Role } from '@/types';

export type AuthPortalRole = Role | 'auto';

export interface RolePortalMeta {
  id: Role;
  order: 1 | 2 | 3 | 4 | 5;
  title: string;
  shortLabel: string;
  badge: string;
  description: string;
  securityNote: string;
  allowPublicSignup: boolean;
  loginContextTitle: string;
  loginContextSubtitle: string;
  dashboardLabel: string;
  icon: 'cart-outline' | 'cube-outline' | 'flask-outline' | 'shield-checkmark-outline';
}

export const ROLE_PORTAL_ORDER: readonly Role[] = [
  'customer',
  'supplier',
  'manufacturer',
  'shop_owner',
  'verification_admin',
];

export const ROLE_FLOW_ITEMS: readonly RolePortalMeta[] = [
  {
    id: 'customer',
    order: 1,
    title: 'Customer',
    shortLabel: 'Customer',
    badge: 'INSTANT ACCESS',
    description:
      'Explore authentic Andhra pickles, save your taste profile, place orders, and track deliveries.',
    securityNote: 'Standard customer account · Verified via Supabase Auth',
    allowPublicSignup: true,
    loginContextTitle: 'Customer Sign In',
    loginContextSubtitle:
      'Sign in with your Supabase credentials to open your Customer Pantry dashboard.',
    dashboardLabel: 'Customer Dashboard',
    icon: 'cart-outline',
  },
  {
    id: 'supplier',
    order: 2,
    title: 'Supplier',
    shortLabel: 'Supplier',
    badge: 'FPO & VENDOR VERIFICATION',
    description:
      'Manage raw material produce lots, respond to manufacturer procurement requests, and track dispatches.',
    securityNote: 'Aadhaar & bank settlement verification preserved',
    allowPublicSignup: true,
    loginContextTitle: 'Supplier / FPO Sign In',
    loginContextSubtitle:
      'Sign in to access your FPO / Supplier workspace. Existing verification checks remain active.',
    dashboardLabel: 'Supplier Dashboard',
    icon: 'cube-outline',
  },
  {
    id: 'manufacturer',
    order: 3,
    title: 'Manufacturer',
    shortLabel: 'Manufacturer',
    badge: 'APPROVAL REQUIRED',
    description:
      'Run procurement, recipe batches, maturation vats, quality inspection, and customer order fulfillment.',
    securityNote: 'Requires approved FSSAI & plant onboarding verification',
    allowPublicSignup: true,
    loginContextTitle: 'Manufacturer Sign In',
    loginContextSubtitle:
      'Approved manufacturers enter the plant dashboard; pending plants route to verification status.',
    dashboardLabel: 'Manufacturer Dashboard',
    icon: 'flask-outline',
  },
  {
    id: 'shop_owner',
    order: 4,
    title: 'Shop Owner',
    shortLabel: 'Shop Owner',
    badge: 'RETAIL PARTNER',
    description:
      'Small retailer dashboard to request pickle packets from manufacturers, view offers, and manage purchase bills.',
    securityNote: 'Linked shop account · Verified via Supabase Auth',
    allowPublicSignup: true,
    loginContextTitle: 'Shop Owner Sign In',
    loginContextSubtitle:
      'Sign in with your retail shop credentials to view offers, incoming manufacturer requests, and purchase bills.',
    dashboardLabel: 'Shop Owner Dashboard',
    icon: 'cart-outline',
  },
  {
    id: 'verification_admin',
    order: 5,
    title: 'Super Admin',
    shortLabel: 'Super Admin',
    badge: 'AUTHORIZED ACCOUNTS ONLY',
    description:
      'Restricted governance portal for reviewing manufacturer KYC, FSSAI documents, and platform approvals.',
    securityNote: 'Invitation & server-side admin role verification strictly enforced',
    allowPublicSignup: false,
    loginContextTitle: 'Super Admin Sign In',
    loginContextSubtitle:
      'Restricted to authorized Super Admin and Verification Admin accounts validated by Supabase.',
    dashboardLabel: 'Super Admin Dashboard',
    icon: 'shield-checkmark-outline',
  },
] as const;

export function getRolePortalMeta(role: Role): RolePortalMeta {
  return ROLE_FLOW_ITEMS.find((item) => item.id === role) ?? ROLE_FLOW_ITEMS[0];
}

export function parsePortalRoleParam(
  raw?: string | string[] | null
): AuthPortalRole {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (normalized === 'customer') return 'customer';
  if (normalized === 'supplier') return 'supplier';
  if (normalized === 'manufacturer') return 'manufacturer';
  if (normalized === 'shop_owner' || normalized === 'shop') return 'shop_owner';
  if (normalized === 'super_admin' || normalized === 'verification_admin' || normalized === 'admin') {
    return 'verification_admin';
  }
  return 'auto';
}

export type DashboardRouteTarget =
  | '/customer/(tabs)'
  | '/supplier/(tabs)'
  | '/manufacturer/(tabs)'
  | '/manufacturer/onboarding-status'
  | '/manufacturer/admin-approvals'
  | '/shop-owner/(tabs)';

export function resolveDashboardRouteForRole(
  targetRole: Role,
  manufacturerApprovalStatus: ManufacturerApplicationStatus | null
): DashboardRouteTarget {
  if (targetRole === 'customer') {
    return '/customer/(tabs)';
  }
  if (targetRole === 'supplier') {
    return '/supplier/(tabs)';
  }
  if (targetRole === 'shop_owner') {
    return '/shop-owner/(tabs)';
  }
  if (targetRole === 'verification_admin') {
    return '/manufacturer/admin-approvals';
  }
  if (manufacturerApprovalStatus === 'Approved') {
    return '/manufacturer/(tabs)';
  }
  return '/manufacturer/onboarding-status';
}

export type PostLoginResolution =
  | {
      allowed: true;
      kind: 'dashboard';
      role: Role;
      route: DashboardRouteTarget;
    }
  | {
      allowed: true;
      kind: 'multi_workspace';
      roles: Role[];
    }
  | {
      allowed: false;
      reason: string;
    };

/**
 * Validates the requested sign-in portal against the user's server-verified `authorizedRoles`.
 * Never trusts client-selected roles to escalate privileges or bypass verification gates.
 */
export function resolvePostLoginRoute(input: {
  selectedPortal: AuthPortalRole;
  authorizedRoles: Role[];
  manufacturerApprovalStatus: ManufacturerApplicationStatus | null;
}): PostLoginResolution {
  const verifiedRoles: Role[] =
    input.authorizedRoles.length > 0 ? input.authorizedRoles : ['customer'];

  if (input.selectedPortal !== 'auto') {
    const requested = input.selectedPortal;
    if (!verifiedRoles.includes(requested)) {
      const requestedMeta = getRolePortalMeta(requested);
      const assignedLabels = verifiedRoles
        .map((r) => getRolePortalMeta(r).shortLabel)
        .join(', ');
      return {
        allowed: false,
        reason:
          requested === 'verification_admin'
            ? 'Access denied: Super Admin access is restricted strictly to authorized accounts.'
            : `Access denied: This account does not have ${requestedMeta.shortLabel} access (assigned role: ${assignedLabels}).`,
      };
    }

    return {
      allowed: true,
      kind: 'dashboard',
      role: requested,
      route: resolveDashboardRouteForRole(requested, input.manufacturerApprovalStatus),
    };
  }

  if (verifiedRoles.length > 1) {
    return {
      allowed: true,
      kind: 'multi_workspace',
      roles: verifiedRoles,
    };
  }

  const primaryRole = verifiedRoles[0] ?? 'customer';
  return {
    allowed: true,
    kind: 'dashboard',
    role: primaryRole,
    route: resolveDashboardRouteForRole(primaryRole, input.manufacturerApprovalStatus),
  };
}
