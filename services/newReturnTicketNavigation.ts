import type { ReturnRequest } from '@/types';
import {
  getOrderStatusLabel,
  normalizeOrderStatus,
  type CanonicalOrderStatus,
  type ManagedCustomerOrder,
} from '@/services/newCustomerOrderRules';

export interface ReturnEligibleOrderSummary {
  id: string;
  orderNumber: string;
  customerId?: string;
  status: CanonicalOrderStatus;
  statusLabel: string;
  dateLabel: string;
  deliveredAt?: string | null;
  total: number;
  manufacturerName: string;
  items: Array<{
    productId: string;
    name: string;
    sizeLabel: string;
    quantity: number;
    unitPrice: number;
    image: string;
  }>;
}

export interface ReturnTicketOrderEvaluation {
  eligible: boolean;
  reason?: string;
  existingTicket?: ReturnRequest;
}

/**
 * Honors PicklePro's existing Customer return eligibility policy:
 * Only DELIVERED orders are eligible to raise a Return & Refund ticket
 * (matching CUSTOMER_ALLOWED_TRANSITIONS.DELIVERED = ['RETURN_REQUESTED']).
 */
export function isOrderEligibleForReturnTicket(
  status: CanonicalOrderStatus | string
): boolean {
  return normalizeOrderStatus(status) === 'DELIVERED';
}

/**
 * Matches whether a ReturnRequest belongs to a specific order (supporting either
 * the database UUID `order.id` or human-readable `order.orderNumber`).
 */
export function doesReturnMatchOrder(
  ret: Pick<ReturnRequest, 'orderId'>,
  order: Pick<ReturnEligibleOrderSummary, 'id' | 'orderNumber'>
): boolean {
  const retRef = String(ret.orderId ?? '').trim().toLowerCase();
  if (!retRef) return false;
  const idRef = String(order.id ?? '').trim().toLowerCase();
  const numRef = String(order.orderNumber ?? '').trim().toLowerCase();
  return retRef === idRef || (Boolean(numRef) && retRef === numRef);
}

/**
 * Finds an existing return ticket for an order (optionally scoped to a specific product label).
 */
export function findExistingReturnTicketForOrder(
  returns: ReturnRequest[],
  order: Pick<ReturnEligibleOrderSummary, 'id' | 'orderNumber'>,
  productName?: string
): ReturnRequest | undefined {
  const targetProduct = productName ? productName.trim().toLowerCase() : '';
  return returns.find((r) => {
    if (!doesReturnMatchOrder(r, order)) return false;
    if (!targetProduct) return true;
    return String(r.productName ?? '').trim().toLowerCase() === targetProduct;
  });
}

/**
 * Evaluates whether a given order card in My Orders can raise a new Return & Refund ticket.
 */
export function evaluateOrderRaiseTicketState(
  order: Pick<ReturnEligibleOrderSummary, 'id' | 'orderNumber' | 'status'>,
  existingReturns: ReturnRequest[]
): ReturnTicketOrderEvaluation {
  const existingTicket = findExistingReturnTicketForOrder(existingReturns, order);

  if (!isOrderEligibleForReturnTicket(order.status)) {
    const label = getOrderStatusLabel(normalizeOrderStatus(order.status));
    return {
      eligible: false,
      reason: `Return & refund tickets can only be raised for delivered orders (current status: ${label}).`,
      existingTicket,
    };
  }

  return {
    eligible: true,
    existingTicket,
  };
}

/**
 * Builds canonical route params when navigating from Customer My Orders -> Return & Refund.
 */
export function buildRaiseTicketRouteParams(
  order: Pick<ManagedCustomerOrder, 'id' | 'orderNumber'>
): { orderId: string; orderNumber: string } {
  return {
    orderId: String(order.id).trim(),
    orderNumber: String(order.orderNumber || order.id).trim(),
  };
}

export interface PreselectedReturnOrderResolution {
  status: 'matched' | 'unauthorized_or_not_found' | 'ineligible' | 'default' | 'empty';
  selectedOrder: ReturnEligibleOrderSummary | null;
  warningMessage: string | null;
}

