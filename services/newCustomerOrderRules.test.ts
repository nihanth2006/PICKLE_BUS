import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAuthoritativeInvoiceSnapshot,
  buildOrderTrackingTimeline,
  calculateAuthoritativeOrderTotals,
  filterManufacturerCustomerOrders,
  groupCheckoutItemsByManufacturer,
  normalizeOrderStatus,
  validateOrderStatusTransition,
  type ManagedCustomerOrder,
} from './newCustomerOrderRules';
import { generateOrderInvoicePdfBytes } from './newOrderInvoicePdf';

test('calculates multi-pickle order totals & weight accurately without inventing tax', () => {
  const result = calculateAuthoritativeOrderTotals({
    items: [
      {
        productId: 'prod-mango',
        name: 'Mango Pickle',
        maker: 'Hemavathi Stores',
        sizeLabel: '1 kg',
        unitPrice: 480,
        quantity: 2,
      },
      {
        productId: 'prod-beetroot',
        name: 'Beetroot Pickle',
        maker: 'Hemavathi Stores',
        sizeLabel: '1 kg',
        unitPrice: 320,
        quantity: 1,
      },
      {
        productId: 'prod-gongura',
        name: 'Gongura Pickle',
        maker: 'Hemavathi Stores',
        sizeLabel: '500 g',
        unitPrice: 210,
        quantity: 1,
      },
    ],
    promoCode: '',
    deliveryCharge: 40,
    taxRate: 0,
  });

  assert.equal(result.subtotal, 1490);
  assert.equal(result.tax, 0);
  assert.equal(result.deliveryCharge, 40);
  assert.equal(result.total, 1530);
  assert.equal(result.totalWeightGrams, 3500);
  assert.equal(result.totalWeightLabel, '3.5 kg');
});

test('multi-manufacturer cart splits cleanly without duplicating totals', () => {
  const totals = calculateAuthoritativeOrderTotals({
    items: [
      {
        productId: 'p1',
        name: 'Mango Pickle',
        maker: 'Hemavathi Stores',
        sizeLabel: '500 g',
        unitPrice: 250,
        quantity: 2,
        manufacturerId: 'mfg-A',
      },
      {
        productId: 'p2',
        name: 'Beetroot Pickle',
        maker: 'Guntur Foods',
        sizeLabel: '500 g',
        unitPrice: 170,
        quantity: 1,
        manufacturerId: 'mfg-B',
      },
    ],
    promoCode: 'SAVE10',
    deliveryCharge: 50,
    taxRate: 0.05,
  });

  const buckets = groupCheckoutItemsByManufacturer(totals, 'mfg-A');
  assert.equal(buckets.length, 2);
  const sumBucketTotals = buckets.reduce((s, b) => s + b.total, 0);
  assert.equal(sumBucketTotals, totals.total);
  assert.equal(buckets[0].manufacturerId, 'mfg-A');
  assert.equal(buckets[1].manufacturerId, 'mfg-B');
});

test('enforces validated 7-stage lifecycle transitions and blocks unauthorized customer mutations', () => {
  // Valid manufacturer step-by-step progression
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'NEW_ORDER', toStatus: 'CONFIRMED', actorRole: 'manufacturer' })
      .allowed,
    true
  );
  assert.equal(
    validateOrderStatusTransition({ fromStatus: 'CONFIRMED', toStatus: 'PREPARING', actorRole: 'manufacturer' })
      .allowed,
    true
  );
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'PREPARING',
      toStatus: 'READY_FOR_DISPATCH',
      actorRole: 'manufacturer',
    }).allowed,
    true
  );
  const dispatchCheck = validateOrderStatusTransition({
    fromStatus: 'READY_FOR_DISPATCH',
    toStatus: 'DISPATCHED',
    actorRole: 'manufacturer',
  });
  assert.equal(dispatchCheck.allowed, true);
  assert.equal(dispatchCheck.shouldFinalizeStock, true);

  // Cannot skip directly from NEW_ORDER to DELIVERED
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'NEW_ORDER',
      toStatus: 'DELIVERED',
      actorRole: 'manufacturer',
      deliveryConfirmationSource: 'MANUFACTURER_DIRECT',
    }).allowed,
    false
  );

  // Cannot mark DELIVERED without explicit delivery confirmation source
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'DISPATCHED',
      toStatus: 'DELIVERED',
      actorRole: 'manufacturer',
    }).allowed,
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

  // Customer can cancel NEW_ORDER/CONFIRMED (releasing stock), NEVER confirm/dispatch/deliver
  const custCancel = validateOrderStatusTransition({
    fromStatus: 'NEW_ORDER',
    toStatus: 'CANCELLED',
    actorRole: 'customer',
  });
  assert.equal(custCancel.allowed, true);
  assert.equal(custCancel.shouldReleaseStock, true);

  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'DISPATCHED',
      toStatus: 'CANCELLED',
      actorRole: 'customer',
    }).allowed,
    false
  );
  assert.equal(
    validateOrderStatusTransition({
      fromStatus: 'DISPATCHED',
      toStatus: 'DELIVERED',
      actorRole: 'customer',
      deliveryConfirmationSource: 'MANUFACTURER_DIRECT',
    }).allowed,
    false
  );
});

