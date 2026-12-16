import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_FLOW_ITEMS,
  parsePortalRoleParam,
  resolveDashboardRouteForRole,
  resolvePostLoginRoute,
} from './authRoleRouting';

test('ROLE_FLOW_ITEMS defines Customer, Supplier, Manufacturer, Shop Owner, and Super Admin in order with secure signup rules', () => {
  assert.deepEqual(
    ROLE_FLOW_ITEMS.map((item) => [item.order, item.id, item.title, item.allowPublicSignup]),
    [
      [1, 'customer', 'Customer', true],
      [2, 'supplier', 'Supplier', true],
      [3, 'manufacturer', 'Manufacturer', true],
      [4, 'shop_owner', 'Shop Owner', true],
      [5, 'verification_admin', 'Super Admin', false],
    ]
  );
});

test('parsePortalRoleParam safely parses URL parameters and falls back to auto', () => {
  assert.equal(parsePortalRoleParam('customer'), 'customer');
  assert.equal(parsePortalRoleParam('supplier'), 'supplier');
  assert.equal(parsePortalRoleParam('manufacturer'), 'manufacturer');
  assert.equal(parsePortalRoleParam('super_admin'), 'verification_admin');
  assert.equal(parsePortalRoleParam('verification_admin'), 'verification_admin');
  assert.equal(parsePortalRoleParam(['manufacturer']), 'manufacturer');
  assert.equal(parsePortalRoleParam('root_hacker'), 'auto');
  assert.equal(parsePortalRoleParam(undefined), 'auto');
});

test('resolveDashboardRouteForRole preserves verification gates for Manufacturer and routes every role accurately', () => {
  assert.equal(resolveDashboardRouteForRole('customer', null), '/customer/(tabs)');
  assert.equal(resolveDashboardRouteForRole('supplier', null), '/supplier/(tabs)');
  assert.equal(
    resolveDashboardRouteForRole('verification_admin', null),
    '/manufacturer/admin-approvals'
  );
  assert.equal(
    resolveDashboardRouteForRole('manufacturer', 'Pending'),
    '/manufacturer/onboarding-status'
  );
  assert.equal(
    resolveDashboardRouteForRole('manufacturer', 'Under Review'),
    '/manufacturer/onboarding-status'
  );
  assert.equal(
    resolveDashboardRouteForRole('manufacturer', 'Rejected'),
    '/manufacturer/onboarding-status'
  );
  assert.equal(
    resolveDashboardRouteForRole('manufacturer', 'Approved'),
    '/manufacturer/(tabs)'
  );
});

test('resolvePostLoginRoute rejects privilege escalation when an account lacks the requested portal role', () => {
  const deniedAdmin = resolvePostLoginRoute({
    selectedPortal: 'verification_admin',
    authorizedRoles: ['customer'],
    manufacturerApprovalStatus: null,
  });
  assert.equal(deniedAdmin.allowed, false);
  if (!deniedAdmin.allowed) {
    assert.ok(deniedAdmin.reason.includes('Super Admin'));
  }

  const deniedMfg = resolvePostLoginRoute({
    selectedPortal: 'manufacturer',
    authorizedRoles: ['supplier'],
    manufacturerApprovalStatus: null,
  });
  assert.equal(deniedMfg.allowed, false);

  const allowedApprovedMfg = resolvePostLoginRoute({
    selectedPortal: 'manufacturer',
    authorizedRoles: ['manufacturer'],
    manufacturerApprovalStatus: 'Approved',
  });
  assert.deepEqual(allowedApprovedMfg, {
    allowed: true,
    kind: 'dashboard',
    role: 'manufacturer',
    route: '/manufacturer/(tabs)',
  });

  const allowedPendingMfg = resolvePostLoginRoute({
    selectedPortal: 'manufacturer',
    authorizedRoles: ['manufacturer'],
    manufacturerApprovalStatus: 'Pending',
  });
  assert.deepEqual(allowedPendingMfg, {
    allowed: true,
    kind: 'dashboard',
    role: 'manufacturer',
    route: '/manufacturer/onboarding-status',
  });
});

test('resolvePostLoginRoute returns multi_workspace when auto portal resolves multiple authorized roles', () => {
  const res = resolvePostLoginRoute({
    selectedPortal: 'auto',
    authorizedRoles: ['manufacturer', 'supplier'],
    manufacturerApprovalStatus: 'Approved',
  });
  assert.deepEqual(res, {
    allowed: true,
    kind: 'multi_workspace',
    roles: ['manufacturer', 'supplier'],
  });
});
