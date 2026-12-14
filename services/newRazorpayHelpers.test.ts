import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  computeRazorpayOrderTotals,
  isCustomerOrdersCheckConstraintError,
  isMissingPaymentColumnError,
  isPermissionDeniedError,
  normalizeRazorpayContact,
  normalizeSecretEnvValue,
  resolveRazorpayCredentials,
  verifyRazorpaySignature,
} from './newRazorpayHelpers';

test('normalizeSecretEnvValue trims whitespace and matching wrapping quotes', () => {
  assert.equal(normalizeSecretEnvValue('  "rzp_test_1234567890"  '), 'rzp_test_1234567890');
  assert.equal(normalizeSecretEnvValue("  'secret_abcdef12345' "), 'secret_abcdef12345');
  assert.equal(normalizeSecretEnvValue(undefined), '');
});

test('resolveRazorpayCredentials detects configured test mode without falling back to dummy keys', () => {
  const empty = resolveRazorpayCredentials({});
  assert.equal(empty.keyId, '');
  assert.equal(empty.keySecret, '');
  assert.equal(empty.diagnostics.configured, false);
  assert.equal(empty.diagnostics.mode, 'unconfigured');

  const valid = resolveRazorpayCredentials({
    RAZORPAY_KEY_ID: '"rzp_test_AbCdEf123456"',
    RAZORPAY_KEY_SECRET: '  super_secret_value_123  ',
  });
  assert.equal(valid.keyId, 'rzp_test_AbCdEf123456');
  assert.equal(valid.keySecret, 'super_secret_value_123');
  assert.equal(valid.diagnostics.configured, true);
  assert.equal(valid.diagnostics.keyPrefix, 'rzp_test_');
  assert.equal(valid.diagnostics.mode, 'test');

  const placeholder = resolveRazorpayCredentials({
    RAZORPAY_KEY_ID: 'rzp_test_demo123',
    RAZORPAY_KEY_SECRET: 'your_razorpay_secret_placeholder',
  });
  assert.equal(placeholder.diagnostics.configured, false);
});

test('computeRazorpayOrderTotals matches checkout subtotal, promo discount, tax, and paise', () => {
  const withoutPromo = computeRazorpayOrderTotals([
    { productId: 'p1', name: 'Avakaya', sizeLabel: '500g', unitPrice: 320, quantity: 2 },
  ]);
  assert.equal(withoutPromo.subtotal, 640);
  assert.equal(withoutPromo.discount, 0);
  assert.equal(withoutPromo.tax, Math.round(640 * 0.085));
  assert.equal(withoutPromo.total, 640 + Math.round(640 * 0.085));
  assert.equal(withoutPromo.amountInPaise, withoutPromo.total * 100);

  const withPromo = computeRazorpayOrderTotals(
    [{ productId: 'p1', name: 'Avakaya', sizeLabel: '500g', unitPrice: 500, quantity: 1 }],
    'PICKLE10'
  );
  assert.equal(withPromo.subtotal, 500);
  assert.equal(withPromo.discount, 50);
  assert.equal(withPromo.tax, Math.round(450 * 0.085));
  assert.equal(withPromo.total, 450 + Math.round(450 * 0.085));
  assert.equal(withPromo.amountInPaise, withPromo.total * 100);
});

test('computeRazorpayOrderTotals rejects empty carts and invalid quantities', () => {
  assert.throws(() => computeRazorpayOrderTotals([]), /cart is empty/i);
  assert.throws(
    () =>
      computeRazorpayOrderTotals([
        { productId: 'p1', name: 'Avakaya', unitPrice: 100, quantity: 0 },
      ]),
    /Invalid quantity/i
  );
});

test('normalizeRazorpayContact produces clean E.164 Indian numbers or undefined', () => {
  assert.equal(normalizeRazorpayContact('98765 43210'), '+919876543210');
  assert.equal(normalizeRazorpayContact('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeRazorpayContact('123'), undefined);
  assert.equal(normalizeRazorpayContact(''), undefined);
});

test('verifyRazorpaySignature validates genuine HMAC-SHA256 signatures and rejects invalid ones', () => {
  const secret = 'rzp_secret_unit_test_key';
  const orderId = 'order_Real123456';
  const paymentId = 'pay_Real987654';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret: secret,
    }),
    true
  );

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: 'test_signature_success',
      keySecret: secret,
    }),
    false
  );

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: 'order_Tampered',
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret: secret,
    }),
    false
  );

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret: '',
    }),
    false
  );
});

test('schema compatibility helpers detect status check constraint and missing payment columns', () => {
  assert.equal(
    isCustomerOrdersCheckConstraintError(
      'new row for relation "customer_orders" violates check constraint "customer_orders_status_check"'
    ),
    true
  );
  assert.equal(
    isMissingPaymentColumnError(
      "Could not find the 'razorpay_order_id' column of 'customer_orders' in the schema cache"
    ),
    true
  );
  assert.equal(isMissingPaymentColumnError('permission denied for table customer_orders'), false);
  assert.equal(isPermissionDeniedError('permission denied for table customer_orders'), true);
  assert.equal(isPermissionDeniedError('new row violates row-level security policy', '42501'), true);
  assert.equal(isPermissionDeniedError('duplicate key value'), false);
});
