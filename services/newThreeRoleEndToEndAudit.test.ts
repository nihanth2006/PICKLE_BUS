import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculateAuthoritativeOrderTotals,
  groupCheckoutItemsByManufacturer,
  validateOrderStatusTransition,
} from './newCustomerOrderRules';
import {
  applyFifoAllocationPlan,
  isBatchEligibleForFifo,
  planFifoBatchAllocation,
  restoreFifoAllocationsOnCancel,
  type PreservationBatchRecord,
} from './newFifoBatchAllocationRules';
import {
  canParticipantAccessConversation,
  validateChatAttachmentUpload,
  validateQuotationTransition,
} from './newBusinessChatRules';
import {
  canActorViewDelivery,
  validateDeliveryTransition,
} from './newDeliveryTrackingRules';

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function stripSqlComments(sql: string): string {
  return sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
}

// ============================================================================
// 1. EDGE FUNCTION AVAILABILITY GUARD CONTRACT
// ============================================================================
test('Audit 1: isEdgeFunctionUnavailable only matches network/404/502/503 and NEVER bypasses 400/401/403/409', () => {
  const src = readProjectFile('services/newSupabaseEdgeClient.ts');
  assert.ok(src.includes('export function isEdgeFunctionUnavailable'));
  assert.ok(src.includes('res.status === 404 || res.status === 0 || res.status === 502 || res.status === 503'));
  assert.ok(src.includes("msg.includes('failed to send a request to the edge function')"));
  assert.ok(src.includes("msg.includes('functionsfetcherror')"));
  // Must explicitly avoid matching 401/403/400/409 status codes
  assert.equal(/res\.status\s*===\s*(400|401|403|409)/.test(src), false);
});

// ============================================================================
// 2. CUSTOMER ROLE END-TO-END WORKFLOW & FALLBACK VERIFICATION
// ============================================================================
test('Audit 2 (Customer): authoritative order math, multi-manufacturer split, and role-scoped status transitions', () => {
  const totals = calculateAuthoritativeOrderTotals({
    items: [
      {
        productId: 'p-avakaya',
        name: 'Andhra Avakaya',
        maker: 'Maker A',
        sizeLabel: '500 g',
        unitPrice: 320,
        quantity: 2,
        manufacturerId: 'mfg-a',
      },
      {
        productId: 'p-gongura',
        name: 'Guntur Gongura',
        maker: 'Maker B',
        sizeLabel: '1 kg',
        unitPrice: 480,
        quantity: 1,
        manufacturerId: 'mfg-b',
      },
    ],
    promoCode: 'PICKLE10',
    deliveryCharge: 60,
    taxRate: 0.05,
  });

  assert.equal(totals.subtotal, 1120);
  assert.equal(totals.discount, 112);
  assert.equal(totals.tax, 50);
  assert.equal(totals.total, 1118);
  assert.equal(totals.totalWeightGrams, 2000);

  const buckets = groupCheckoutItemsByManufacturer(totals, 'mfg-fallback');
  assert.equal(buckets.length, 2);
  const bucketTotalSum = buckets.reduce((sum, b) => sum + b.total, 0);
  assert.equal(bucketTotalSum, totals.total);

  // Customer can cancel NEW_ORDER / CONFIRMED, never PREPARING or DISPATCHED
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'NEW_ORDER', toStatus: 'CANCELLED', actorRole: 'customer' }).allowed,
    true
  );
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'PREPARING', toStatus: 'CANCELLED', actorRole: 'customer' }).allowed,
    false
  );
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'DISPATCHED', toStatus: 'DELIVERED', actorRole: 'customer' }).allowed,
    false
  );

  // Manufacturer DELIVERED requires explicit deliveryConfirmationSource
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'OUT_FOR_DELIVERY', toStatus: 'DELIVERED', actorRole: 'manufacturer' })
      .allowed,
    false
  );
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'OUT_FOR_DELIVERY',
      toStatus: 'DELIVERED',
      actorRole: 'manufacturer',
      deliveryConfirmationSource: 'COURIER_CONFIRMED',
    }).allowed,
    true
  );
});

