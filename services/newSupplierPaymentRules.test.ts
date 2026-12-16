import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  canCreatePaymentRequestForOrder,
  formatInrAmount,
  normalizeSupplierPaymentStatus,
  validateAndConvertRupeesToPaise,
  validateRazorpayPaymentMatch,
  verifyOrderParticipantOwnership,
} from './newSupplierPaymentRules';
import { verifyRazorpaySignature } from './newRazorpayHelpers';

test('converts ₹850 to exactly 85000 paise and rejects invalid/zero/negative amounts', () => {
  const valid = validateAndConvertRupeesToPaise(850);
  assert.equal(valid.ok, true);
  assert.equal(valid.amountInr, 850);
  assert.equal(valid.amountPaise, 85000);
  assert.equal(formatInrAmount(850), '₹850');

  const decimal = validateAndConvertRupeesToPaise('850.50');
  assert.equal(decimal.ok, true);
  assert.equal(decimal.amountPaise, 85050);

  assert.equal(validateAndConvertRupeesToPaise(0).ok, false);
  assert.equal(validateAndConvertRupeesToPaise(-100).ok, false);
  assert.equal(validateAndConvertRupeesToPaise('abc').ok, false);
  assert.equal(validateAndConvertRupeesToPaise('850.123').ok, false);
});

test('enforces strict supplier & order participant ownership', () => {
  const ok = verifyOrderParticipantOwnership({
    actorUserId: 'sup-1',
    conversationSupplierId: 'sup-1',
    conversationManufacturerId: 'mfg-1',
    orderSupplierIds: ['sup-1'],
    orderManufacturerId: 'mfg-1',
  });
  assert.equal(ok.ok, true);

  // Manufacturer cannot request payment
  const wrongRole = verifyOrderParticipantOwnership({
    actorUserId: 'mfg-1',
    conversationSupplierId: 'sup-1',
    conversationManufacturerId: 'mfg-1',
    orderSupplierIds: ['sup-1'],
    orderManufacturerId: 'mfg-1',
  });
  assert.equal(wrongRole.ok, false);

  // Order belonging to another manufacturer is rejected
  const wrongOrderMfg = verifyOrderParticipantOwnership({
    actorUserId: 'sup-1',
    conversationSupplierId: 'sup-1',
    conversationManufacturerId: 'mfg-1',
    orderSupplierIds: ['sup-1'],
    orderManufacturerId: 'mfg-other',
  });
  assert.equal(wrongOrderMfg.ok, false);

  // Order belonging to another supplier is rejected
  const wrongOrderSup = verifyOrderParticipantOwnership({
    actorUserId: 'sup-1',
    conversationSupplierId: 'sup-1',
    conversationManufacturerId: 'mfg-1',
    orderSupplierIds: ['sup-other'],
    orderManufacturerId: 'mfg-1',
  });
  assert.equal(wrongOrderSup.ok, false);
});

test('prevents duplicate active payment requests and locks PAID orders while allowing regeneration after cancel/fail', () => {
  assert.equal(
    canCreatePaymentRequestForOrder({
      orderPaymentStatus: 'UNPAID',
      existingRequestStatuses: [],
    }).ok,
    true
  );

  // Duplicate active PENDING request blocked
  assert.equal(
    canCreatePaymentRequestForOrder({
      orderPaymentStatus: 'PENDING',
      existingRequestStatuses: ['PENDING'],
    }).ok,
    false
  );

  // Paid order locked permanently
  assert.equal(
    canCreatePaymentRequestForOrder({
      orderPaymentStatus: 'PAID',
      existingRequestStatuses: ['PAID'],
    }).ok,
    false
  );

  // Allowed to regenerate when earlier requests FAILED, CANCELLED, or EXPIRED
  assert.equal(
    canCreatePaymentRequestForOrder({
      orderPaymentStatus: 'UNPAID',
      existingRequestStatuses: ['FAILED', 'CANCELLED', 'EXPIRED'],
    }).ok,
    true
  );
});

test('verifies Razorpay payment HMAC signature, exact amount (85000 paise), currency, capture rule, and order association', () => {
  const keySecret = 'test_secret_1234567890';
  const orderId = 'order_Test850ABC';
  const paymentId = 'pay_Test850XYZ';
  const validSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret,
    }),
    true
  );

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: 'tampered_signature_0000',
      keySecret,
    }),
    false
  );

  // Authorized (uncaptured) must NEVER resolve to PAID
  const authMatch = validateRazorpayPaymentMatch({
    expectedRazorpayOrderId: orderId,
    expectedAmountPaise: 85000,
    expectedCurrency: 'INR',
    expectedOrderId: 'ORD-2026-001',
    actualRazorpayOrderId: orderId,
    actualPaymentId: paymentId,
    actualAmountPaise: 85000,
    actualCurrency: 'INR',
    actualStatus: 'authorized',
    notesPickleProOrderId: 'ORD-2026-001',
  });
  assert.equal(authMatch.resolvedStatus, 'AUTHORIZED');
  assert.notEqual(authMatch.resolvedStatus, 'PAID');

  // Exact match passes
  const matchOk = validateRazorpayPaymentMatch({
    expectedRazorpayOrderId: orderId,
    expectedAmountPaise: 85000,
    expectedCurrency: 'INR',
    expectedOrderId: 'ORD-2026-001',
    actualRazorpayOrderId: orderId,
    actualPaymentId: paymentId,
    actualAmountPaise: 85000,
    actualCurrency: 'INR',
    actualStatus: 'captured',
    notesPickleProOrderId: 'ORD-2026-001',
  });
  assert.equal(matchOk.ok, true);
  assert.equal(matchOk.resolvedStatus, 'PAID');

  // Amount mismatch fails (never marks order PAID)
  const amountMismatch = validateRazorpayPaymentMatch({
    expectedRazorpayOrderId: orderId,
    expectedAmountPaise: 85000,
    expectedCurrency: 'INR',
    expectedOrderId: 'ORD-2026-001',
    actualRazorpayOrderId: orderId,
    actualPaymentId: paymentId,
    actualAmountPaise: 84900,
    actualCurrency: 'INR',
    actualStatus: 'captured',
    notesPickleProOrderId: 'ORD-2026-001',
  });
  assert.equal(amountMismatch.ok, false);

  // Currency mismatch fails
  const currencyMismatch = validateRazorpayPaymentMatch({
    expectedRazorpayOrderId: orderId,
    expectedAmountPaise: 85000,
    expectedCurrency: 'INR',
    expectedOrderId: 'ORD-2026-001',
    actualRazorpayOrderId: orderId,
    actualPaymentId: paymentId,
    actualAmountPaise: 85000,
    actualCurrency: 'USD',
    actualStatus: 'captured',
  });
  assert.equal(currencyMismatch.ok, false);

  // Status normalization covers all required Razorpay states
  assert.equal(normalizeSupplierPaymentStatus('captured'), 'PAID');
  assert.equal(normalizeSupplierPaymentStatus('authorized'), 'AUTHORIZED');
  assert.equal(normalizeSupplierPaymentStatus('failed'), 'FAILED');
  assert.equal(normalizeSupplierPaymentStatus('cancelled'), 'CANCELLED');
  assert.equal(normalizeSupplierPaymentStatus('expired'), 'EXPIRED');
  assert.equal(normalizeSupplierPaymentStatus('created'), 'CREATED');
});
