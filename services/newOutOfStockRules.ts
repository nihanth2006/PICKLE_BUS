export type ProductAvailabilityReason =
  | 'AVAILABLE'
  | 'MANUAL_OUT_OF_STOCK'
  | 'STOCK_ZERO';

export interface ProductAvailabilityInput {
  isAvailable?: boolean;
  manualOutOfStock?: boolean;
  hasTrackedFinishedLots?: boolean;
  saleableFinishedJars?: number;
}

export interface ProductAvailabilityEvaluation {
  isAvailable: boolean;
  reason: ProductAvailabilityReason;
  statusLabel: 'AVAILABLE' | 'OUT OF STOCK';
}

export interface RestoreAvailabilityCheckInput {
  productName: string;
  hasTrackedFinishedLots: boolean;
  saleableFinishedJars: number;
  requirePositiveLotStockWhenTracked?: boolean;
}

export interface RestoreAvailabilityCheckResult {
  allowed: boolean;
  error?: string;
  warning?: string;
}

export interface CartAvailabilityItemInput {
  productId: string;
  name: string;
  sizeLabel: string;
  quantity: number;
}

export interface ProductAvailabilityRecord {
  id: string;
  name: string;
  isAvailable: boolean;
  manualOutOfStock?: boolean;
  sizeStockMap?: Record<string, number>;
  activeBatchStockJars?: number;
}

export interface UnavailableCartEntry {
  productId: string;
  name: string;
  sizeLabel: string;
  reason: string;
}

export interface CartAvailabilityValidationResult {
  valid: boolean;
  unavailableItems: UnavailableCartEntry[];
  summaryMessage: string | null;
}

export interface StockSubscriptionRecord {
  id: string;
  userId: string;
  productId: string;
  status: 'SUBSCRIBED' | 'NOTIFIED';
}

export interface PlannedBackInStockNotification {
  subscriptionId: string;
  userId: string;
  productId: string;
  title: string;
  body: string;
}

/**
 * Computes effective customer-facing availability.
 * Manual Out of Stock ALWAYS takes precedence until the Manufacturer explicitly restores availability.
 * When tracked finished stock reaches zero, availability automatically becomes OUT OF STOCK.
 */
export function evaluateProductAvailability(
  input: ProductAvailabilityInput
): ProductAvailabilityEvaluation {
  if (input.manualOutOfStock === true || input.isAvailable === false) {
    return {
      isAvailable: false,
      reason: 'MANUAL_OUT_OF_STOCK',
      statusLabel: 'OUT OF STOCK',
    };
  }

  if (
    input.hasTrackedFinishedLots &&
    typeof input.saleableFinishedJars === 'number' &&
    input.saleableFinishedJars <= 0
  ) {
    return {
      isAvailable: false,
      reason: 'STOCK_ZERO',
      statusLabel: 'OUT OF STOCK',
    };
  }

  return {
    isAvailable: true,
    reason: 'AVAILABLE',
    statusLabel: 'AVAILABLE',
  };
}

/**
 * Validates whether a Manufacturer is permitted to mark a product AVAILABLE.
 * When finished inventory lots are tracked for the product, saleable stock must be > 0.
 */
export function canManufacturerMarkAvailable(
  input: RestoreAvailabilityCheckInput
): RestoreAvailabilityCheckResult {
  const enforceTracked = input.requirePositiveLotStockWhenTracked !== false;
  if (enforceTracked && input.hasTrackedFinishedLots && input.saleableFinishedJars <= 0) {
    return {
      allowed: false,
      error: `Cannot mark ${input.productName} as Available because there are 0 saleable finished jars in released stock. Release a QA-approved batch first.`,
    };
  }

  if (!input.hasTrackedFinishedLots) {
    return {
      allowed: true,
      warning: `${input.productName} restored to Available (standard catalogue stock).`,
    };
  }

  return {
    allowed: true,
  };
}

/**
 * Validates all customer cart items (including combo packs if component IDs are supplied)
 * against live product availability records.
 */