test('Sort by Pickle, Sort by Customer, and combined filters work accurately on multi-pickle orders', () => {
  const baseOrder = (overrides: Partial<ManagedCustomerOrder>): ManagedCustomerOrder => ({
    id: 'PP-10001',
    orderNumber: 'PP-10001',
    customerId: 'cust-1',
    customerName: 'Ravi Kumar',
    customerPhone: '9876543210',
    customerEmail: 'ravi@example.com',
    manufacturerId: 'mfg-1',
    manufacturerName: 'Hemavathi Stores',
    status: 'NEW_ORDER',
    statusLabel: 'New Order',
    paymentMethod: 'Cash on Delivery',
    paymentStatus: 'PENDING',
    transactionRef: '',
    deliveryAddress: 'Chittoor, AP',
    dateLabel: '2026-12-10',
    expectedDate: '2026-12-15',
    items: [],
    subtotal: 500,
    deliveryCharge: 0,
    discount: 0,
    tax: 0,
    total: 500,
    totalWeightGrams: 1000,
    totalWeightLabel: '1 kg',
    invoiceNumber: 'INV-PP-10001',
    courierPartner: '',
    trackingId: '',
    dispatchNotes: '',
    deliveryConfirmationSource: '',
    deliveryProofNote: '',
    createdAt: '2026-12-10T10:00:00.000Z',
    confirmedAt: null,
    preparingAt: null,
    readyForDispatchAt: null,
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
    baseOrder({
      id: 'PP-10001',
      orderNumber: 'PP-10001',
      customerName: 'Ravi Kumar',
      createdAt: '2026-12-10T08:00:00.000Z',
      items: [
        {
          productId: 'p-mango',
          name: 'Mango Pickle',
          maker: 'Hemavathi Stores',
          sizeLabel: '1 kg',
          weightGrams: 1000,
          unitPrice: 450,
          quantity: 2,
          lineTotal: 900,
          image: '',
        },
        {
          productId: 'p-beet',
          name: 'Beetroot Pickle',
          maker: 'Hemavathi Stores',
          sizeLabel: '1 kg',
          weightGrams: 1000,
          unitPrice: 320,
          quantity: 1,
          lineTotal: 320,
          image: '',
        },
      ],
    }),
    baseOrder({
      id: 'PP-10002',
      orderNumber: 'PP-10002',
      customerName: 'Sita Devi',
      createdAt: '2026-12-10T11:00:00.000Z',
      status: 'DISPATCHED',
      items: [
        {
          productId: 'p-beet',
          name: 'Beetroot Pickle',
          maker: 'Hemavathi Stores',
          sizeLabel: '500 g',
          weightGrams: 500,
          unitPrice: 170,
          quantity: 1,
          lineTotal: 170,
          image: '',
        },
      ],
    }),
    baseOrder({
      id: 'PP-10003',
      orderNumber: 'PP-10003',
      customerName: 'Ravi Kumar',
      createdAt: '2026-12-10T12:00:00.000Z',
      items: [
        {
          productId: 'p-gongura',
          name: 'Gongura Pickle',
          maker: 'Hemavathi Stores',
          sizeLabel: '500 g',
          weightGrams: 500,
          unitPrice: 210,
          quantity: 1,
          lineTotal: 210,
          image: '',
        },
      ],
    }),
  ];

  // Latest first by default
  const all = filterManufacturerCustomerOrders(orders, { status: 'ALL' });
  assert.deepEqual(
    all.map((o) => o.orderNumber),
    ['PP-10003', 'PP-10002', 'PP-10001']
  );

  // Sort by Pickle: Beetroot Pickle matches BOTH multi-pickle PP-10001 and single-pickle PP-10002
  const byBeetroot = filterManufacturerCustomerOrders(orders, { pickleFilter: 'Beetroot Pickle' });
  assert.deepEqual(
    byBeetroot.map((o) => o.orderNumber),
    ['PP-10002', 'PP-10001']
  );

  // Sort by Customer: Ravi Kumar matches PP-10003 and PP-10001
  const byRavi = filterManufacturerCustomerOrders(orders, { customerFilter: 'Ravi Kumar' });
  assert.deepEqual(
    byRavi.map((o) => o.orderNumber),
    ['PP-10003', 'PP-10001']
  );

  // Combined Sort by Pickle + Sort by Customer matches ONLY PP-10001
  const combined = filterManufacturerCustomerOrders(orders, {
    pickleFilter: 'Beetroot Pickle',
    customerFilter: 'Ravi Kumar',
  });
  assert.deepEqual(
    combined.map((o) => o.orderNumber),
    ['PP-10001']
  );
});

test('builds 7-stage customer tracking timeline and generates valid PicklePro PDF invoice', async () => {
  assert.equal(normalizeOrderStatus('IN TRANSIT'), 'OUT_FOR_DELIVERY');
  assert.equal(normalizeOrderStatus('PENDING'), 'NEW_ORDER');

  const timeline = buildOrderTrackingTimeline({
    status: 'DISPATCHED',
    createdAt: '2026-12-10T08:00:00.000Z',
    confirmedAt: '2026-12-10T08:15:00.000Z',
    preparingAt: '2026-12-10T09:00:00.000Z',
    readyForDispatchAt: '2026-12-10T10:30:00.000Z',
    dispatchedAt: '2026-12-10T11:00:00.000Z',
    courierPartner: 'BlueDart Express',
    trackingId: 'BD-889911',
  });

  assert.equal(timeline.length, 7);
  assert.equal(timeline[4].label, 'Dispatched');
  assert.equal(timeline[4].current, true);
  assert.equal(timeline[4].completed, true);
  assert.match(timeline[4].note || '', /BlueDart Express/);
  assert.equal(timeline[6].label, 'Delivered');
  assert.equal(timeline[6].completed, false);

  const invoice = buildAuthoritativeInvoiceSnapshot({
    invoiceNumber: 'INV-PP-10001',
    orderId: 'PP-10001',
    orderNumber: 'PP-10001',
    invoiceDate: '2026-12-10T10:00:00.000Z',
    manufacturer: {
      businessName: 'Hemavathi Stores',
      address: 'Chittoor, Andhra Pradesh',
      contactPhone: '+91 98765 00000',
      gstin: '37AABCH1234F1Z5',
      fssai: '12333333333333',
    },
    customer: {
      name: 'Ravi Kumar',
      phone: '+91 99887 76655',
      deliveryAddress: '12 MG Road, Tirupati',
    },
    items: [
      {
        productId: 'p-mango',
        name: 'Mango Pickle',
        maker: 'Hemavathi Stores',
        sizeLabel: '1 kg',
        weightGrams: 1000,
        unitPrice: 450,
        quantity: 2,
        lineTotal: 900,
        image: '',
      },
    ],
    subtotal: 900,
    taxAmount: 0,
    deliveryCharge: 40,
    discountAmount: 0,
    grandTotal: 940,
    paymentMethod: 'Razorpay (Online)',
    paymentStatus: 'SUCCESS',
    transactionRef: 'pay_test_12345',
  });

  assert.equal(invoice.amountPaid, 940);
  assert.equal(invoice.amountDue, 0);

  const pdfBytes = await generateOrderInvoicePdfBytes(invoice);
  assert.ok(pdfBytes.length > 1000, 'PDF should have valid binary content');
  const header = Buffer.from(pdfBytes.slice(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
});
