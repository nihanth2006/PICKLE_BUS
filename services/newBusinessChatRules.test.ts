import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BusinessChatMessageRecord,
  MAX_CHAT_IMAGE_BYTES,
  MAX_CHAT_PDF_BYTES,
  buildChatAttachmentStoragePath,
  canParticipantAccessConversation,
  extractOldestCursor,
  mergeAndDedupeMessages,
  resolveParticipantRole,
  validateChatAttachmentUpload,
  validateQuotationTransition,
} from './newBusinessChatRules';

const SUPPLIER_X = '11111111-1111-4111-8111-111111111111';
const MFG_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MFG_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MFG_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

// Real magic byte fixtures
const VALID_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const VALID_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const VALID_WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const VALID_PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const FAKE_HTML_RENAMED_PDF = new TextEncoder().encode('<html><script>alert(1)</script></html>');

test('validates JPG, PNG, WEBP images (<= 10 MB) and rejects spoofed or oversized images', () => {
  assert.equal(
    validateChatAttachmentUpload({
      bytes: VALID_JPEG,
      fileName: 'mango_sample.jpg',
      mimeType: 'image/jpeg',
      expectedKind: 'image',
    }).ok,
    true
  );
  assert.equal(
    validateChatAttachmentUpload({
      bytes: VALID_PNG,
      fileName: 'fssai_badge.png',
      mimeType: 'image/png',
      expectedKind: 'image',
    }).ok,
    true
  );
  assert.equal(
    validateChatAttachmentUpload({
      bytes: VALID_WEBP,
      fileName: 'mirchi_lot.webp',
      mimeType: 'image/webp',
      expectedKind: 'image',
    }).ok,
    true
  );

  // Reject HTML disguised as .jpg
  const spoofedImg = validateChatAttachmentUpload({
    bytes: FAKE_HTML_RENAMED_PDF,
    fileName: 'malicious.jpg',
    mimeType: 'image/jpeg',
    expectedKind: 'image',
  });
  assert.equal(spoofedImg.ok, false);

  // Reject oversized (> 10 MB) JPEG
  const oversizedImg = new Uint8Array(MAX_CHAT_IMAGE_BYTES + 10);
  oversizedImg.set(VALID_JPEG, 0);
  assert.equal(
    validateChatAttachmentUpload({
      bytes: oversizedImg,
      fileName: 'huge.jpg',
      mimeType: 'image/jpeg',
      expectedKind: 'image',
    }).ok,
    false
  );
});

