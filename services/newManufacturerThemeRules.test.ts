import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MANUFACTURER_THEME_BACKGROUND_URI,
  shouldApplyManufacturerThemeBackground,
} from './newManufacturerThemeRules';

describe('Manufacturer Pickle Manufacturing Background Scoping Rules', () => {
  it('points directly to the exact uploaded Pickle Manufacturing image asset', () => {
    assert.equal(
      MANUFACTURER_THEME_BACKGROUND_URI,
      '/assets/aistudio/Harvest_Day_Above_the_Pickle_Kitchen__1__907dc4e4.png'
    );
  });

  it('applies across all Manufacturer primary, workflow, nested, and tool routes', () => {
    const manufacturerRoutes = [
      '/manufacturer',
      '/manufacturer/(tabs)',
      '/manufacturer/(tabs)/index',
      '/manufacturer/(tabs)/newWorkflow',
      '/manufacturer/(tabs)/newInventory',
      '/manufacturer/(tabs)/more',
      '/manufacturer/(tabs)/newBusinessChat',
      '/manufacturer/(tabs)/notebook-digitization',
      '/manufacturer/newSupplierHub',
      '/manufacturer/newSupplierIngredientDetails',
      '/manufacturer/newMaterialReceiving',
      '/manufacturer/newRawMaterialInventory',
      '/manufacturer/newRecipeManagement',
      '/manufacturer/newRecipeDetails',
      '/manufacturer/newRecipeVersion',
      '/manufacturer/newProductionManagement',
      '/manufacturer/newBatchRecipeVerification',
      '/manufacturer/newBatchDetails',
      '/manufacturer/newPreservationManagement',
      '/manufacturer/newQualityFinishedStock',
      '/manufacturer/newCustomerExploreStock',
      '/manufacturer/newOutStockManagement',
      '/manufacturer/newPurchaseOrders',
      '/manufacturer/newPurchaseOrderDetails',
      '/manufacturer/newCustomerOrders',
      '/manufacturer/newCustomerOrderDetails',
      '/manufacturer/tools/cost-simulator',
      '/manufacturer/tools/notebook-digitization',
      '/manufacturer/demand-forecasting',
      '/manufacturer/complaints',
      '/manufacturer/profile',
      '/manufacturer/settings',
      '/manufacturer/onboarding-status',
      '/manufacturer/newManufacturerChatInbox',
      '/manufacturer/newManufacturerChatConversation',
    ];

    for (const pathname of manufacturerRoutes) {
      assert.equal(
        shouldApplyManufacturerThemeBackground({
          pathname,
          role: 'manufacturer',
          isAdmin: false,
        }),
        true,
        `Expected Manufacturer background to apply on ${pathname}`
      );
    }
  });

  it('applies on shared Notifications and Chat screens only when opened by a Manufacturer', () => {
    assert.equal(
      shouldApplyManufacturerThemeBackground({
        pathname: '/shared/notifications',
        role: 'manufacturer',
        isAdmin: false,
      }),
      true
    );
    assert.equal(
      shouldApplyManufacturerThemeBackground({
        pathname: '/shared/chat',
        role: 'manufacturer',
        isAdmin: false,
      }),
      true
    );
    assert.equal(
      shouldApplyManufacturerThemeBackground({
        pathname: '/shared/notifications',
        role: 'customer',
        isAdmin: false,
      }),
      false
    );
    assert.equal(
      shouldApplyManufacturerThemeBackground({
        pathname: '/shared/notifications',
        role: 'supplier',
        isAdmin: false,
      }),
      false
    );
  });

  it('never applies to Customer, Supplier, Auth, Onboarding, or Super Admin screens', () => {
    const excludedCases = [
      { pathname: '/customer/(tabs)', role: 'customer', isAdmin: false },
      { pathname: '/customer/(tabs)/explore', role: 'customer', isAdmin: false },
      { pathname: '/customer/orders', role: 'customer', isAdmin: false },
      { pathname: '/supplier/(tabs)', role: 'supplier', isAdmin: false },
      { pathname: '/supplier/newSupplierHubDashboard', role: 'supplier', isAdmin: false },
      { pathname: '/supplier/newAddIngredient', role: 'supplier', isAdmin: false },
      { pathname: '/manufacturer/admin-approvals', role: 'manufacturer', isAdmin: false },
      { pathname: '/manufacturer/taste-approvals', role: 'manufacturer', isAdmin: false },
      { pathname: '/manufacturer/(tabs)', role: 'manufacturer', isAdmin: true },
      { pathname: '/manufacturer/(tabs)', role: 'admin', isAdmin: false },
      { pathname: '/shared/notifications', role: 'manufacturer', isAdmin: true },
      { pathname: '/auth/login', role: 'manufacturer', isAdmin: false },
      { pathname: '/onboarding/role-select', role: 'manufacturer', isAdmin: false },
      { pathname: '/', role: 'manufacturer', isAdmin: false },
    ];

    for (const tc of excludedCases) {
      assert.equal(
        shouldApplyManufacturerThemeBackground(tc),
        false,
        `Expected Manufacturer background NOT to apply for ${JSON.stringify(tc)}`
      );
    }
  });
});
