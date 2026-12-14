import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPLIER_THEME_BACKGROUND_URI,
  shouldApplySupplierThemeBackground,
} from './newSupplierThemeRules';

describe('Supplier Agricultural Background Scoping Rules', () => {
  it('points directly to the exact uploaded Supplier agricultural image asset', () => {
    assert.equal(
      SUPPLIER_THEME_BACKGROUND_URI,
      '/assets/aistudio/Playful_Monkey_Swinging_with_Mango_0f88e271.png'
    );
  });

  it('applies across all Supplier tabs, hub, marketplace, order, delivery, chat, and profile routes', () => {
    const supplierRoutes = [
      '/supplier',
      '/supplier/(tabs)',
      '/supplier/(tabs)/index',
      '/supplier/(tabs)/orders',
      '/supplier/(tabs)/deliveries',
      '/supplier/(tabs)/more',
      '/supplier/newSupplierHubDashboard',
      '/supplier/newAddIngredient',
      '/supplier/newGodowns',
      '/supplier/newSupplierChatInbox',
      '/supplier/newIncomingRequests',
      '/supplier/newIncomingRequestDetails',
      '/supplier/newDirectManufacturerChat',
      '/supplier/publish-raw-material',
      '/supplier/incoming-requests',
      '/supplier/quotations',
      '/supplier/quotation/qt-1',
      '/supplier/order/ord-1',
      '/supplier/dispatch/ord-1',
      '/supplier/quality',
      '/supplier/quality-certificates/ing-1',
      '/supplier/invoices',
      '/supplier/analytics',
      '/supplier/profile',
    ];

    for (const pathname of supplierRoutes) {
      assert.equal(
        shouldApplySupplierThemeBackground({
          pathname,
          role: 'supplier',
          isAdmin: false,
        }),
        true,
        `Expected Supplier background to apply on ${pathname}`
      );
    }
  });

  it('applies on shared Notifications and Chat screens only when opened by a Supplier', () => {
    assert.equal(
      shouldApplySupplierThemeBackground({
        pathname: '/shared/notifications',
        role: 'supplier',
        isAdmin: false,
      }),
      true
    );
    assert.equal(
      shouldApplySupplierThemeBackground({
        pathname: '/shared/chat',
        role: 'supplier',
        isAdmin: false,
      }),
      true
    );
    assert.equal(
      shouldApplySupplierThemeBackground({
        pathname: '/shared/notifications',
        role: 'customer',
        isAdmin: false,
      }),
      false
    );
    assert.equal(
      shouldApplySupplierThemeBackground({
        pathname: '/shared/notifications',
        role: 'manufacturer',
        isAdmin: false,
      }),
      false
    );
  });

  it('never applies to Customer, Manufacturer, Super Admin, Auth, or Onboarding screens', () => {
    const excludedCases = [
      { pathname: '/customer/(tabs)', role: 'customer', isAdmin: false },
      { pathname: '/customer/(tabs)/explore', role: 'customer', isAdmin: false },
      { pathname: '/manufacturer/(tabs)', role: 'manufacturer', isAdmin: false },
      { pathname: '/manufacturer/newSupplierHub', role: 'manufacturer', isAdmin: false },
      { pathname: '/manufacturer/admin-approvals', role: 'manufacturer', isAdmin: false },
      { pathname: '/supplier/(tabs)', role: 'supplier', isAdmin: true },
      { pathname: '/supplier/(tabs)', role: 'admin', isAdmin: false },
      { pathname: '/shared/notifications', role: 'supplier', isAdmin: true },
      { pathname: '/auth/login', role: 'supplier', isAdmin: false },
      { pathname: '/onboarding/role-select', role: 'supplier', isAdmin: false },
      { pathname: '/', role: 'supplier', isAdmin: false },
    ];

    for (const tc of excludedCases) {
      assert.equal(
        shouldApplySupplierThemeBackground(tc),
        false,
        `Expected Supplier background NOT to apply for ${JSON.stringify(tc)}`
      );
    }
  });
});