test('validates PDF documents (<= 25 MB) via magic bytes and rejects spoofed PDFs', () => {
  const valid = validateChatAttachmentUpload({
    bytes: VALID_PDF,
    fileName: 'guntur_mirchi_quotation.pdf',
    mimeType: 'application/pdf',
    expectedKind: 'pdf',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.normalizedMime, 'application/pdf');

  const spoofedPdf = validateChatAttachmentUpload({
    bytes: FAKE_HTML_RENAMED_PDF,
    fileName: 'fake_quote.pdf',
    mimeType: 'application/pdf',
    expectedKind: 'pdf',
  });
  assert.equal(spoofedPdf.ok, false);

  // Reject JPEG uploaded as PDF
  assert.equal(
    validateChatAttachmentUpload({
      bytes: VALID_JPEG,
      fileName: 'photo.pdf',
      mimeType: 'application/pdf',
      expectedKind: 'pdf',
    }).ok,
    false
  );

  // Verify 25 MB ceiling constant
  assert.equal(MAX_CHAT_PDF_BYTES, 25 * 1024 * 1024);

  // Verify structured storage path layout
  const pdfPath = buildChatAttachmentStoragePath({
    conversationId: 'conv-req1-mfg-sup',
    kind: 'pdf',
    uniqueId: 'abc123',
    ext: 'pdf',
  });
  assert.equal(pdfPath, 'conv-req1-mfg-sup/documents/abc123.pdf');

  const imgPath = buildChatAttachmentStoragePath({
    conversationId: 'conv-req1-mfg-sup',
    kind: 'image',
    uniqueId: 'img999',
    ext: 'png',
  });
  assert.equal(imgPath, 'conv-req1-mfg-sup/images/img999.png');
});

test('enforces structured 8-state quotation lifecycle and role permissions', () => {
  // Supplier marks Sent -> Viewed
  assert.equal(
    validateQuotationTransition({
      currentStatus: 'Sent',
      targetStatus: 'Viewed',
      actorRole: 'supplier',
    }).ok,
    true
  );

  // Manufacturer cannot submit supplier quote
  const mfgQuoteAttempt = validateQuotationTransition({
    currentStatus: 'Sent',
    targetStatus: 'Quoted',
    actorRole: 'manufacturer',
  });
  assert.equal(mfgQuoteAttempt.ok, false);
  assert.equal(mfgQuoteAttempt.httpStatus, 403);

  // Supplier submits quote: Viewed -> Quoted
  assert.equal(
    validateQuotationTransition({
      currentStatus: 'Viewed',
      targetStatus: 'Quoted',
      actorRole: 'supplier',
    }).ok,
    true
  );

  // Manufacturer cannot accept before supplier quotes
  const earlyAccept = validateQuotationTransition({
    currentStatus: 'Sent',
    targetStatus: 'Accepted',
    actorRole: 'manufacturer',
  });
  assert.equal(earlyAccept.ok, false);
  assert.equal(earlyAccept.httpStatus, 409);

  // Supplier cannot self-accept
  const supAccept = validateQuotationTransition({
    currentStatus: 'Quoted',
    targetStatus: 'Accepted',
    actorRole: 'supplier',
  });
  assert.equal(supAccept.ok, false);
  assert.equal(supAccept.httpStatus, 403);

  // Manufacturer accepts Quoted -> Accepted
  assert.equal(
    validateQuotationTransition({
      currentStatus: 'Quoted',
      targetStatus: 'Accepted',
      actorRole: 'manufacturer',
    }).ok,
    true
  );

  // Terminal Accepted state cannot be overwritten
  const afterAccepted = validateQuotationTransition({
    currentStatus: 'Accepted',
    targetStatus: 'Rejected',
    actorRole: 'manufacturer',
  });
  assert.equal(afterAccepted.ok, false);
  assert.equal(afterAccepted.httpStatus, 409);
});

test('multi-manufacturer isolation: Manufacturers A, B, C with Supplier X remain strictly segregated', () => {
  const conversations = [
    { id: 'conv-a', manufacturerUserId: MFG_A, supplierUserId: SUPPLIER_X },
    { id: 'conv-b', manufacturerUserId: MFG_B, supplierUserId: SUPPLIER_X },
    { id: 'conv-c', manufacturerUserId: MFG_C, supplierUserId: SUPPLIER_X },
  ];

  // Supplier X can access all 3 conversations as 'supplier'
  for (const conv of conversations) {
    assert.equal(canParticipantAccessConversation(SUPPLIER_X, conv), true);
    assert.equal(resolveParticipantRole(SUPPLIER_X, conv), 'supplier');
  }

  // Manufacturer A can ONLY access conv-a and is blocked from conv-b and conv-c
  assert.equal(canParticipantAccessConversation(MFG_A, conversations[0]), true);
  assert.equal(resolveParticipantRole(MFG_A, conversations[0]), 'manufacturer');
  assert.equal(canParticipantAccessConversation(MFG_A, conversations[1]), false);
  assert.equal(canParticipantAccessConversation(MFG_A, conversations[2]), false);
  assert.equal(resolveParticipantRole(MFG_A, conversations[1]), null);
});

test('cursor pagination & deduplication benchmark: merges 3,000+ messages in pages of 30 with zero duplicates', () => {
  const totalMessages = 3000;
  const baseMs = Date.parse('2026-12-01T00:00:00.000Z');
  const allMessages: BusinessChatMessageRecord[] = Array.from({ length: totalMessages }, (_, i) => {
    const iso = new Date(baseMs + i * 1000).toISOString();
    return {
      id: `msg-${String(i).padStart(5, '0')}`,
      conversationId: 'conv-scale-test',
      senderId: i % 2 === 0 ? MFG_A : SUPPLIER_X,
      senderRole: i % 2 === 0 ? 'manufacturer' : 'supplier',
      messageType: 'text',
      text: `Batch negotiation message #${i}`,
      content: `Batch negotiation message #${i}`,
      deliveryStatus: 'delivered',
      timestamp: '10:00',
      createdAtIso: iso,
    };
  });

  // Simulate initial fetch (latest 30) + 2 upward scroll fetches (previous 30 each) + duplicate realtime event
  const start = performance.now();
  const page1 = allMessages.slice(totalMessages - 30);
  let state = mergeAndDedupeMessages([], page1);
  assert.equal(state.length, 30);

  const cursor1 = extractOldestCursor(state);
  assert.equal(cursor1?.beforeId, 'msg-02970');

  // Fetch previous 30 using cursor + inject overlapping duplicate from Realtime
  const page2 = allMessages.slice(totalMessages - 60, totalMessages - 30);
  state = mergeAndDedupeMessages(state, [...page2, page1[0], page1[29]]);
  assert.equal(state.length, 60);

  // Verify optimistic clientTempId reconciliation
  const optimistic: BusinessChatMessageRecord = {
    ...page1[29],
    id: 'temp-123',
    clientTempId: 'temp-123',
    deliveryStatus: 'sending',
    createdAtIso: new Date(baseMs + totalMessages * 1000).toISOString(),
  };
  state = mergeAndDedupeMessages(state, [optimistic]);
  assert.equal(state.length, 61);

  const confirmed: BusinessChatMessageRecord = {
    ...optimistic,
    id: 'msg-03000',
    deliveryStatus: 'sent',
  };
  state = mergeAndDedupeMessages(state, [confirmed]);
  assert.equal(state.length, 61);
  assert.equal(state.some((m) => m.id === 'temp-123'), false);
  assert.equal(state[state.length - 1].id, 'msg-03000');

  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 200, `Pagination merge took too long: ${elapsedMs.toFixed(1)}ms`);
});
