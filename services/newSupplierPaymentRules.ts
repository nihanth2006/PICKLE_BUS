export type SupplierPaymentStatus =
  | 'CREATED'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED';

export const ACTIVE_SUPPLIER_PAYMENT_STATUSES: readonly SupplierPaymentStatus[] = [
  'CREATED',
  'PENDING',
  'AUTHORIZED',
] as const;

export const TERMINAL_SUPPLIER_PAYMENT_STATUSES: readonly SupplierPaymentStatus[] = [
  'PAID',
  'FAILED',
  'CANCELLED',
  'EXPIRED',
] as const;

export const MIN_SUPPLIER_PAYMENT_INR = 1;
export const MAX_SUPPLIER_PAYMENT_INR = 50000000; // ₹5 Crore safety ceiling per order

export interface SupplierPaymentRequestRecord {
  id: string;
  conversationId: string;
  purchaseOrderId: string;
  supplierUserId: string;
  supplierName: string;
  manufacturerUserId: string;
  manufacturerName: string;
  productName: string;
  quantity: number;
  unit: string;
  agreedAmountInr: number;
  amountPaise: number;
  currency: 'INR';
  description: string;
  remarks?: string | null;
  razorpayMode: 'test' | 'live';
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  razorpaySignatureVerified: boolean;
  razorpayQrCodeId?: string | null;
  razorpayQrImageUrl?: string | null;
  paymentMethod?: string | null;
  status: SupplierPaymentStatus;
  failureReason?: string | null;
  chatMessageId?: string | null;
  expiresAt?: string | null;
  paidAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierPaymentHistoryEntry {
  id: string;
  paymentRequestId: string;
  purchaseOrderId: string;
  conversationId: string;
  supplierUserId: string;
  manufacturerUserId: string;
  amountInr: number;
  amountPaise: number;
  currency: 'INR';
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  paymentStatus: SupplierPaymentStatus;
  eventSource:
    | 'supplier_request'
    | 'checkout_verify'
    | 'status_reconcile'
    | 'razorpay_webhook'
    | 'supplier_cancel'
    | 'system';
  webhookEventId?: string | null;
  failureReason?: string | null;
  createdAt: string;
  paidAt?: string | null;
}

export interface EligibleOrderForPayment {
  id: string;
  productName: string;
  quantity: number;
  unit: string;
  pricePerUnit: number;
  totalValue: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
  hasActivePaymentRequest: boolean;
  activePaymentRequestId?: string | null;
}

export interface AmountValidationResult {
  ok: boolean;
  amountInr?: number;
  amountPaise?: number;
  error?: string;
}

/**
 * Validates supplier-entered INR amount and converts rupees to integer paise
 * with exact rounding (e.g. ₹850 -> 85000 paise, ₹850.50 -> 85050 paise).
 */
export function validateAndConvertRupeesToPaise(rawAmount: unknown): AmountValidationResult {
  const cleaned =
    typeof rawAmount === 'string' ? rawAmount.replace(/[₹,\s]/g, '').trim() : rawAmount;
  const numeric = Number(cleaned);

  if (
    cleaned === '' ||
    cleaned === null ||
    cleaned === undefined ||
    !Number.isFinite(numeric)
  ) {
    return { ok: false, error: 'Please enter a valid numeric agreed amount in ₹ (INR).' };
  }

  if (numeric <= 0) {
    return { ok: false, error: 'Agreed amount must be greater than ₹0.' };
  }

  if (numeric < MIN_SUPPLIER_PAYMENT_INR) {
    return {
      ok: false,
      error: `Minimum Razorpay payment request amount is ₹${MIN_SUPPLIER_PAYMENT_INR}.`,
    };
  }

  if (numeric > MAX_SUPPLIER_PAYMENT_INR) {
    return {
      ok: false,
      error: `Agreed amount exceeds maximum single order limit (₹${MAX_SUPPLIER_PAYMENT_INR.toLocaleString('en-IN')}).`,
    };
  }

  // Reject more than 2 decimal places to prevent silent paise truncation
  const roundedPaise = Math.round(numeric * 100);
  if (Math.abs(numeric * 100 - roundedPaise) > 0.001) {
    return { ok: false, error: 'Agreed amount can have at most 2 decimal places (paise).' };
  }

  const normalizedInr = roundedPaise / 100;
  return {
    ok: true,
    amountInr: normalizedInr,
    amountPaise: roundedPaise,
  };
}

export function normalizeSupplierPaymentStatus(raw: unknown): SupplierPaymentStatus {
  const s = String(raw ?? '').trim().toUpperCase();
  switch (s) {
    case 'CREATED':
      return 'CREATED';
    case 'PENDING':
      return 'PENDING';
    case 'AUTHORIZED':
      return 'AUTHORIZED';
    case 'PAID':
    case 'CAPTURED':
    case 'SUCCESS':
      return 'PAID';
    case 'FAILED':
      return 'FAILED';
    case 'CANCELLED':
    case 'CANCELED':
      return 'CANCELLED';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'REFUNDED':
      return 'REFUNDED';
    default:
      return 'PENDING';
  }
}

export function isActiveSupplierPaymentStatus(status: SupplierPaymentStatus): boolean {
  return ACTIVE_SUPPLIER_PAYMENT_STATUSES.includes(status);
}

export function isOrderAlreadyPaid(orderPaymentStatus?: string | null): boolean {
  const normalized = String(orderPaymentStatus ?? '').trim().toUpperCase();
  return normalized === 'PAID' || normalized === 'SUCCESS' || normalized === 'CAPTURED';
}

/**
 * Checks whether a supplier can generate a new payment request for an order:
 * - Blocked if the order is already PAID
 * - Blocked if another payment request for the same order is still CREATED/PENDING/AUTHORIZED
 * - Allowed if all previous payment requests are FAILED, CANCELLED, or EXPIRED
 */
export function canCreatePaymentRequestForOrder(params: {
  orderPaymentStatus?: string | null;
  existingRequestStatuses: readonly SupplierPaymentStatus[];
}): { ok: boolean; error?: string } {
  if (isOrderAlreadyPaid(params.orderPaymentStatus)) {
    return {
      ok: false,
      error: 'This order is already PAID. Amount cannot be modified or requested again.',
    };
  }

  const active = params.existingRequestStatuses.find((st) => isActiveSupplierPaymentStatus(st));
  if (active) {
    return {
      ok: false,
      error:
        'An active payment request already exists for this order. Cancel it first or wait until it expires/fails before generating a new request.',
    };
  }

  return { ok: true };
}

/**
 * Enforces strict server-side authorization:
 * - Only the supplier participant of the conversation can request payment
 * - Order MUST belong to the exact same supplier AND manufacturer pair
 */
export function verifyOrderParticipantOwnership(params: {
  actorUserId: string;
  conversationSupplierId: string;
  conversationManufacturerId: string;
  orderSupplierIds: readonly (string | null | undefined)[];
  orderManufacturerId: string | null | undefined;
}): { ok: boolean; error?: string } {
  const actor = String(params.actorUserId ?? '').trim();
  const convSup = String(params.conversationSupplierId ?? '').trim();
  const convMfg = String(params.conversationManufacturerId ?? '').trim();
  const ordMfg = String(params.orderManufacturerId ?? '').trim();
  const ordSups = params.orderSupplierIds
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);

