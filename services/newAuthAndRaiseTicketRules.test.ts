import test from 'node:test';
import assert from 'node:assert/strict';

import {
  getProtectedRoleForPathname,
  isHardAuthSessionError,
  resolveAuthenticatedHomeRoute,
  resolveRoleBackAction,
  shouldRedirectUnauthenticatedToLogin,
} from './newAuthSessionRules';
import {
  buildRaiseTicketRouteParams,
  evaluateOrderRaiseTicketState,
  findExistingReturnTicketForOrder,
  formatReturnOrderSummary,
  isOrderEligibleForReturnTicket,
  resolvePreselectedOrderForReturn,
  type ReturnEligibleOrderSummary,
} from './newReturnTicketNavigation';
import type { ReturnRequest } from '@/types';

const SAMPLE_ORDERS: ReturnEligibleOrderSummary[] = [
  {
    id: 'ord-uuid-A',
    orderNumber: 'PP-2026-101',
    customerId: 'cust-1',
    status: 'DELIVERED',
    statusLabel: 'Delivered',
    dateLabel: '12 Jun 2026',
    deliveredAt: '2026-06-14T10:30:00Z',
    total: 540,
    manufacturerName: 'Sri Lakshmi Foods',
    items: [
      {
        productId: 'prod-avakaya',
        name: 'Andhra Avakaya Mango Pickle',
        sizeLabel: '500 g',
        quantity: 2,
        unitPrice: 270,
        image: '',
      },
    ],
  },
  {
    id: 'ord-uuid-B',
    orderNumber: 'PP-2026-102',
    customerId: 'cust-1',
    status: 'DELIVERED',
    statusLabel: 'Delivered',
    dateLabel: '15 Jun 2026',
    deliveredAt: '2026-06-16T09:15:00Z',
    total: 299,
    manufacturerName: 'Amma Pantry Foods',
    items: [
      {
        productId: 'prod-gongura',
        name: 'Gongura Pickle',
        sizeLabel: '250 g',
        quantity: 1,
        unitPrice: 299,
        image: '',
      },
    ],
  },
  {
    id: 'ord-uuid-C',
    orderNumber: 'PP-2026-103',
    customerId: 'cust-1',
    status: 'DISPATCHED',
    statusLabel: 'Dispatched',
    dateLabel: '17 Jun 2026',
    deliveredAt: null,
    total: 399,
    manufacturerName: 'Sri Lakshmi Foods',
    items: [
      {
        productId: 'prod-lemon',
        name: 'Classic Lemon Pickle',
        sizeLabel: '500 g',
        quantity: 1,
        unitPrice: 399,
        image: '',
      },
    ],
  },
  {
    id: 'ord-uuid-D',
    orderNumber: 'PP-2026-104',
    customerId: 'cust-1',
    status: 'CANCELLED',
    statusLabel: 'Cancelled',
    dateLabel: '10 Jun 2026',
    deliveredAt: null,
    total: 220,
    manufacturerName: 'Sri Lakshmi Foods',
    items: [
      {
        productId: 'prod-tomato',
        name: 'Tomato Pickle',
        sizeLabel: '250 g',
        quantity: 1,
        unitPrice: 220,
        image: '',
      },
    ],
  },
];

// ============================================================================
// PART 1: AUTH PERSISTENCE & ROLE ROUTING TESTS (Customer, Supplier, Manufacturer)
// ============================================================================

test('Auth persistence: restores valid authenticated sessions directly to role-specific dashboard', () => {
  assert.equal(
    resolveAuthenticatedHomeRoute({
      isAuthenticated: true,
      hasUser: true,
      role: 'customer',
      authorizedRoles: ['customer'],
      manufacturerApprovalStatus: null,
    }),
    '/customer/(tabs)'
  );

  assert.equal(
    resolveAuthenticatedHomeRoute({
      isAuthenticated: true,
      hasUser: true,
      role: 'supplier',
      authorizedRoles: ['supplier'],
      manufacturerApprovalStatus: null,
    }),
    '/supplier/(tabs)'
  );

  assert.equal(
    resolveAuthenticatedHomeRoute({
      isAuthenticated: true,
      hasUser: true,
      role: 'manufacturer',
      authorizedRoles: ['manufacturer'],
      manufacturerApprovalStatus: 'Approved',
    }),
    '/manufacturer/(tabs)'
  );

  assert.equal(
    resolveAuthenticatedHomeRoute({
      isAuthenticated: true,
      hasUser: true,
      role: 'manufacturer',
      authorizedRoles: ['manufacturer'],
      manufacturerApprovalStatus: 'Pending',
    }),
    '/manufacturer/onboarding-status'
  );
});

