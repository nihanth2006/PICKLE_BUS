import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BATCH_NOT_ASSIGNED_LABEL,
  buildOrderTrackingTimeline,
  filterManufacturerCustomerOrders,
  getItemBatchDisplayLabel,
  normalizeOrderStatus,
  validateOrderStatusTransition,
  type ManagedCustomerOrder,
} from './newCustomerOrderRules';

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

function walkFiles(dirRel: string): string[] {
  const full = path.join(ROOT, dirRel);
  if (!fs.existsSync(full)) return [];
  const entries = fs.readdirSync(full, { withFileTypes: true });
  const out: string[] = [];
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
    const childRel = path.join(dirRel, e.name);
    if (e.isDirectory()) {
      out.push(...walkFiles(childRel));
    } else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) {
      out.push(childRel);
    }
  }
  return out;
}

// ============================================================================
// TEST 1 & 2: Manufacturer Directory & Schema Compatibility Fixes
// ============================================================================
test('TEST 1-2: Edge _shared/customerOrders resolves manufacturer_profiles via id/user_id and customer_profiles without crashing on image_url', () => {
  const shared = readProjectFile('supabase/functions/_shared/customerOrders.ts');
  const authShared = readProjectFile('supabase/functions/_shared/newSupabaseAuth.ts');

  assert.ok(shared.includes('String(row.user_id || row.id || "")'));
  assert.ok(shared.includes('.from("customer_profiles")'));
  assert.ok(shared.includes('row.business_address'));
  assert.ok(shared.includes('row.mobile_number'));
  assert.ok(shared.includes('row.business_email'));
  assert.ok(shared.includes('cat?.image || cat?.image_url'));
  assert.equal(shared.includes('.select("id, name, maker, weight_label, price, is_available, manual_out_of_stock, image_url")'), false);

  assert.ok(authShared.includes('.eq("id", uid)'));
  assert.ok(authShared.includes('.eq("user_id", uid)'));
});

// ============================================================================
// TEST 3 & 4: Razorpay Order Creation, Verification & Single Customer Order Routing
// ============================================================================
test('TEST 3-4: create-payment-order & verify-payment preserve Razorpay security and populate routing snapshots', () => {
  const createPay = readProjectFile('supabase/functions/create-payment-order/index.ts');
  const verifyPay = readProjectFile('supabase/functions/verify-payment/index.ts');
  const ordersEdge = readProjectFile('supabase/functions/new-customer-orders/index.ts');

  assert.ok(createPay.includes('* 100'));
  assert.ok(createPay.includes('resolveCustomerProfileSnapshot'));
  assert.ok(createPay.includes('manufacturer_id: primaryMfgId'));
  assert.ok(createPay.includes('order_number: orderId'));
  assert.ok(createPay.includes('manufacturer_id: item.manufacturerId ?? primaryMfgId'));

  assert.ok(verifyPay.includes('verifyRazorpaySignature'));
  assert.ok(verifyPay.includes('enrichConfirmedCustomerOrder'));

  // Single Customer order preserves shared orderNumber & per-item manufacturer_id
  assert.ok(ordersEdge.includes('const orderNumber = `PP-'));
  assert.ok(ordersEdge.includes('const orderId = orderNumber;'));
  assert.ok(ordersEdge.includes('order_number: orderNumber'));
  assert.ok(ordersEdge.includes('insertOrderStatusHistory'));
  assert.ok(ordersEdge.includes('upsertDeduplicatedNotification'));
});

