export interface RazorpaySdkCheckoutInput {
  keyId: string;
  amountInPaise: number;
  currency: string;
  razorpayOrderId: string;
  customerName?: string;
  customerEmail?: string;
  customerMobile?: string;
}

export interface RazorpaySdkPrefill {
  name?: string;
  email?: string;
  contact?: string;
}

export interface RazorpaySdkOptionsPayload {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  prefill: RazorpaySdkPrefill;
  theme: {
    color: string;
  };
}

export type RazorpaySdkExecutionResult =
  | {
      status: 'success';
      razorpayPaymentId: string;
      razorpayOrderId: string;
      razorpaySignature: string;
    }
  | {
      status: 'cancelled';
      message: string;
    }
  | {
      status: 'failed';
      code?: string;
      message: string;
    };

export function normalizeCheckoutContact(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const digits = raw.replace(/\D+/g, '');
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

export function buildRazorpayCheckoutOptions(
  input: RazorpaySdkCheckoutInput
): RazorpaySdkOptionsPayload {
  const key = String(input.keyId || '').trim();
  const orderId = String(input.razorpayOrderId || '').trim();
  const amount = Math.round(Number(input.amountInPaise || 0));
  const currency = String(input.currency || 'INR').trim() || 'INR';

  if (!key) {
    throw new Error('Missing Razorpay API key.');
  }
  if (!orderId) {
    throw new Error('Missing Razorpay order ID.');
  }
  if (!Number.isFinite(amount) || amount < 100) {
    throw new Error('Invalid Razorpay checkout amount.');
  }

  const cleanName = typeof input.customerName === 'string' ? input.customerName.trim() : '';
  const cleanEmail = typeof input.customerEmail === 'string' ? input.customerEmail.trim() : '';
  const validEmail =
    cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ? cleanEmail : undefined;
  const contact = normalizeCheckoutContact(input.customerMobile);

  return {
    key,
    amount,
    currency,
    order_id: orderId,
    name: 'MA INTI PACHALLU',
    description: 'Handcrafted Authentic Pickles',
    prefill: {
      ...(cleanName ? { name: cleanName } : {}),
      ...(validEmail ? { email: validEmail } : {}),
      ...(contact ? { contact } : {}),
    },
    theme: {
      color: '#A8161A',
    },
  };
}

export function classifyRazorpaySdkError(err: any): {
  cancelled: boolean;
  code?: string;
  message: string;
} {
  const rawCode = err?.code ?? err?.error?.code;
  const codeStr = rawCode !== undefined && rawCode !== null ? String(rawCode).trim() : undefined;
  const rawDescription =
    err?.error?.description ||
    err?.description ||
    err?.message ||
    '';

  let parsedDescription = typeof rawDescription === 'string' ? rawDescription.trim() : '';
  if (parsedDescription.startsWith('{') && parsedDescription.endsWith('}')) {
    try {
      const nested = JSON.parse(parsedDescription);
      parsedDescription =
        nested?.error?.description ||
        nested?.description ||
        nested?.message ||
        parsedDescription;
    } catch {
      // Keep raw string when description is not JSON
    }
  }

  const lower = parsedDescription.toLowerCase();
  const reasonLower = String(err?.error?.reason || '').toLowerCase();

  // Android native SDK emits code 0 (Checkout.PAYMENT_CANCELED) or "Payment Cancelled" when user dismisses sheet.
  // iOS / JS wrappers may emit code 2 or reason "payment_cancelled".
  const isCancelled =
    codeStr === '0' ||
    codeStr === '2' ||
    reasonLower === 'payment_cancelled' ||
    lower.includes('payment cancelled') ||
    lower.includes('payment canceled') ||
    lower.includes('cancelled by user') ||
    lower.includes('canceled by user') ||
    lower.includes('user cancelled');

  if (isCancelled) {
    return {
      cancelled: true,
      code: codeStr,
      message: 'Payment cancelled. Your order was not charged.',
    };
  }

  return {
    cancelled: false,
    code: codeStr,
    message: parsedDescription || 'Payment failed. Please verify your payment details and retry.',
  };
}