/**
 * Resolves and validates the preselected order on the Customer Return & Refund screen.
 * - Verifies that any incoming orderId/orderNumber belongs strictly to the authenticated customer's orders.
 * - Rejects unauthorized/tampered order IDs (another customer's order).
 * - Flags ineligible (undelivered/cancelled) orders clearly.
 * - Guarantees switching from Order A -> Back -> Order B selects Order B deterministically.
 */
export function resolvePreselectedOrderForReturn(input: {
  paramOrderId?: string | string[] | null;
  paramOrderNumber?: string | string[] | null;
  ownedOrders: ReturnEligibleOrderSummary[];
  authenticatedUserId?: string | null;
}): PreselectedReturnOrderResolution {
  const rawOrderId = Array.isArray(input.paramOrderId)
    ? input.paramOrderId[0]
    : input.paramOrderId;
  const rawOrderNumber = Array.isArray(input.paramOrderNumber)
    ? input.paramOrderNumber[0]
    : input.paramOrderNumber;

  const requestedId = String(rawOrderId ?? '').trim();
  const requestedNumber = String(rawOrderNumber ?? '').trim();
  const hasExplicitRequest = Boolean(requestedId || requestedNumber);

  // Enforce ownership filter if customerId + authenticatedUserId are present
  const verifiedOwnedOrders = input.ownedOrders.filter((o) => {
    if (!input.authenticatedUserId || !o.customerId) return true;
    return o.customerId === input.authenticatedUserId;
  });

  if (hasExplicitRequest) {
    const matched = verifiedOwnedOrders.find((o) => {
      const idMatch = requestedId && o.id.trim().toLowerCase() === requestedId.toLowerCase();
      const numMatch =
        (requestedId && o.orderNumber.trim().toLowerCase() === requestedId.toLowerCase()) ||
        (requestedNumber && o.orderNumber.trim().toLowerCase() === requestedNumber.toLowerCase());
      return Boolean(idMatch || numMatch);
    });

    if (!matched) {
      return {
        status: 'unauthorized_or_not_found',
        selectedOrder: null,
        warningMessage:
          'We could not find that order in your account. You can only raise return or refund tickets for your own orders.',
      };
    }

    if (!isOrderEligibleForReturnTicket(matched.status)) {
      return {
        status: 'ineligible',
        selectedOrder: matched,
        warningMessage: `Order #${matched.orderNumber} is currently "${matched.statusLabel}". Return & refund tickets can only be submitted for delivered orders.`,
      };
    }

    return {
      status: 'matched',
      selectedOrder: matched,
      warningMessage: null,
    };
  }

  // No explicit param: prefer first eligible delivered order, else first owned order
  const firstDelivered = verifiedOwnedOrders.find((o) => isOrderEligibleForReturnTicket(o.status));
  const fallbackOrder = firstDelivered ?? verifiedOwnedOrders[0] ?? null;

  if (!fallbackOrder) {
    return {
      status: 'empty',
      selectedOrder: null,
      warningMessage: null,
    };
  }

  return {
    status: 'default',
    selectedOrder: fallbackOrder,
    warningMessage: null,
  };
}

/**
 * Summarizes the selected order's key details for display in the Return & Refund screen.
 */
export function formatReturnOrderSummary(order: ReturnEligibleOrderSummary): {
  displayOrderNumber: string;
  primaryProductLabel: string;
  totalQuantity: number;
  orderDate: string;
  deliveryStatus: string;
} {
  const totalQuantity = order.items.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0);
  const primaryProductLabel =
    order.items.length === 0
      ? 'Pickle Order'
      : order.items.length === 1
      ? `${order.items[0].name} (${order.items[0].sizeLabel})`
      : `${order.items[0].name} + ${order.items.length - 1} more item${order.items.length - 1 === 1 ? '' : 's'}`;

  return {
    displayOrderNumber: order.orderNumber || order.id,
    primaryProductLabel,
    totalQuantity,
    orderDate: order.dateLabel || 'Recent',
    deliveryStatus: order.statusLabel || getOrderStatusLabel(order.status),
  };
}
