export interface ResolveManufacturerDisplayNameInput {
  manufacturerUserId?: string | null;
  profileCompanyName?: string | null;
  profileFullName?: string | null;
  activeProfileUserId?: string | null;
  activeProfileCompanyName?: string | null;
  requestManufacturerName?: string | null;
  existingConversationName?: string | null;
  explicitManufacturerName?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const LEGACY_PLACEHOLDER_NAMES = new Set([
  'lakshmi pickles',
  'andhra traditional pickles ltd',
  'manufacturer',
  'manufacturer partner',
]);

export function isUuid(value?: string | null): boolean {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function isLegacyPlaceholderName(name?: string | null): boolean {
  const normalized = String(name ?? '').trim().toLowerCase();
  if (!normalized) return true;
  return LEGACY_PLACEHOLDER_NAMES.has(normalized);
}

export function getBusinessInitials(
  businessName?: string | null,
  fallback: string = 'MF'
): string {
  const cleaned = String(businessName ?? '').trim();
  if (!cleaned) return fallback;

  const words = cleaned
    .split(/\s+/)
    .map((part) => part.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, ''))
    .filter(Boolean);

  if (words.length === 0) return fallback;
  if (words.length === 1) {
    const word = words[0].toUpperCase();
    return word.length >= 2 ? word.slice(0, 2) : word;
  }

  const first = words[0][0]?.toUpperCase() ?? '';
  const second = words[1][0]?.toUpperCase() ?? '';
  const initials = `${first}${second}`.trim();
  return initials || fallback;
}

export function resolveManufacturerDisplayName(
  input: ResolveManufacturerDisplayNameInput
): string {
  const mfgId = String(input.manufacturerUserId ?? '').trim();

  const liveCompany = String(input.profileCompanyName ?? '').trim();
  if (liveCompany) {
    return liveCompany;
  }

  const activeId = String(input.activeProfileUserId ?? '').trim();
  const activeCompany = String(input.activeProfileCompanyName ?? '').trim();
  if (activeId && mfgId && activeId === mfgId && activeCompany) {
    return activeCompany;
  }

  const explicitName = String(input.explicitManufacturerName ?? '').trim();
  if (explicitName && !isLegacyPlaceholderName(explicitName)) {
    return explicitName;
  }

  const liveFullName = String(input.profileFullName ?? '').trim();
  if (liveFullName) {
    return liveFullName;
  }

  const reqName = String(input.requestManufacturerName ?? '').trim();
  if (reqName && !isLegacyPlaceholderName(reqName)) {
    return reqName;
  }

  const existingName = String(input.existingConversationName ?? '').trim();
  if (
    existingName &&
    (mfgId === 'demo-manufacturer' || !isLegacyPlaceholderName(existingName))
  ) {
    return existingName;
  }

  if (mfgId === 'demo-manufacturer') {
    return 'Sri Lakshmi Foods';
  }

  return 'Manufacturer Partner';
}

export function mergeConversationWithResolvedManufacturer<
  T extends { manufacturerName: string },
>(conversation: T, resolvedManufacturerName: string): {
  conversation: T;
  changed: boolean;
} {
  const nextName = resolvedManufacturerName.trim();
  if (!nextName || conversation.manufacturerName === nextName) {
    return { conversation, changed: false };
  }
  return {
    conversation: {
      ...conversation,
      manufacturerName: nextName,
    },
    changed: true,
  };
}