export function validateCartAvailability(
  cartItems: CartAvailabilityItemInput[],
  products: ProductAvailabilityRecord[],
  resolveComboProductIds?: (productId: string) => string[] | null
): CartAvailabilityValidationResult {
  const byId = new Map<string, ProductAvailabilityRecord>();
  for (const product of products) {
    byId.set(product.id, product);
  }

  const unavailableItems: UnavailableCartEntry[] = [];

  for (const item of cartItems) {
    const comboComponentIds = resolveComboProductIds ? resolveComboProductIds(item.productId) : null;

    if (comboComponentIds && comboComponentIds.length > 0) {
      const missingComponents: string[] = [];
      for (const compId of comboComponentIds) {
        const comp = byId.get(compId);
        if (!comp) continue;
        const evalRes = evaluateProductAvailability({
          isAvailable: comp.isAvailable,
          manualOutOfStock: comp.manualOutOfStock,
          hasTrackedFinishedLots: comp.activeBatchStockJars !== undefined,
          saleableFinishedJars: comp.activeBatchStockJars,
        });
        if (!evalRes.isAvailable) {
          missingComponents.push(comp.name);
        }
      }
      if (missingComponents.length > 0) {
        unavailableItems.push({
          productId: item.productId,
          name: item.name,
          sizeLabel: item.sizeLabel,
          reason: `Includes out-of-stock item(s): ${missingComponents.join(', ')}`,
        });
      }
      continue;
    }

    const product = byId.get(item.productId);
    if (!product) {
      continue;
    }

    const evalRes = evaluateProductAvailability({
      isAvailable: product.isAvailable,
      manualOutOfStock: product.manualOutOfStock,
      hasTrackedFinishedLots: product.activeBatchStockJars !== undefined,
      saleableFinishedJars: product.activeBatchStockJars,
    });

    if (!evalRes.isAvailable) {
      unavailableItems.push({
        productId: item.productId,
        name: product.name || item.name,
        sizeLabel: item.sizeLabel,
        reason:
          evalRes.reason === 'MANUAL_OUT_OF_STOCK'
            ? 'Marked Out of Stock by manufacturer'
            : 'Out of finished stock',
      });
      continue;
    }

    const sizeStock = product.sizeStockMap?.[item.sizeLabel];
    if (sizeStock !== undefined && sizeStock < item.quantity) {
      unavailableItems.push({
        productId: item.productId,
        name: product.name || item.name,
        sizeLabel: item.sizeLabel,
        reason:
          sizeStock <= 0
            ? `${item.sizeLabel} pack is Out of Stock`
            : `Only ${sizeStock} jar(s) available for ${item.sizeLabel}`,
      });
    }
  }

  if (unavailableItems.length === 0) {
    return {
      valid: true,
      unavailableItems: [],
      summaryMessage: null,
    };
  }

  const names = Array.from(new Set(unavailableItems.map((entry) => entry.name)));
  return {
    valid: false,
    unavailableItems,
    summaryMessage:
      names.length === 1
        ? `${names[0]} is currently Out of Stock. Remove it from your cart to proceed.`
        : `${names.join(', ')} are currently Out of Stock. Remove unavailable items to proceed.`,
  };
}

/**
 * Checks whether a customer already has an active SUBSCRIBED Notify Me entry for a product.
 */
export function evaluateNotifyMeSubscription(
  existingSubscriptions: StockSubscriptionRecord[],
  userId: string,
  productId: string
): { duplicate: boolean; existingId?: string } {
  const active = existingSubscriptions.find(
    (s) => s.userId === userId && s.productId === productId && s.status === 'SUBSCRIBED'
  );
  if (active) {
    return { duplicate: true, existingId: active.id };
  }
  return { duplicate: false };
}

/**
 * Builds idempotent back-in-stock customer notifications for all active subscribers
 * of a restored product. Deduplicates per userId so no customer is ever notified twice.
 */
export function planBackInStockNotifications(
  subscriptions: StockSubscriptionRecord[],
  productId: string,
  productName: string
): {
  notifications: PlannedBackInStockNotification[];
  subscriptionIdsToMarkNotified: string[];
} {
  const seenUsers = new Set<string>();
  const notifications: PlannedBackInStockNotification[] = [];
  const subscriptionIdsToMarkNotified: string[] = [];

  for (const sub of subscriptions) {
    if (sub.productId !== productId || sub.status !== 'SUBSCRIBED') {
      continue;
    }
    subscriptionIdsToMarkNotified.push(sub.id);
    if (seenUsers.has(sub.userId)) {
      continue;
    }
    seenUsers.add(sub.userId);
    notifications.push({
      subscriptionId: sub.id,
      userId: sub.userId,
      productId,
      title: `Good news! ${productName} is back in stock`,
      body: `Good news! ${productName} is back in stock. You can now order it from PicklePro.`,
    });
  }

  return {
    notifications,
    subscriptionIdsToMarkNotified,
  };
}
