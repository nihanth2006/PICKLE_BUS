import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePaymentEndpointUrls } from './newPaymentApiClient';

test('resolvePaymentEndpointUrls uses relative Express API routes on web', () => {
  const res = resolvePaymentEndpointUrls({ platformOS: 'web' });
  assert.equal(res.mode, 'express-relative');
  assert.equal(res.createOrderUrl, '/api/razorpay/create-order');
  assert.equal(res.verifyPaymentUrl, '/api/razorpay/verify-payment');
});

test('resolvePaymentEndpointUrls uses EXPO_PUBLIC_API_URL on native Android/iOS when configured', () => {
  const res = resolvePaymentEndpointUrls({
    platformOS: 'android',
    apiBaseUrl: 'https://picklepro.example.com/',
    supabaseUrl: 'https://demo.supabase.co',
  });
  assert.equal(res.mode, 'express-remote');
  assert.equal(res.createOrderUrl, 'https://picklepro.example.com/api/razorpay/create-order');
  assert.equal(res.verifyPaymentUrl, 'https://picklepro.example.com/api/razorpay/verify-payment');
});

test('resolvePaymentEndpointUrls falls back to Supabase Edge Functions on native when no Express base URL is set', () => {
  const res = resolvePaymentEndpointUrls({
    platformOS: 'android',
    apiBaseUrl: '',
    supabaseUrl: 'https://demo.supabase.co/',
    supabaseAnonKey: 'anon-key-123',
  });
  assert.equal(res.mode, 'supabase-edge');
  assert.equal(res.createOrderUrl, 'https://demo.supabase.co/functions/v1/create-payment-order');
  assert.equal(res.verifyPaymentUrl, 'https://demo.supabase.co/functions/v1/verify-payment');
  assert.deepEqual(res.extraHeaders, { apikey: 'anon-key-123' });
});