test('Audit 3 (Customer): Order, Return, and Notify-Me services have RLS fallbacks and checkout/complaints have zero hardcoded demo identity', () => {
  const orderSvc = readProjectFile('services/newCustomerOrderService.ts');
  assert.ok(orderSvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(orderSvc.includes("from('customer_orders')"));
  assert.ok(orderSvc.includes("from('notifications')"));

  const returnSvc = readProjectFile('services/newReturnTicketService.ts');
  assert.ok(returnSvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(returnSvc.includes("from('customer_returns')"));
  assert.ok(returnSvc.includes("from('customer_orders')"));

  const oosSvc = readProjectFile('services/newOutOfStockService.ts');
  assert.ok(oosSvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(oosSvc.includes("from('new_customer_stock_notifications')"));
  assert.ok(oosSvc.includes("from('customer_products')"));

  const checkoutSrc = readProjectFile('app/customer/checkout.tsx');
  assert.equal(checkoutSrc.includes('Ananya Reddy'), false);
  assert.equal(checkoutSrc.includes('+91 98765 43210'), false);

  const complaintsSrc = readProjectFile('app/customer/complaints.tsx');
  assert.equal(complaintsSrc.includes('PP-C-271184'), false);
});

// ============================================================================
// 3. MANUFACTURER ROLE (APPROVED MODULES ONLY)
// ============================================================================
test('Audit 4 (Manufacturer): strict oldest-first FIFO allocation, unreleased batch blocking, and cancellation stock restoration', () => {
  const baseBatch: Omit<PreservationBatchRecord, 'id' | 'batchCode' | 'batchSequence' | 'preservationStartDate' | 'fifoStatus' | 'actualReleaseDate' | 'availableQuantityKg'> = {
    manufacturerId: 'mfg-1',
    productionBatchId: 'PB-1',
    productId: 'prod-avakaya',
    productName: 'Andhra Avakaya',
    recipeVersion: 'v1',
    storageLocation: 'Rack A',
    processDetails: 'Sun-cured',
    remarks: '',
    expectedReleaseDate: '2026-12-10',
    releasedAt: '2026-12-10T00:00:00Z',
    preservationDurationDays: 14,
    originalQuantityKg: 20,
    allocatedQuantityKg: 0,
    unitLabel: 'kg',
    maturationStatus: 'Completed',
    holdOrCancelReason: '',
    createdAt: '2026-11-26T00:00:00Z',
    updatedAt: '2026-12-10T00:00:00Z',
  };

  const unreleased: PreservationBatchRecord = {
    ...baseBatch,
    id: 'b-unreleased',
    batchCode: 'AVK-20261101-001',
    batchSequence: 1,
    preservationStartDate: '2026-11-01',
    fifoStatus: 'PRESERVING',
    actualReleaseDate: null,
    availableQuantityKg: 20,
  };
  const olderReleased: PreservationBatchRecord = {
    ...baseBatch,
    id: 'b-older',
    batchCode: 'AVK-20261115-001',
    batchSequence: 2,
    preservationStartDate: '2026-11-15',
    fifoStatus: 'RELEASED',
    actualReleaseDate: '2026-11-29',
    availableQuantityKg: 6,
  };
  const newerReleased: PreservationBatchRecord = {
    ...baseBatch,
    id: 'b-newer',
    batchCode: 'AVK-20261125-001',
    batchSequence: 3,
    preservationStartDate: '2026-11-25',
    fifoStatus: 'RELEASED',
    actualReleaseDate: '2026-12-09',
    availableQuantityKg: 10,
  };

  assert.equal(isBatchEligibleForFifo(unreleased), false);
  assert.equal(isBatchEligibleForFifo(olderReleased), true);

  const plan = planFifoBatchAllocation(
    [newerReleased, unreleased, olderReleased],
    [{ productId: 'prod-avakaya', productName: 'Andhra Avakaya', requestedKg: 9 }],
    { requireTrackedBatches: true }
  );
  assert.equal(plan.ok, true);
  if (plan.ok) {
    assert.equal(plan.allocations.length, 2);
    assert.equal(plan.allocations[0].batchCode, 'AVK-20261115-001');
    assert.equal(plan.allocations[0].allocatedQuantityKg, 6);
    assert.equal(plan.allocations[0].nextFifoStatus, 'EXHAUSTED');
    assert.equal(plan.allocations[1].batchCode, 'AVK-20261125-001');
    assert.equal(plan.allocations[1].allocatedQuantityKg, 3);
    assert.equal(plan.allocations[1].remainingAvailableKg, 7);

    const applied = applyFifoAllocationPlan({
      batches: [unreleased, olderReleased, newerReleased],
      plan,
      orderId: 'ord-101',
      orderNumber: 'PP-101',
    });

    const restored = restoreFifoAllocationsOnCancel({
      batches: applied.updatedBatches,
      allocations: applied.allocationRecords,
      orderId: 'ord-101',
    });
    assert.equal(restored.restoredCount, 2);
    const restoredOlder = restored.updatedBatches.find((b) => b.id === 'b-older');
    assert.equal(restoredOlder?.availableQuantityKg, 6);
    assert.equal(restoredOlder?.fifoStatus, 'RELEASED');
  }
});

test('Audit 5 (Manufacturer): Preservation & BI services have RLS fallbacks, complaints links to approved preservation route, and removed modules stay removed', () => {
  const fifoSvc = readProjectFile('services/newFifoBatchAllocationService.ts');
  assert.ok(fifoSvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(fifoSvc.includes("from('new_preservation_records')"));
  assert.ok(fifoSvc.includes("from('new_batch_allocations')"));

  const biSvc = readProjectFile('services/newBiAnalyticsService.ts');
  assert.ok(biSvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(biSvc.includes('supabase-rls'));

  const mfgComplaints = readProjectFile('app/manufacturer/complaints.tsx');
  assert.equal(mfgComplaints.includes('/manufacturer/batch/'), false);
  assert.ok(mfgComplaints.includes('/manufacturer/preservation'));

  // Confirm removed manufacturer tabs were NOT restored
  const mfgTabsLayout = readProjectFile('app/manufacturer/(tabs)/_layout.tsx');
  assert.equal(mfgTabsLayout.includes('procurement'), false);
  assert.equal(mfgTabsLayout.includes('purchasing'), false);
  assert.equal(mfgTabsLayout.includes('inventory'), false);
});

// ============================================================================
// 4. SUPPLIER & CROSS-ROLE INTEGRATIONS (HUB, CHAT, OPEN REQUESTS, DELIVERIES)
// ============================================================================
test('Audit 6 (Supplier Hub): Edge Function schema aligns 100% with new_supplier_hub_migration.sql', () => {
  const hubFn = readProjectFile('supabase/functions/new-supplier-hub/index.ts');
  const hubSql = readProjectFile('supabase/new_supplier_hub_migration.sql');

  const requiredColumns = [
    'address',
    'postal_code',
    'ingredient_category',
    'total_quantity_kg',
    'sold_quantity_kg',
    'custom_quality_specs',
    'available_from_date',
    'godown_name',
    'godown_address',
    'image_urls',
    'stock_status',
  ];
  for (const col of requiredColumns) {
    assert.ok(hubSql.includes(col), `SQL missing ${col}`);
    assert.ok(hubFn.includes(col), `Edge Function missing ${col}`);
  }

  // Must NOT use legacy drifted column names
  assert.equal(hubFn.includes('street_address'), false);
  assert.equal(hubFn.includes('photo_urls'), false);
  assert.equal(hubFn.includes('available_stock_kg'), false);
  assert.equal(hubFn.includes('category_name'), false);
  // Notifications schema uses body + unread (not message + is_read)
  assert.ok(hubFn.includes('body:'));
  assert.ok(hubFn.includes('unread: true'));
});

test('Audit 7 (Business Chat & Open Requests): magic-byte validation, participant isolation, quotation rules, and live DB error propagation', () => {
  // Reject HTML disguised as PDF
  const fakePdf = new TextEncoder().encode('<html><script>alert(1)</script></html>');
  const fakeRes = validateChatAttachmentUpload({
    bytes: fakePdf,
    fileName: 'quote.pdf',
    mimeType: 'application/pdf',
    expectedKind: 'pdf',
  });
  assert.equal(fakeRes.ok, false);

  // Accept valid PDF header
  const realPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const pdfRes = validateChatAttachmentUpload({
    bytes: realPdf,
    fileName: 'quote.pdf',
    mimeType: 'application/pdf',
    expectedKind: 'pdf',
  });
  assert.equal(pdfRes.ok, true);

  // Participant isolation
  const conv = { manufacturerUserId: 'u-mfg', supplierUserId: 'u-sup' };
  assert.equal(canParticipantAccessConversation('u-mfg', conv), true);
  assert.equal(canParticipantAccessConversation('u-sup', conv), true);
  assert.equal(canParticipantAccessConversation('u-intruder', conv), false);

  // Quotation transitions
  assert.equal(
    validateQuotationTransition({ currentStatus: 'Sent', targetStatus: 'Accepted', actorRole: 'manufacturer' }).ok,
    false
  );
  assert.equal(
    validateQuotationTransition({ currentStatus: 'Quoted', targetStatus: 'Accepted', actorRole: 'supplier' }).ok,
    false
  );
  assert.equal(
    validateQuotationTransition({ currentStatus: 'Quoted', targetStatus: 'Accepted', actorRole: 'manufacturer' }).ok,
    true
  );

  // Direct RLS fallbacks in Business Chat service
  const chatSvc = readProjectFile('services/newBusinessChatService.ts');
  assert.ok(chatSvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(chatSvc.includes("from('new_business_conversations')"));
  assert.ok(chatSvc.includes("from('new_business_messages')"));
  assert.ok(chatSvc.includes("from('new_business_chat_quotations')"));
  assert.ok(chatSvc.includes('validateChatAttachmentUpload'));

  // Open Request service must propagate Supabase errors and not inject req-demo into live DB results
  const openReqSvc = readProjectFile('services/newOpenRequestService.ts');
  assert.ok(openReqSvc.includes('if (error)'));
  assert.ok(openReqSvc.includes('return { ok: false'));
  assert.equal(openReqSvc.includes('...DEMO_OPEN_REQUESTS'), false);
});

test('Audit 8 (Delivery Tracking): enforces supplier-only sequential 5-stage updates and direct RLS fallback', () => {
  // Manufacturer cannot advance delivery
  const mfgAttempt = validateDeliveryTransition({
    currentStatus: 'ORDER_CONFIRMED',
    targetStatus: 'PREPARING',
    actorRole: 'manufacturer',
    actorUserId: 'u-mfg',
    supplierUserId: 'u-sup',
    manufacturerUserId: 'u-mfg',
  });
  assert.equal(mfgAttempt.ok, false);
  assert.equal(mfgAttempt.httpStatus, 403);

  // Supplier cannot skip from ORDER_CONFIRMED to IN_TRANSIT
  const skipAttempt = validateDeliveryTransition({
    currentStatus: 'ORDER_CONFIRMED',
    targetStatus: 'IN_TRANSIT',
    actorRole: 'supplier',
    actorUserId: 'u-sup',
    supplierUserId: 'u-sup',
    manufacturerUserId: 'u-mfg',
  });
  assert.equal(skipAttempt.ok, false);
  assert.equal(skipAttempt.httpStatus, 409);

  // Valid sequential step succeeds
  const validStep = validateDeliveryTransition({
    currentStatus: 'ORDER_CONFIRMED',
    targetStatus: 'PREPARING',
    actorRole: 'supplier',
    actorUserId: 'u-sup',
    supplierUserId: 'u-sup',
    manufacturerUserId: 'u-mfg',
  });
  assert.equal(validStep.ok, true);
  assert.equal(validStep.nextStatus, 'PREPARING');

  // Terminal DELIVERED is locked
  const terminalAttempt = validateDeliveryTransition({
    currentStatus: 'DELIVERED',
    actorRole: 'supplier',
    actorUserId: 'u-sup',
    supplierUserId: 'u-sup',
    manufacturerUserId: 'u-mfg',
  });
  assert.equal(terminalAttempt.ok, false);
  assert.equal(terminalAttempt.httpStatus, 409);

  // Non-participant cannot view delivery
  assert.equal(
    canActorViewDelivery({ actorUserId: 'u-stranger', supplierUserId: 'u-sup', manufacturerUserId: 'u-mfg' }),
    false
  );

  const deliverySvc = readProjectFile('services/newDeliveryTrackingService.ts');
  assert.ok(deliverySvc.includes('isEdgeFunctionUnavailable'));
  assert.ok(deliverySvc.includes("from('new_delivery_shipments')"));
  assert.ok(deliverySvc.includes("from('new_delivery_status_history')"));
});

// ============================================================================
// 5. DATABASE SECURITY HARDENING & SECRET ISOLATION
// ============================================================================
test('Audit 9 (Security SQL): new_three_role_security_and_grants_fix.sql fixes legacy Business Chat policies and revokes dangerous grants safely', () => {
  const sqlPath = path.join(ROOT, 'supabase/new_three_role_security_and_grants_fix.sql');
  assert.equal(fs.existsSync(sqlPath), true);
  const raw = fs.readFileSync(sqlPath, 'utf8');
  const execSql = stripSqlComments(raw);

  // Fixes exact legacy policy names missed by Phase 4B typo
  assert.ok(execSql.includes('"Enable all on new_business_conversations"'));
  assert.ok(execSql.includes('"Enable all on new_business_messages"'));
  assert.ok(execSql.includes('new_business_chat_quotations'));
  assert.ok(execSql.includes('new_delivery_shipments'));
  assert.ok(execSql.includes('new_delivery_status_history'));

  // Revokes dangerous privileges from anon & authenticated and hardens default privileges
  assert.ok(/REVOKE\s+TRUNCATE,\s*TRIGGER,\s*REFERENCES/i.test(execSql));
  assert.ok(/ALTER\s+DEFAULT\s+PRIVILEGES\s+IN\s+SCHEMA\s+public/i.test(execSql));

  // Strictly non-destructive
  assert.equal(/\bDROP\s+TABLE\b/i.test(execSql), false);
  assert.equal(/\bTRUNCATE\s+TABLE\b/i.test(execSql), false);
  assert.equal(/\bDELETE\s+FROM\b/i.test(execSql), false);

  // Never touches Supabase-managed schemas
  assert.equal(/\b(ALTER|DROP|GRANT|REVOKE)[^\n;]*\b(storage|extensions|graphql|realtime)\./i.test(execSql), false);
});

test('Audit 10 (Secrets & Payments): zero private secrets in frontend code and all 9 Razorpay Edge Functions intact', () => {
  const razorpayFunctions = [
    'create-payment-order',
    'verify-payment',
    'check-payment-status',
    'get-b2b-payment-data',
    'create-b2b-payment-request',
    'get-b2b-checkout-config',
    'verify-b2b-payment',
    'cancel-b2b-payment-request',
    'mark-b2b-payment-failed',
  ];
  for (const fn of razorpayFunctions) {
    const fnFile = path.join(ROOT, 'supabase/functions', fn, 'index.ts');
    assert.equal(fs.existsSync(fnFile), true, `Missing Razorpay Edge Function ${fn}`);
  }

  const verifyPaymentSrc = readProjectFile('supabase/functions/verify-payment/index.ts');
  assert.ok(verifyPaymentSrc.includes('verifyRazorpaySignature'));

  const createPaymentSrc = readProjectFile('supabase/functions/create-payment-order/index.ts');
  assert.ok(createPaymentSrc.includes('* 100'));

  // Confirm no frontend source file references private server secrets
  const dirsToScan = ['app', 'components', 'services', 'lib'];
  const secretRegex = /\b(RAZORPAY_KEY_SECRET|SUPABASE_SERVICE_ROLE_KEY)\b/;
  const stack = dirsToScan.map((d) => path.join(ROOT, d)).filter((p) => fs.existsSync(p));
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (
        /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
        !entry.name.endsWith('.test.ts') &&
        entry.name !== 'newRazorpayHelpers.ts'
      ) {
        const content = fs.readFileSync(full, 'utf8');
        assert.equal(secretRegex.test(content), false, `Forbidden server secret reference in ${full}`);
        // Ensure server-only Node crypto helper is never imported into client UI code
        if (full.includes(`${path.sep}app${path.sep}`) || full.includes(`${path.sep}components${path.sep}`)) {
          assert.equal(
            content.includes('newRazorpayHelpers'),
            false,
            `Server-only newRazorpayHelpers imported in frontend UI file ${full}`
          );
        }
      }
    }
  }
});
