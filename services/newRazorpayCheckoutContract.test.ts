import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRazorpayCheckoutOptions,
  classifyRazorpaySdkError,
  normalizeCheckoutContact,
} from './newRazorpayCheckoutContract';

test('buildRazorpayCheckoutOptions constructs native SDK payload with Chilli Red theme and sanitized prefill', () => {
  const options = buildRazorpayCheckoutOptions({
    keyId: ' rzp_test_Abc123 ',
    amountInPaise: 48600,
    currency: 'INR',
    razorpayOrderId: 'order_Real123',
    customerName: ' Ananya Reddy ',
    customerEmail: 'ananya@example.com ',
    customerMobile: '98765 43210',
  });

  assert.deepEqual(options, {
    key: 'rzp_test_Abc123',
    amount: 48600,
    currency: 'INR',
    order_id: 'order_Real123',
    name: 'MA INTI PACHALLU',
    description: 'Handcrafted Authentic Pickles',
    prefill: {
      name: 'Ananya Reddy',
      email: 'ananya@example.com',
      contact: '+919876543210',
    },
    theme: {
      color: '#A8161A',
    },
  });
});

test('buildRazorpayCheckoutOptions strips malformed prefill values and rejects invalid amounts', () => {
  const options = buildRazorpayCheckoutOptions({
    keyId: 'rzp_test_Abc123',
    amountInPaise: 15000,
    currency: 'INR',
    razorpayOrderId: 'order_Real123',
    customerEmail: 'not-an-email',
    customerMobile: '123',
  });
  assert.deepEqual(options.prefill, {});

  assert.throws(
    () =>
      buildRazorpayCheckoutOptions({
        keyId: 'rzp_test_Abc123',
        amountInPaise: 50,
        currency: 'INR',
        razorpayOrderId: 'order_Real123',
      }),
    /Invalid Razorpay checkout amount/
  );
});

test('normalizeCheckoutContact formats 10-digit Indian numbers cleanly', () => {
  assert.equal(normalizeCheckoutContact('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeCheckoutContact('9876543210'), '+919876543210');
  assert.equal(normalizeCheckoutContact('42'), undefined);
});

test('classifyRazorpaySdkError distinguishes user cancellation from payment failure', () => {
  const androidCancel = classifyRazorpaySdkError({
    code: 0,
    description: 'Payment Cancelled',
  });
  assert.equal(androidCancel.cancelled, true);

  const nestedCancel = classifyRazorpaySdkError({
    code: 2,
    description: JSON.stringify({ error: { description: 'Payment processing cancelled by user' } }),
  });
  assert.equal(nestedCancel.cancelled, true);

  const bankFailure = classifyRazorpaySdkError({
    code: 'BAD_REQUEST_ERROR',
    description: 'Your payment could not be completed due to insufficient balance.',
  });
  assert.equal(bankFailure.cancelled, false);
  assert.match(bankFailure.message, /insufficient balance/i);
});
