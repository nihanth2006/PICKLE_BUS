import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePaymentEndpointUrls } from './newPaymentApiClient';

test('resolvePaymentEndpointUrls uses Supabase Edge Functions on web', () => {
  const res = resolvePaymentEndpointUrls({
    platformOS: 'web',
    supabaseUrl: 'https://demo.supabase.co/',
    supabaseAnonKey: 'anon-key-web',
  });
  assert.equal(res.mode, 'supabase-edge');
  assert.equal(res.createOrderUrl, 'https://demo.supabase.co/functions/v1/create-payment-order');
  assert.equal(res.verifyPaymentUrl, 'https://demo.supabase.co/functions/v1/verify-payment');
  assert.equal(res.checkStatusUrl, 'https://demo.supabase.co/functions/v1/check-payment-status');
  assert.deepEqual(res.extraHeaders, { apikey: 'anon-key-web' });
});

test('resolvePaymentEndpointUrls uses Supabase Edge Functions on native Android/iOS', () => {
  const res = resolvePaymentEndpointUrls({
    platformOS: 'android',
    supabaseUrl: 'https://demo.supabase.co/',
    supabaseAnonKey: 'anon-key-123',
  });
  assert.equal(res.mode, 'supabase-edge');
  assert.equal(res.createOrderUrl, 'https://demo.supabase.co/functions/v1/create-payment-order');
  assert.equal(res.verifyPaymentUrl, 'https://demo.supabase.co/functions/v1/verify-payment');
  assert.equal(res.checkStatusUrl, 'https://demo.supabase.co/functions/v1/check-payment-status');
  assert.deepEqual(res.extraHeaders, { apikey: 'anon-key-123' });
});

test('resolvePaymentEndpointUrls fails clearly when Supabase URL is not configured', () => {
  assert.throws(
    () =>
      resolvePaymentEndpointUrls({
        platformOS: 'web',
        supabaseUrl: '',
      }),
    /Supabase URL is not configured/
  );
});