test('Auth persistence: unauthenticated or signed-out state returns null and triggers protected route guard', () => {
  assert.equal(
    resolveAuthenticatedHomeRoute({
      isAuthenticated: false,
      hasUser: false,
      role: 'customer',
      authorizedRoles: [],
      manufacturerApprovalStatus: null,
    }),
    null
  );

  // After sign-out, attempting to reopen Customer, Supplier, or Manufacturer screens redirects to login
  for (const protectedPath of [
    '/customer/(tabs)',
    '/customer/orders',
    '/customer/returns',
    '/supplier/(tabs)',
    '/supplier/profile',
    '/manufacturer/(tabs)',
    '/manufacturer/profile',
  ]) {
    assert.equal(
      shouldRedirectUnauthenticatedToLogin({
        authSessionStatus: 'unauthenticated',
        hasHydratedStore: true,
        isAuthenticated: false,
        hasUser: false,
        pathname: protectedPath,
      }),
      true,
      `Expected ${protectedPath} to block unauthenticated access`
    );
  }

  // Public routes (splash, login, register) are never blocked
  assert.equal(getProtectedRoleForPathname('/customer/newSplashAnimation'), null);
  assert.equal(getProtectedRoleForPathname('/auth/login'), null);
  assert.equal(
    shouldRedirectUnauthenticatedToLogin({
      authSessionStatus: 'unauthenticated',
      hasHydratedStore: true,
      isAuthenticated: false,
      hasUser: false,
      pathname: '/customer/newSplashAnimation',
    }),
    false
  );

  // While initial hydration is running, never prematurely kick users to login
  assert.equal(
    shouldRedirectUnauthenticatedToLogin({
      authSessionStatus: 'hydrating',
      hasHydratedStore: true,
      isAuthenticated: false,
      hasUser: false,
      pathname: '/customer/(tabs)',
    }),
    false
  );
});

test('Auth persistence: distinguishes genuine expired/revoked auth errors from transient network errors', () => {
  assert.equal(isHardAuthSessionError({ status: 401, message: 'JWT expired' }), true);
  assert.equal(isHardAuthSessionError({ code: 'refresh_token_not_found' }), true);
  assert.equal(isHardAuthSessionError({ name: 'AuthSessionMissingError' }), true);
  assert.equal(isHardAuthSessionError({ message: 'Failed to fetch' }), false);
  assert.equal(isHardAuthSessionError({ status: 503, message: 'Service Unavailable' }), false);
});

test('Back navigation behavior: never signs out or routes to login across Customer, Supplier, Manufacturer', () => {
  // Root home tabs stay on root
  assert.equal(
    resolveRoleBackAction({ pathname: '/customer/(tabs)', role: 'customer', canGoBack: true }).action,
    'stay_on_root'
  );
  assert.equal(
    resolveRoleBackAction({ pathname: '/supplier/(tabs)', role: 'supplier', canGoBack: true }).action,
    'stay_on_root'
  );
  assert.equal(
    resolveRoleBackAction({ pathname: '/manufacturer/(tabs)', role: 'manufacturer', canGoBack: true }).action,
    'stay_on_root'
  );

  // Secondary bottom tabs (e.g. Profile, Deliveries, More) return smoothly to role Home tab
  assert.deepEqual(
    resolveRoleBackAction({ pathname: '/customer/(tabs)/profile', role: 'customer', canGoBack: true }),
    { action: 'go_home_tab', homeRoute: '/customer/(tabs)' }
  );
  assert.deepEqual(
    resolveRoleBackAction({ pathname: '/supplier/(tabs)/deliveries', role: 'supplier', canGoBack: true }),
    { action: 'go_home_tab', homeRoute: '/supplier/(tabs)' }
  );
  assert.deepEqual(
    resolveRoleBackAction({ pathname: '/manufacturer/(tabs)/more', role: 'manufacturer', canGoBack: true }),
    { action: 'go_home_tab', homeRoute: '/manufacturer/(tabs)' }
  );

  // Nested screens (Orders, Returns, Taste Feedback, Profile details) navigate normally back in stack
  assert.equal(
    resolveRoleBackAction({ pathname: '/customer/orders', role: 'customer', canGoBack: true }).action,
    'go_back'
  );
  assert.equal(
    resolveRoleBackAction({ pathname: '/customer/returns', role: 'customer', canGoBack: true }).action,
    'go_back'
  );
  assert.equal(
    resolveRoleBackAction({ pathname: '/supplier/profile', role: 'supplier', canGoBack: true }).action,
    'go_back'
  );
  assert.equal(
    resolveRoleBackAction({ pathname: '/manufacturer/profile', role: 'manufacturer', canGoBack: true }).action,
    'go_back'
  );
});

// ============================================================================
// PART 3: CUSTOMER ORDER-BASED RAISE TICKET -> RETURN & REFUND TESTS
// ============================================================================

test('Customer Raise Ticket: enforces eligibility rules (Delivered eligible, Dispatched/Cancelled ineligible)', () => {
  assert.equal(isOrderEligibleForReturnTicket('DELIVERED'), true);
  assert.equal(isOrderEligibleForReturnTicket('DISPATCHED'), false);
  assert.equal(isOrderEligibleForReturnTicket('NEW_ORDER'), false);
  assert.equal(isOrderEligibleForReturnTicket('CANCELLED'), false);
  assert.equal(isOrderEligibleForReturnTicket('RETURNED'), false);

  const deliveredEval = evaluateOrderRaiseTicketState(SAMPLE_ORDERS[0], []);
  assert.equal(deliveredEval.eligible, true);
  assert.equal(deliveredEval.existingTicket, undefined);

  const dispatchedEval = evaluateOrderRaiseTicketState(SAMPLE_ORDERS[2], []);
  assert.equal(dispatchedEval.eligible, false);

  const cancelledEval = evaluateOrderRaiseTicketState(SAMPLE_ORDERS[3], []);
  assert.equal(cancelledEval.eligible, false);
});

