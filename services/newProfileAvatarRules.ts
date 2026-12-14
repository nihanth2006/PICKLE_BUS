export type ProfileGender = 'Male' | 'Female';

export type ResolvedAvatarKind = 'custom' | 'male' | 'female' | 'neutral';

export const MALE_3D_AVATAR_URI = '/assets/aistudio/male_3d_image_82830167.webp';

export const FEMALE_3D_AVATAR_URI =
  '/assets/aistudio/animated-woman-with-glasses-animated-woman-with-glasses-in-business-attire-6rK6Qjzm_t_9e238292.jpg';

export interface ResolvedUserAvatar {
  kind: ResolvedAvatarKind;
  uri: string | null;
  gender: ProfileGender | null;
  label: string;
  isCustomPhoto: boolean;
}

export interface AvatarFrameConfig {
  /** Normalized source-space crop center X (0..1) */
  centerX: number;
  /** Normalized source-space crop top Y (0..1) */
  topY: number;
  /** Normalized square crop width relative to image width (0..1.5) */
  widthFraction: number;
  /** How outer backdrop pixels should be keyed to transparent */
  backdropMode: 'checkerboard' | 'studio_gray';
}

/**
 * Strictly normalizes a stored gender value.
 * Never infers gender from names, emails, or external heuristics.
 */
export function normalizeProfileGender(raw: unknown): ProfileGender | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'male') return 'Male';
  if (cleaned === 'female') return 'Female';
  return null;
}

/**
 * Validates and normalizes an uploaded personal profile photo URL/URI.
 */
export function normalizeProfileAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  return null;
}

/**
 * Centralized profile avatar resolution enforcing strict 4-tier priority:
 * 1. Personal uploaded profile photo (if present and valid)
 * 2. Male 3D avatar (if registered gender === 'Male')
 * 3. Female 3D avatar (if registered gender === 'Female')
 * 4. Neutral default icon (if gender is missing/unspecified)
 */
export function resolveUserAvatar(
  input?: {
    avatarUrl?: string | null;
    gender?: unknown;
  } | null
): ResolvedUserAvatar {
  const gender = normalizeProfileGender(input?.gender);
  const customUri = normalizeProfileAvatarUrl(input?.avatarUrl);

  if (customUri) {
    return {
      kind: 'custom',
      uri: customUri,
      gender,
      label: 'Personal profile photo',
      isCustomPhoto: true,
    };
  }

  if (gender === 'Male') {
    return {
      kind: 'male',
      uri: MALE_3D_AVATAR_URI,
      gender: 'Male',
      label: 'Male 3D profile avatar',
      isCustomPhoto: false,
    };
  }

  if (gender === 'Female') {
    return {
      kind: 'female',
      uri: FEMALE_3D_AVATAR_URI,
      gender: 'Female',
      label: 'Female 3D profile avatar',
      isCustomPhoto: false,
    };
  }

  return {
    kind: 'neutral',
    uri: null,
    gender: null,
    label: 'Default profile avatar',
    isCustomPhoto: false,
  };
}

/**
 * Head-and-shoulders framing configuration for each supplied 3D avatar asset
 * so both characters sit cleanly centered over the circular emerald backdrop.
 */
export function getAvatarFrameConfig(kind: 'male' | 'female'): AvatarFrameConfig {
  if (kind === 'male') {
    return {
      centerX: 0.5,
      topY: 0.015,
      widthFraction: 0.54,
      backdropMode: 'studio_gray',
    };
  }
  return {
    centerX: 0.52,
    topY: 0.008,
    widthFraction: 0.85,
    backdropMode: 'checkerboard',
  };
}

export function formatProfileRoleLabel(role?: string | null): string {
  switch ((role ?? '').trim().toLowerCase()) {
    case 'supplier':
      return 'Supplier Account';
    case 'manufacturer':
      return 'Manufacturer Account';
    case 'admin':
    case 'verification_admin':
    case 'super_admin':
      return 'Admin Account';
    default:
      return 'Customer Account';
  }
}