  if (!actor || actor !== convSup) {
    return {
      ok: false,
      error: 'Only the authorized supplier in this conversation can generate a payment request.',
    };
  }

  if (!ordMfg || ordMfg !== convMfg) {
    return {
      ok: false,
      error: 'Order does not belong to the manufacturer in this conversation.',
    };
  }

  if (ordSups.length === 0 || !ordSups.includes(convSup)) {
    return {
      ok: false,
      error: 'You are not the authorized supplier for this order.',
    };
  }

  return { ok: true };
}

/**
 * Verifies authoritative Razorpay payment/order attributes against our stored payment request
 * so mismatched amounts, currencies, or order IDs can never mark an order as PAID.
 */
export function validateRazorpayPaymentMatch(params: {
  expectedRazorpayOrderId: string;
  expectedAmountPaise: number;
  expectedCurrency?: string;
  expectedOrderId: string;
  actualRazorpayOrderId?: string | null;
  actualPaymentId?: string | null;
  actualAmountPaise?: number | null;
  actualCurrency?: string | null;
  actualStatus?: string | null;
  notesPickleProOrderId?: string | null;
}): { ok: boolean; resolvedStatus: SupplierPaymentStatus; error?: string } {
  const actualOrderId = String(params.actualRazorpayOrderId ?? '').trim();
  const actualPaymentId = String(params.actualPaymentId ?? '').trim();
  const actualCurrency = String(params.actualCurrency ?? '').trim().toUpperCase();
  const expectedCurrency = (params.expectedCurrency || 'INR').toUpperCase();

  if (!actualPaymentId || !actualPaymentId.startsWith('pay_')) {
    return {
      ok: false,
      resolvedStatus: 'FAILED',
      error: 'Invalid Razorpay payment ID.',
    };
  }

  if (!actualOrderId || actualOrderId !== params.expectedRazorpayOrderId) {
    return {
      ok: false,
      resolvedStatus: 'FAILED',
      error: 'Razorpay Order ID mismatch.',
    };
  }

  if (
    params.notesPickleProOrderId &&
    String(params.notesPickleProOrderId).trim() !== params.expectedOrderId
  ) {
    return {
      ok: false,
      resolvedStatus: 'FAILED',
      error: 'PicklePro Order ID mismatch in Razorpay metadata.',
    };
  }

  if (actualCurrency && actualCurrency !== expectedCurrency) {
    return {
      ok: false,
      resolvedStatus: 'FAILED',
      error: `Currency mismatch: expected ${expectedCurrency}, received ${actualCurrency}.`,
    };
  }

  if (
    params.actualAmountPaise !== undefined &&
    params.actualAmountPaise !== null &&
    Number(params.actualAmountPaise) !== Number(params.expectedAmountPaise)
  ) {
    return {
      ok: false,
      resolvedStatus: 'FAILED',
      error: `Payment amount mismatch: expected ${params.expectedAmountPaise} paise, received ${params.actualAmountPaise} paise.`,
    };
  }

  const rawStatus = String(params.actualStatus ?? '').trim().toLowerCase();
  if (rawStatus === 'failed') {
    return { ok: false, resolvedStatus: 'FAILED', error: 'Razorpay reported payment as failed.' };
  }
  if (rawStatus === 'authorized') {
    return {
      ok: true,
      resolvedStatus: 'AUTHORIZED',
      error: 'Payment is authorized by bank/issuer but not yet captured.',
    };
  }
  if (rawStatus === 'captured') {
    return { ok: true, resolvedStatus: 'PAID' };
  }
  if (rawStatus === 'refunded') {
    return { ok: false, resolvedStatus: 'REFUNDED', error: 'Payment was refunded.' };
  }

  return {
    ok: false,
    resolvedStatus: normalizeSupplierPaymentStatus(rawStatus),
    error: `Payment is in "${rawStatus || 'unknown'}" state and is not yet captured.`,
  };
}