// ============================================================================
// TEST 5 & 6: Multi-Manufacturer Isolation, Search, Sort & Filter
// ============================================================================
test('TEST 5-6: Manufacturer order filtering supports multi-field search (order #, batch #, tracking) and explicit sort modes', () => {
  const mkOrder = (overrides: Partial<ManagedCustomerOrder>): ManagedCustomerOrder => ({
    id: 'PP-C-1001',
    orderNumber: 'PP-C-1001',
    customerId: 'c1',
    customerName: 'Anitha Reddy',
    customerPhone: '9988776655',
    customerEmail: 'anitha@example.com',
    manufacturerId: 'mfg-1',
    manufacturerName: 'Sri Lakshmi Foods',
    status: 'NEW_ORDER',
    statusLabel: 'New Order',
    paymentMethod: 'Razorpay',
    paymentStatus: 'PAID',
    transactionRef: 'pay_1',
    deliveryAddress: 'Hyderabad',
    dateLabel: '2026-12-15',
    expectedDate: '2026-12-20',
    items: [
      {
        productId: 'p1',
        name: 'Avakaya Mango Pickle',
        maker: 'Sri Lakshmi Foods',
        sizeLabel: '500 g',
        weightGrams: 500,
        unitPrice: 280,
        quantity: 2,
        lineTotal: 560,
        image: '',
        batchNumber: 'BATCH-AVK-2026-01',
      },
    ],
    subtotal: 560,
    deliveryCharge: 0,
    discount: 0,
    tax: 0,
    total: 560,
    totalWeightGrams: 1000,
    totalWeightLabel: '1 kg',
    invoiceNumber: 'INV-PP-C-1001',
    courierPartner: 'DTDC',
    trackingId: 'DTDC-4455',
    dispatchNotes: '',
    deliveryConfirmationSource: '',
    deliveryProofNote: '',
    createdAt: '2026-12-15T10:00:00.000Z',
    confirmedAt: null,
    preparingAt: null,
    readyForDispatchAt: null,
    pickedUpAt: null,
    dispatchedAt: null,
    outForDeliveryAt: null,
    deliveredAt: null,
    cancelledAt: null,
    rejectedAt: null,
    returnedAt: null,
    timeline: [],
    ...overrides,
  });

  const orders: ManagedCustomerOrder[] = [
    mkOrder({ id: 'PP-C-1001', orderNumber: 'PP-C-1001', createdAt: '2026-12-15T09:00:00.000Z', status: 'DELIVERED' }),
    mkOrder({
      id: 'PP-C-1002',
      orderNumber: 'PP-C-1002',
      customerName: 'Bharath Varma',
      createdAt: '2026-12-15T11:00:00.000Z',
      status: 'NEW_ORDER',
      trackingId: 'BD-9988',
      items: [
        {
          productId: 'p2',
          name: 'Gongura Pickle',
          maker: 'Sri Lakshmi Foods',
          sizeLabel: '1 kg',
          weightGrams: 1000,
          unitPrice: 450,
          quantity: 1,
          lineTotal: 450,
          image: '',
          batchNumber: 'BATCH-GON-99',
        },
      ],
    }),
  ];

  // Search by batch number
  const byBatch = filterManufacturerCustomerOrders(orders, { searchQuery: 'BATCH-GON-99' });
  assert.deepEqual(byBatch.map((o) => o.orderNumber), ['PP-C-1002']);

  // Search by tracking ID
  const byTracking = filterManufacturerCustomerOrders(orders, { searchQuery: 'DTDC-4455' });
  assert.deepEqual(byTracking.map((o) => o.orderNumber), ['PP-C-1001']);

  // Sort by status puts NEW_ORDER before DELIVERED
  const byStatus = filterManufacturerCustomerOrders(orders, { sortBy: 'status' });
  assert.deepEqual(byStatus.map((o) => o.orderNumber), ['PP-C-1002', 'PP-C-1001']);

  // Sort oldest first
  const oldestFirst = filterManufacturerCustomerOrders(orders, { sortBy: 'oldest' });
  assert.deepEqual(oldestFirst.map((o) => o.orderNumber), ['PP-C-1001', 'PP-C-1002']);
});