test('Customer Raise Ticket: selecting Order A then switching to Order B preselects exact order without bleed-over', () => {
  const paramsA = buildRaiseTicketRouteParams(SAMPLE_ORDERS[0]);
  assert.deepEqual(paramsA, { orderId: 'ord-uuid-A', orderNumber: 'PP-2026-101' });

  const resA = resolvePreselectedOrderForReturn({
    paramOrderId: paramsA.orderId,
    paramOrderNumber: paramsA.orderNumber,
    ownedOrders: SAMPLE_ORDERS,
    authenticatedUserId: 'cust-1',
  });
  assert.equal(resA.status, 'matched');
  assert.equal(resA.selectedOrder?.id, 'ord-uuid-A');
  assert.equal(resA.selectedOrder?.orderNumber, 'PP-2026-101');
  assert.equal(resA.warningMessage, null);

  // Navigate back and click Raise Ticket on Order B -> Order A must NOT carry over
  const paramsB = buildRaiseTicketRouteParams(SAMPLE_ORDERS[1]);
  const resB = resolvePreselectedOrderForReturn({
    paramOrderId: paramsB.orderId,
    paramOrderNumber: paramsB.orderNumber,
    ownedOrders: SAMPLE_ORDERS,
    authenticatedUserId: 'cust-1',
  });
  assert.equal(resB.status, 'matched');
  assert.equal(resB.selectedOrder?.id, 'ord-uuid-B');
  assert.equal(resB.selectedOrder?.orderNumber, 'PP-2026-102');

  const summaryB = formatReturnOrderSummary(resB.selectedOrder!);
  assert.equal(summaryB.displayOrderNumber, 'PP-2026-102');
  assert.equal(summaryB.primaryProductLabel, 'Gongura Pickle (250 g)');
  assert.equal(summaryB.totalQuantity, 1);
  assert.equal(summaryB.deliveryStatus, 'Delivered');
});

test('Customer Raise Ticket: rejects unauthorized order belonging to another customer and flags ineligible orders', () => {
  // Tampered orderId from another customer
  const foreignRes = resolvePreselectedOrderForReturn({
    paramOrderId: 'ord-other-customer-999',
    ownedOrders: SAMPLE_ORDERS,
    authenticatedUserId: 'cust-1',
  });
  assert.equal(foreignRes.status, 'unauthorized_or_not_found');
  assert.equal(foreignRes.selectedOrder, null);
  assert.ok(foreignRes.warningMessage && foreignRes.warningMessage.includes('your own orders'));

  // Ownership check when array contains another user's order
  const leakedOrders: ReturnEligibleOrderSummary[] = [
    ...SAMPLE_ORDERS,
    {
      ...SAMPLE_ORDERS[0],
      id: 'ord-leaked-cust2',
      orderNumber: 'PP-2026-999',
      customerId: 'cust-2',
    },
  ];
  const crossUserRes = resolvePreselectedOrderForReturn({
    paramOrderId: 'ord-leaked-cust2',
    ownedOrders: leakedOrders,
    authenticatedUserId: 'cust-1',
  });
  assert.equal(crossUserRes.status, 'unauthorized_or_not_found');
  assert.equal(crossUserRes.selectedOrder, null);

  // Ineligible (dispatched) own order
  const ineligibleRes = resolvePreselectedOrderForReturn({
    paramOrderId: 'ord-uuid-C',
    ownedOrders: SAMPLE_ORDERS,
    authenticatedUserId: 'cust-1',
  });
  assert.equal(ineligibleRes.status, 'ineligible');
  assert.equal(ineligibleRes.selectedOrder?.id, 'ord-uuid-C');
  assert.ok(ineligibleRes.warningMessage && ineligibleRes.warningMessage.includes('delivered orders'));
});

test('Customer Raise Ticket: detects existing return tickets to prevent duplicate submissions', () => {
  const existingReturns: ReturnRequest[] = [
    {
      id: 'RET-2026-5001',
      orderId: 'PP-2026-101',
      productName: 'Andhra Avakaya Mango Pickle · 500 g',
      reason: 'Oil leakage',
      notes: 'Outer seal leaked slightly during transit.',
      status: 'UNDER REVIEW',
      createdAt: '15 Jun 2026',
    },
  ];

  const foundExact = findExistingReturnTicketForOrder(
    existingReturns,
    SAMPLE_ORDERS[0],
    'Andhra Avakaya Mango Pickle · 500 g'
  );
  assert.equal(foundExact?.id, 'RET-2026-5001');

  // Different order (Order B) has no duplicate
  const foundB = findExistingReturnTicketForOrder(
    existingReturns,
    SAMPLE_ORDERS[1],
    'Gongura Pickle · 250 g'
  );
  assert.equal(foundB, undefined);
});
