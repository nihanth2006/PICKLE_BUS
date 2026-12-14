import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNonJsonOcrResponse,
  normalizeNotebookOcrPayload,
  parseGeminiJsonText,
  toProxySafeApiErrorStatus,
} from './notebookOcrParser';

test('toProxySafeApiErrorStatus avoids nginx-intercepted statuses (403, 502, 503, 504)', () => {
  assert.equal(toProxySafeApiErrorStatus(403), 401);
  assert.equal(toProxySafeApiErrorStatus(502), 500);
  assert.equal(toProxySafeApiErrorStatus(503), 500);
  assert.equal(toProxySafeApiErrorStatus(504), 500);
  assert.equal(toProxySafeApiErrorStatus(400), 400);
  assert.equal(toProxySafeApiErrorStatus(429), 429);
  assert.equal(toProxySafeApiErrorStatus(500), 500);
});

test('parseGeminiJsonText parses clean JSON and markdown-fenced JSON', () => {
  const plain = parseGeminiJsonText('{"registerTitle":"Sales","entries":[]}');
  assert.equal(plain?.registerTitle, 'Sales');

  const fenced = parseGeminiJsonText('```json\n{"registerTitle":"Ledger","entries":[]}\n```');
  assert.equal(fenced?.registerTitle, 'Ledger');

  assert.equal(parseGeminiJsonText('not json at all'), null);
});

test('normalizeNotebookOcrPayload computes missing line totals and preserves columns', () => {
  const result = normalizeNotebookOcrPayload(
    {
      registerTitle: 'Pickle Sales 2025',
      detectedColumns: ['S.No', 'Date', 'Pickle Name', 'Qty', 'Rate', 'Amount'],
      reportedTotalQty: '1,028 kg',
      reportedTotalSales: '₹3,80,290',
      entries: [
        {
          serialNo: '1',
          date: '02-01-25',
          month: 'Jan',
          productName: 'Avakaya Mango',
          quantity: 10,
          unit: 'kg',
          unitPrice: 360,
          customerName: 'Ramesh',
          confidence: 'High',
        },
        {
          productName: 'Gongura Pickle',
          quantity: 5,
          unit: 'kg',
          unitPrice: 400,
          totalAmount: 1950,
          customerName: 'Sita',
          confidence: 'Medium',
        },
      ],
    },
    'register.png',
    1700000000000
  );

  assert.equal(result.ok, true);
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].totalAmount, 3600);
  assert.equal(result.entries[1].totalAmount, 1950);
  assert.equal(result.entries[1].confidence, 'Medium');
  assert.equal(result.reportedTotalQty, '1,028 kg');
});

test('classifyNonJsonOcrResponse gives actionable guidance for warmup and forbidden HTML', () => {
  const warmupMsg = classifyNonJsonOcrResponse(
    '<!doctype html><html><head><title>Starting Server...</title></head></html>',
    200
  );
  assert.match(warmupMsg, /GEMINI_API_KEY|restarting/i);

  const forbiddenMsg = classifyNonJsonOcrResponse('<html><body>403 Forbidden</body></html>', 200);
  assert.match(forbiddenMsg, /Manufacturer or Admin/i);
});
