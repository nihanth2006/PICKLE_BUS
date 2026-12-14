import {
  AppNotification,
  FpoMarketplaceQuote,
  FpoProductListing,
  FpoRankingResult,
  FpoRequestRecipient,
  ProcurementNotification,
  ProcurementUnit,
  Role,
  SupplierIngredient,
} from '@/types';

export type IncomingTabFilter = 'all' | 'new' | 'quoted' | 'accepted' | 'declined';

export interface ProcurementValidationInput {
  rawMaterial: string;
  requiredQuantity: number;
  qualityGrade: string;
  maxPricePerUnit: number;
  requiredDeliveryDate: string;
  deliveryAddress: string;
}

export interface ProcurementValidationResult {
  valid: boolean;
  error?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates all mandatory manufacturer procurement requirement fields
 * before persisting to Supabase or dispatching to FPOs.
 */
export function validateProcurementRequirementInput(
  input: ProcurementValidationInput
): ProcurementValidationResult {
  if (!input.rawMaterial || input.rawMaterial.trim().length < 2) {
    return { valid: false, error: 'Please select or enter a valid raw material.' };
  }
  if (!Number.isFinite(input.requiredQuantity) || input.requiredQuantity <= 0) {
    return { valid: false, error: 'Required quantity must be greater than 0.' };
  }
  if (!input.qualityGrade || input.qualityGrade.trim().length < 2) {
    return { valid: false, error: 'Please specify the required quality grade.' };
  }
  if (!Number.isFinite(input.maxPricePerUnit) || input.maxPricePerUnit <= 0) {
    return { valid: false, error: 'Maximum budget price per unit must be greater than 0.' };
  }
  const dateTrimmed = (input.requiredDeliveryDate || '').trim();
  if (!ISO_DATE_RE.test(dateTrimmed) || Number.isNaN(new Date(`${dateTrimmed}T00:00:00Z`).getTime())) {
    return { valid: false, error: 'Please enter a valid required delivery date (YYYY-MM-DD).' };
  }
  if (!input.deliveryAddress || input.deliveryAddress.trim().length < 5) {
    return { valid: false, error: 'Please enter the manufacturing unit delivery address.' };
  }
  return { valid: true };
}

/**
 * Checks whether a supplier raw material listing is active, has stock, and is not expired.
 */
export function isActiveUnexpiredListing(
  listing: Pick<FpoProductListing, 'status' | 'availableQuantity' | 'expiresAt'>,
  todayIso: string = new Date().toISOString().slice(0, 10)
): boolean {
  if (listing.status !== 'ACTIVE' && listing.status !== 'LOW_STOCK') return false;
  if (!Number.isFinite(listing.availableQuantity) || listing.availableQuantity <= 0) return false;
  const exp = (listing.expiresAt || '').slice(0, 10);
  if (!exp) return true;
  return exp >= todayIso;
}

/**
 * Merges active, non-expired `fpo_product_listings` into an FPO's `supplier_ingredients`
 * array so the 30/25/25/20 ranking engine always matches suppliers who published via
 * `fpo_product_listings`, while excluding expired listings and avoiding duplicates.
 */
export function mergeListingsIntoFpoInventory(
  inventory: SupplierIngredient[],
  listings: FpoProductListing[],
  todayIso: string = new Date().toISOString().slice(0, 10)
): SupplierIngredient[] {
  const activeListings = listings.filter((l) => isActiveUnexpiredListing(l, todayIso));
  const expiredLinkedIds = new Set(
    listings
      .filter((l) => !isActiveUnexpiredListing(l, todayIso))
      .map((l) => l.linkedIngredientId || `ing-${l.id}`)
  );

  // Drop inventory rows backed by an explicitly expired/archived/sold-out listing
  const baseById = new Map<string, SupplierIngredient>();
  for (const item of inventory) {
    if (expiredLinkedIds.has(item.id)) continue;
    baseById.set(item.id, item);
  }

  for (const listing of activeListings) {
    const mappedId = listing.linkedIngredientId || `ing-${listing.id}`;
    const existing = baseById.get(mappedId);
    const normalizedUnit: ProcurementUnit | 'quintal' =
      listing.unit === 'L' || listing.unit === 'quintal' ? listing.unit : 'kg';

    const mergedItem: SupplierIngredient = {
      id: mappedId,
      ownerId: listing.fpoId,
      fpoId: listing.fpoId,
      name: listing.rawMaterial,
      category: listing.category,
      grade: listing.qualityGrade,
      lotId: listing.lotId || existing?.lotId || `LOT-${listing.id.slice(-6).toUpperCase()}`,
      availableKg: listing.availableQuantity,
      reservedKg: listing.reservedQuantity,
      minOrderKg: listing.minOrderQuantity,
      pricePerKg: listing.pricePerUnit,
      unit: normalizedUnit,
      status:
        listing.availableQuantity <= 0
          ? 'Unavailable'
          : listing.status === 'LOW_STOCK'
          ? 'Low stock'
          : 'Available',
      origin: listing.origin || existing?.origin || '',
      leadTime: listing.expectedDeliveryLabel || existing?.leadTime || '2–3 working days',
      estimatedDeliveryDays: listing.expectedDeliveryDays,
      serviceableLocations:
        listing.pickupDeliveryLocations.length > 0
          ? listing.pickupDeliveryLocations
          : existing?.serviceableLocations,
      validUntil: listing.expiresAt,
      image: listing.productImages[0]?.url || existing?.image || '',
      description: listing.description || existing?.description || '',
      lastUpdated: listing.updatedAt || existing?.lastUpdated || '',
    };
    baseById.set(mappedId, mergedItem);
  }

  return Array.from(baseById.values());
}

/**
 * Selects only rankings eligible for dispatch to supplier incoming requests:
 * - Includes `eligible` (Verified) and `partially_eligible` (e.g. Pending / Under Review KYC or partial qty)
 * - Strictly excludes `ineligible` and any FPO whose verificationStatus is `Rejected`.
 * - Deduplicates by `fpoId`.
 */
export function selectDispatchableRankings(rankings: FpoRankingResult[]): FpoRankingResult[] {
  const seen = new Set<string>();
  const out: FpoRankingResult[] = [];
  for (const r of rankings) {
    if (!r.fpoId || seen.has(r.fpoId)) continue;
    if (r.eligibilityStatus === 'ineligible') continue;
    if (r.verificationStatus === 'Rejected') continue;
    seen.add(r.fpoId);
    out.push(r);
  }
  return out;
}

/**
 * Extracts a valid `fpo_product_listings.id` only when the matched ingredient
 * actually originated from a published listing (`ing-lst-...` or `lst-...`).
 * Returns `null` for plain `supplier_ingredients` IDs (`ing-1749...`, `ing-mango`)
 * so Postgres foreign-key constraints on `fpo_request_recipients.matched_listing_id`
 * are never violated.
 */
export function extractMatchedListingId(matchedIngredientId?: string | null): string | null {
  if (!matchedIngredientId || typeof matchedIngredientId !== 'string') return null;
  const trimmed = matchedIngredientId.trim();
  if (trimmed.startsWith('ing-lst-')) {
    return trimmed.slice(4);
  }
  if (trimmed.startsWith('lst-')) {
    return trimmed;
  }
  return null;
}

/**
 * Deduplicates rows by `id`, keeping the first occurrence (typically newest).
 */
export function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/**
 * Filters supplier incoming requests strictly to the authenticated supplier and active tab.
 */
export function filterIncomingRecipients(
  recipients: FpoRequestRecipient[],
  tab: IncomingTabFilter,
  supplierUserId?: string
): FpoRequestRecipient[] {
  const owned = dedupeById(
    supplierUserId ? recipients.filter((r) => r.fpoId === supplierUserId) : recipients
  );
  if (tab === 'all') return owned;
  if (tab === 'new') return owned.filter((r) => r.status === 'NEW' || r.status === 'VIEWED');
  if (tab === 'quoted') return owned.filter((r) => r.status === 'QUOTED');
  if (tab === 'accepted') return owned.filter((r) => r.status === 'ACCEPTED' || r.status === 'ORDERED');
  return owned.filter((r) => r.status === 'DECLINED');
}

/**
 * Filters direct manufacturer supply inquiries (from supplier listings) by owner and tab.
 */
export function filterSupplyInquiries(
  quotes: FpoMarketplaceQuote[],
  tab: IncomingTabFilter,
  supplierUserId?: string
): FpoMarketplaceQuote[] {
  const owned = dedupeById(
    quotes.filter(
      (q) =>
        q.initiatedBy === 'manufacturer' &&
        !q.recipientId &&
        (!supplierUserId || q.fpoId === supplierUserId)
    )
  );
  if (tab === 'all') return owned;
  if (tab === 'new') return owned.filter((q) => q.status === 'REQUESTED' || q.status === 'NEGOTIATING');
  if (tab === 'quoted') return owned.filter((q) => q.status === 'QUOTED');
  if (tab === 'accepted') {
    return owned.filter((q) => q.status === 'ACCEPTED' || q.status === 'CONVERTED_TO_PO');
  }
  return owned.filter((q) => q.status === 'DECLINED');
}

export interface IncomingTabCounts {
  all: number;
  new: number;
  quoted: number;
  accepted: number;
  declined: number;
}

/**
 * Computes exact counts for every Supplier Incoming Requests tab (`All`, `New`, `Quoted`, `Accepted`, `Declined`).
 */
export function computeIncomingTabCounts(
  recipients: FpoRequestRecipient[],
  inquiries: FpoMarketplaceQuote[],
  supplierUserId?: string
): IncomingTabCounts {
  const tabs: IncomingTabFilter[] = ['all', 'new', 'quoted', 'accepted', 'declined'];
  const counts: IncomingTabCounts = { all: 0, new: 0, quoted: 0, accepted: 0, declined: 0 };
  for (const tab of tabs) {
    counts[tab] =
      filterIncomingRecipients(recipients, tab, supplierUserId).length +
      filterSupplyInquiries(inquiries, tab, supplierUserId).length;
  }
  return counts;
}

const PROCUREMENT_NOTIF_ICON: Record<ProcurementNotification['eventType'], string> = {
  REQUEST_SENT_TO_FPO: 'git-compare-outline',
  LISTING_MATCHED_MANUFACTURER: 'sparkles-outline',
  QUOTE_SUBMITTED: 'document-text-outline',
  SUPPLY_REQUESTED: 'chatbubble-ellipses-outline',
  PO_CREATED: 'clipboard-outline',
  PO_STATUS_CHANGED: 'cube-outline',
};

/**
 * Resolves the deep-link target route for a procurement notification so clicking it
 * opens the exact incoming request or manufacturer requirement directly.
 */
export function resolveProcurementNotificationRoute(n: ProcurementNotification): string {
  const base = n.targetRoute || '/shared/notifications';
  if (!n.referenceId) return base;
  if (n.eventType === 'REQUEST_SENT_TO_FPO') {
    if (base.includes('recipientId=')) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}recipientId=${encodeURIComponent(n.referenceId)}`;
  }
  if (n.eventType === 'SUPPLY_REQUESTED') {
    if (base.includes('quoteId=')) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}quoteId=${encodeURIComponent(n.referenceId)}`;
  }
  if (n.eventType === 'QUOTE_SUBMITTED' && base.startsWith('/manufacturer/quotation-comparison')) {
    if (base.includes('requestId=') || base.includes('quoteId=')) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}quoteId=${encodeURIComponent(n.referenceId)}`;
  }
  return base;
}

/**
 * Formats an ISO timestamp into a concise human-readable date/time label.
 */
export function formatRequestSubmissionDate(iso?: string): string {
  if (!iso) return 'Just now';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Merges `procurement_notifications` and legacy `notifications` into one deduplicated
 * role-filtered notification feed where `procurement_notifications` is authoritative for
 * shared IDs (so read/unread state and deep-link routes stay consistent).
 */
export function mergeNotificationsWithProcurement(
  baseNotifications: AppNotification[],
  procurementNotifications: ProcurementNotification[],
  role?: Role
): AppNotification[] {
  const mappedProc: AppNotification[] = procurementNotifications.map((n) => ({
    id: n.id,
    role: n.recipientRole,
    icon: PROCUREMENT_NOTIF_ICON[n.eventType] ?? 'notifications-outline',
    title: n.title,
    body: n.body,
    time: formatRequestSubmissionDate(n.createdAt),
    targetRoute: resolveProcurementNotificationRoute(n),
    unread: !n.isRead,
  }));

  const procById = new Set(mappedProc.map((n) => n.id));
  const combined = [
    ...mappedProc,
    ...baseNotifications.filter((n) => !procById.has(n.id)),
  ];

  const deduped = dedupeById(combined);
  return role ? deduped.filter((n) => n.role === role) : deduped;
}

/**
 * Computes the accurate unread notification badge count for the current role.
 */
export function countUnreadNotificationsForRole(
  baseNotifications: AppNotification[],
  procurementNotifications: ProcurementNotification[],
  role: Role
): number {
  return mergeNotificationsWithProcurement(baseNotifications, procurementNotifications, role).filter(
    (n) => n.unread
  ).length;
}