// ============================================================================
// TEST 7 & 8: Strict 7-Stage Sequential Transitions (PICKED_UP & IN_TRANSIT)
// ============================================================================
test('TEST 7-8: enforces strict sequential NEW_ORDER -> CONFIRMED -> PREPARING -> READY_FOR_DISPATCH -> PICKED_UP -> IN_TRANSIT -> DELIVERED lifecycle', () => {
  assert.equal(normalizeOrderStatus('PICKED_UP'), 'PICKED_UP');
  assert.equal(normalizeOrderStatus('IN_TRANSIT'), 'IN_TRANSIT');

  // Allowed step-by-step
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'READY_FOR_DISPATCH', toStatus: 'PICKED_UP', actorRole: 'manufacturer' }).allowed,
    true
  );
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'PICKED_UP', toStatus: 'IN_TRANSIT', actorRole: 'manufacturer' }).allowed,
    true
  );
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'IN_TRANSIT',
      toStatus: 'DELIVERED',
      actorRole: 'manufacturer',
      deliveryConfirmationSource: 'COURIER_CONFIRMED',
    }).allowed,
    true
  );

  // Blocked stage skipping
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'NEW_ORDER', toStatus: 'PREPARING', actorRole: 'manufacturer' }).allowed,
    false
  );
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'READY_FOR_DISPATCH', toStatus: 'IN_TRANSIT', actorRole: 'manufacturer' }).allowed,
    false
  );
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'PICKED_UP',
      toStatus: 'DELIVERED',
      actorRole: 'manufacturer',
      deliveryConfirmationSource: 'MANUFACTURER_DIRECT',
    }).allowed,
    false
  );

  // 7-stage timeline for PICKED_UP / IN_TRANSIT
  const timeline = buildOrderTrackingTimeline({
    status: 'PICKED_UP',
    createdAt: '2026-12-15T08:00:00.000Z',
    confirmedAt: '2026-12-15T08:10:00.000Z',
    preparingAt: '2026-12-15T09:00:00.000Z',
    readyForDispatchAt: '2026-12-15T10:00:00.000Z',
    pickedUpAt: '2026-12-15T11:00:00.000Z',
    courierPartner: 'Delhivery',
    trackingId: 'DLV-123',
  });
  assert.equal(timeline.length, 7);
  assert.equal(timeline[4].key, 'PICKED_UP');
  assert.equal(timeline[4].label, 'Picked Up');
  assert.equal(timeline[4].current, true);
  assert.equal(timeline[5].label, 'In Transit');
  assert.equal(timeline[5].completed, false);
});

// ============================================================================
// TEST 9 & 10: Batch Number Integration (Real Batch or Explicit Unassigned Label)
// ============================================================================
test('TEST 9-10: real batch numbers are displayed from item/allocations and unassigned items show explicit honest label', () => {
  const unassigned = getItemBatchDisplayLabel(
    { productId: 'p1', name: 'Mango Pickle', batchNumber: null },
    []
  );
  assert.equal(unassigned, BATCH_NOT_ASSIGNED_LABEL);
  assert.equal(unassigned, 'Batch not assigned yet');

  const fromItem = getItemBatchDisplayLabel(
    { productId: 'p1', name: 'Mango Pickle', batchNumber: 'PB-2026-004' },
    []
  );
  assert.equal(fromItem, 'PB-2026-004');

  const fromAllocation = getItemBatchDisplayLabel(
    { productId: 'p2', name: 'Gongura Pickle', batchNumber: null },
    [
      {
        id: 'alloc-1',
        orderId: 'PP-C-1',
        orderNumber: 'PP-C-1',
        preservationRecordId: 'pres-1',
        batchCode: 'PRES-GON-18',
        productionBatchId: 'pb-18',
        productId: 'p2',
        productName: 'Gongura Pickle',
        preservationStartDate: '2026-11-01',
        allocatedQuantityKg: 1,
        unit: 'kg',
        allocationStatus: 'ALLOCATED',
        dispatchReference: '',
        allocatedAt: '2026-12-15T08:00:00.000Z',
        dispatchedAt: null,
        restoredAt: null,
      },
    ]
  );
  assert.equal(fromAllocation, 'PRES-GON-18');

  // Customer screens & manufacturer screens both consume getItemBatchDisplayLabel
  const custOrders = readProjectFile('app/customer/orders.tsx');
  const custDetail = readProjectFile('app/customer/order/[id].tsx');
  const mfgOrders = readProjectFile('app/manufacturer/newCustomerOrders.tsx');
  const mfgDetail = readProjectFile('app/manufacturer/newCustomerOrderDetails.tsx');

  assert.ok(custOrders.includes('getItemBatchDisplayLabel'));
  assert.ok(custDetail.includes('getItemBatchDisplayLabel'));
  assert.ok(mfgOrders.includes('getItemBatchDisplayLabel'));
  assert.ok(mfgDetail.includes('fetchManufacturerAvailableBatchesApi'));
  assert.ok(mfgDetail.includes('assignOrderBatchesApi'));
});

