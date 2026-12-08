import { ManufacturerApplicationStatus, Role } from '@/types';

export function getRoleHomeRoute(
  role: Role,
  manufacturerStatus?: ManufacturerApplicationStatus | null
): string {
  if (role === 'customer') {
    return '/customer/(tabs)';
  }
  if (role === 'supplier') {
    return '/supplier/(tabs)';
  }
  if (role === 'verification_admin') {
    return '/manufacturer/admin-approvals';
  }
  if (manufacturerStatus === 'Approved') {
    return '/manufacturer/(tabs)';
  }
  return '/manufacturer/onboarding-status';
}

export function getRoleSettingsRoute(role: Role): string {
  if (role === 'supplier') {
    return '/supplier/profile';
  }
  if (role === 'manufacturer' || role === 'verification_admin') {
    return '/manufacturer/settings';
  }
  return '/customer/settings';
}

export const ALLOWED_UNAPPROVED_MANUFACTURER_PATHS = [
  '/manufacturer/onboarding-status',
  '/manufacturer/profile',
  '/manufacturer/settings',
] as const;

export function isAllowedUnapprovedManufacturerPath(pathname: string): boolean {
  return (ALLOWED_UNAPPROVED_MANUFACTURER_PATHS as readonly string[]).includes(pathname);
}

export function getLanguageReturnTarget(
  returnToParam: string | string[] | undefined,
  isAuthenticated: boolean,
  hasCustomerUser: boolean,
  role: Role
): { isSettingsReturn: boolean; fallbackRoute: string } {
  const normalizedParam = Array.isArray(returnToParam) ? returnToParam[0] : returnToParam;
  const isSettingsReturn =
    normalizedParam === 'settings' || isAuthenticated || hasCustomerUser;
  return {
    isSettingsReturn,
    fallbackRoute: getRoleSettingsRoute(role),
  };
}