export function formatInrAmount(amountInr: number): string {
  const n = Number(amountInr);
  if (!Number.isFinite(n)) return '₹0';
  const hasDecimals = Math.abs(n - Math.round(n)) > 0.001;
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function getPaymentStatusDisplay(status: SupplierPaymentStatus): {
  label: string;
  bg: string;
  border: string;
  text: string;
} {
  switch (status) {
    case 'PAID':
      return {
        label: 'PAID',
        bg: '#DCFCE7',
        border: '#16A34A',
        text: '#14532D',
      };
    case 'AUTHORIZED':
      return {
        label: 'Authorized',
        bg: '#DBEAFE',
        border: '#2563EB',
        text: '#1E3A8A',
      };
    case 'FAILED':
      return {
        label: 'Failed',
        bg: '#FEE2E2',
        border: '#DC2626',
        text: '#991B1B',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        bg: '#F3F4F6',
        border: '#9CA3AF',
        text: '#374151',
      };
    case 'EXPIRED':
      return {
        label: 'Expired',
        bg: '#FEF3C7',
        border: '#D97706',
        text: '#92400E',
      };
    case 'REFUNDED':
      return {
        label: 'Refunded',
        bg: '#F3F4F6',
        border: '#6B7280',
        text: '#374151',
      };
    case 'CREATED':
    case 'PENDING':
    default:
      return {
        label: 'Awaiting Payment',
        bg: '#FEF9C3',
        border: '#CA8A04',
        text: '#854D0E',
      };
  }
}