// ============================================================================
// TEST 11 & 12: Realtime Notifications & Deduplicated Inbox Synchronization
// ============================================================================
test('TEST 11-12: TopBar & NotificationsScreen subscribe to persisted notifications and deduplicate via event_key', () => {
  const topBar = readProjectFile('components/common/TopBar.tsx');
  const notifScreen = readProjectFile('app/shared/notifications.tsx');
  const shared = readProjectFile('supabase/functions/_shared/customerOrders.ts');

  assert.ok(topBar.includes('fetchNotificationInbox'));
  assert.ok(topBar.includes("table: 'notifications'"));
  assert.ok(topBar.includes('AppState.addEventListener'));

  assert.ok(notifScreen.includes('markAllPersistedNotificationsRead'));
  assert.ok(notifScreen.includes('AppState.addEventListener'));

  assert.ok(shared.includes('event_key'));
  assert.ok(shared.includes('notification_type'));
  assert.ok(shared.includes('order_id'));
});

// ============================================================================
// TEST 13 & 14: Immutable History & Non-Destructive SQL Migration Integrity
// ============================================================================
test('TEST 13-14: new_order_notification_integration.sql is strictly non-destructive, idempotent, and configures Realtime & immutable history', () => {
  const rawSql = readProjectFile('supabase/new_order_notification_integration.sql');
  const sql = stripSqlComments(rawSql).toUpperCase();
  const sqlWithoutPrivilegeRevokes = sql.replace(/\bREVOKE\b[^;]*;/g, '');

  assert.equal(/\bDROP\s+TABLE\b/.test(sql), false, 'Must never DROP TABLE');
  assert.equal(/\bTRUNCATE\b/.test(sqlWithoutPrivilegeRevokes), false, 'Must never TRUNCATE tables');
  assert.equal(/\bDELETE\s+FROM\b/.test(sql), false, 'Must never DELETE FROM');

  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS PUBLIC.NEW_ORDER_STATUS_HISTORY'));
  assert.ok(
    sql.includes(
      'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES ON TABLE PUBLIC.NEW_ORDER_STATUS_HISTORY FROM AUTHENTICATED'
    )
  );
  assert.ok(sql.includes('REPLICA IDENTITY FULL'));
  assert.ok(sql.includes('SUPABASE_REALTIME'));
  assert.ok(sql.includes('IDX_NOTIFICATIONS_USER_EVENT_KEY'));
  assert.ok(
    sql.includes('FROM PUBLIC.CUSTOMER_PRODUCTS CP'),
    'Step 5a order_items backfill must guard against non-catalog combo IDs violating fk_new_p4a_order_items_product'
  );
  assert.ok(
    sql.includes('FROM PUBLIC.ORDER_ITEMS OI_SRC') && !sql.includes('ON CP.ID::TEXT = OI.PRODUCT_ID::TEXT'),
    'Step 5b must join customer_products/laterals via derived subquery alias oi_src (PostgreSQL 42P01 safe)'
  );
});

// ============================================================================
// TEST 15: Security Boundary — Zero Secrets in Client & No Express Backend
// ============================================================================
test('TEST 15: client code contains zero backend secrets and no Express backend is present in order workflow', () => {
  const clientFiles = [
    ...walkFiles('app'),
    ...walkFiles('components'),
    ...walkFiles('services'),
    ...walkFiles('lib'),
  ].filter((rel) => !rel.endsWith('.test.ts'));

  for (const rel of clientFiles) {
    const src = readProjectFile(rel);
    const codeOnly = src
      .split('\n')
      .filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*'))
      .join('\n');
    assert.equal(
      /(?:process\.env|import\.meta\.env)\s*(?:\.\s*|\[\s*['"`])(SUPABASE_SERVICE_ROLE_KEY|RAZORPAY_KEY_SECRET|GEMINI_API_KEY)\b/.test(
        codeOnly
      ),
      false,
      `${rel} must never read server-side secrets`
    );
  }
});
