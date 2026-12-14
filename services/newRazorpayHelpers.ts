import crypto from 'node:crypto';

export interface RazorpayOrderLineItemInput {
  productId?: string;
  product_id?: string;
  name?: string;
  maker?: string;
  sizeLabel?: string;
  size_label?: string;
  unitPrice?: number;
  unit_price?: number;
  quantity?: number;
  image?: string;
}

export interface NormalizedOrderItem {
  productId: string;
  name: string;
  maker: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export interface RazorpayOrderTotals {
  items: NormalizedOrderItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  amountInPaise: number;
}

export interface RazorpayConfigDiagnostics {
  configured: boolean;
  keyIdConfigured: boolean;
  keySecretConfigured: boolean;
  keyPrefix: string | null;
  mode: 'test' | 'live' | 'unconfigured';
}

export function normalizeSecretEnvValue(raw: string | undefined | null): string {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function isPlaceholderSecret(value: string): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes('placeholder') ||
    lower.includes('your_razorpay') ||
    lower.includes('replace_me') ||
    lower === 'rzp_test_demo123'
  );
}

export function resolveRazorpayCredentials(
  env: Record<string, string | undefined> = process.env
): { keyId: string; keySecret: string; diagnostics: RazorpayConfigDiagnostics } {
  const rawKeyId = normalizeSecretEnvValue(
    env.RAZORPAY_KEY_ID || env.VITE_RAZORPAY_KEY_ID || env.EXPO_PUBLIC_RAZORPAY_KEY_ID
  );
  const rawKeySecret = normalizeSecretEnvValue(
    env.RAZORPAY_KEY_SECRET || env.VITE_RAZORPAY_KEY_SECRET
  );

  const keyId = isPlaceholderSecret(rawKeyId) ? '' : rawKeyId;
  const keySecret = isPlaceholderSecret(rawKeySecret) ? '' : rawKeySecret;

  const keyIdConfigured = keyId.length >= 10 && keyId.startsWith('rzp_');
  const keySecretConfigured = keySecret.length >= 10;
  const configured = keyIdConfigured && keySecretConfigured;

  let mode: 'test' | 'live' | 'unconfigured' = 'unconfigured';
  if (keyId.startsWith('rzp_test_')) {
    mode = 'test';
  } else if (keyId.startsWith('rzp_live_')) {
    mode = 'live';
  }

  return {
    keyId,
    keySecret,
    diagnostics: {
      configured,
      keyIdConfigured,
      keySecretConfigured,
      keyPrefix: keyId ? keyId.slice(0, 9) : null,
      mode,
    },
  };
}

export function computeRazorpayOrderTotals(
  rawItems: RazorpayOrderLineItemInput[],
  promoCode?: string | null
): RazorpayOrderTotals {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('Your cart is empty.');
  }

  let subtotal = 0;
  const items: NormalizedOrderItem[] = rawItems.map((raw, idx) => {
    const productId = String(raw.productId ?? raw.product_id ?? '').trim();
    const name = String(raw.name ?? '').trim() || `Pickle Jar #${idx + 1}`;
    const maker = String(raw.maker ?? '').trim() || 'MA INTI PACHALLU';
    const sizeLabel = String(raw.sizeLabel ?? raw.size_label ?? '').trim() || 'Standard';
    const unitPrice = Number(raw.unitPrice ?? raw.unit_price ?? 0);
    const quantity = Number(raw.quantity ?? 1);
    const image = String(raw.image ?? '').trim();

    if (!productId) {
      throw new Error(`Invalid cart item at position ${idx + 1}: missing product ID.`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Invalid price for "${name}".`);
    }
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity)) {
      throw new Error(`Invalid quantity for "${name}".`);
    }

    subtotal += unitPrice * quantity;
    return {
      productId,
      name,
      maker,
      sizeLabel,
      unitPrice,
      quantity,
      image,
    };
  });

  const normalizedPromo = typeof promoCode === 'string' ? promoCode.trim() : '';
  const discount = normalizedPromo.length > 0 ? Math.round(subtotal * 0.1) : 0;
  const taxableSubtotal = Math.max(0, subtotal - discount);
  const tax = Math.round(taxableSubtotal * 0.085);
  const total = taxableSubtotal + tax;
  const amountInPaise = Math.round(total * 100);

  if (!Number.isFinite(amountInPaise) || amountInPaise < 100) {
    throw new Error('Order payable amount must be at least ₹1.00 for Razorpay checkout.');
  }

  return {
    items,
    subtotal,
    discount,
    tax,
    total,
    amountInPaise,
  };
}

export function normalizeRazorpayContact(mobile?: string | null): string | undefined {
  if (typeof mobile !== 'string') return undefined;
  const digits = mobile.replace(/\D+/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return `+${digits}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return `+${digits}`;
  }
  return undefined;
}

export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): boolean {
  const orderId = String(params.razorpayOrderId || '').trim();
  const paymentId = String(params.razorpayPaymentId || '').trim();
  const signature = String(params.razorpaySignature || '').trim();
  const secret = normalizeSecretEnvValue(params.keySecret);

  if (!orderId || !paymentId || !signature || !secret) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function isCustomerOrdersCheckConstraintError(message: string | undefined | null): boolean {
  const msg = String(message || '').toLowerCase();
  return (
    msg.includes('customer_orders_status_check') ||
    (msg.includes('violates check constraint') && msg.includes('status'))
  );
}

export function isMissingPaymentColumnError(message: string | undefined | null): boolean {
  const msg = String(message || '').toLowerCase();
  return (
    (msg.includes('column') && msg.includes('does not exist')) ||
    (msg.includes('could not find the') && msg.includes('column'))
  ) && (
    msg.includes('payment_status') ||
    msg.includes('razorpay_order_id') ||
    msg.includes('razorpay_payment_id') ||
    msg.includes('paid_at')
  );
}

export function isPermissionDeniedError(
  message: string | undefined | null,
  code?: string | null
): boolean {
  const msg = String(message || '').toLowerCase();
  const errCode = String(code || '').trim();
  return (
    errCode === '42501' ||
    msg.includes('permission denied') ||
    msg.includes('row-level security') ||
    msg.includes('insufficient_privilege')
  );
}
