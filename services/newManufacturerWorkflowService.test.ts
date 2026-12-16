import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeManufacturerWorkflowState,
  WorkflowDerivationInput,
} from './newManufacturerWorkflowRules';

function baseInput(overrides: Partial<WorkflowDerivationInput> = {}): WorkflowDerivationInput {
  return {
    openRequirementsCount: 0,
    acceptedRequirementsCount: 0,
    totalPurchaseOrdersCount: 0,
    awaitingReceivingCount: 0,
    receivedOrdersCount: 0,
    rawAvailableKg: 0,
    rawReservedKg: 0,
    rawTotalAcceptedKg: 0,
    rawLotsCount: 0,
    lowStockIngredientCount: 0,
    verifiedBatchesCount: 0,
    activeProductionBatchesCount: 0,
    completedProductionBatchesCount: 0,
    preservingBatchesCount: 0,
    readyForQaCount: 0,
    releasedBatchesCount: 0,
    finishedSaleableJars: 0,
    finishedSaleableKg: 0,
    availableCatalogProductsCount: 0,
    totalCatalogProductsCount: 56,
    actualProductionOutputKg: 0,
    plannedProductionKg: 0,
    ...overrides,
  };
}

describe('Manufacturer 8-Step Workflow Progression & Dependency Rules', () => {
  it('starts on Step 1 when no procurement requests or inventory exist, with downstream steps Blocked', () => {
    const state = computeManufacturerWorkflowState(baseInput());
    assert.equal(state.steps.length, 8);
    assert.equal(state.currentStepNumber, 1);
    assert.equal(state.steps[0].status, 'Not Started');
    assert.equal(state.steps[1].status, 'Blocked');
    assert.equal(state.steps[2].status, 'Blocked');
    assert.equal(state.steps[4].status, 'Blocked');
    assert.equal(state.steps[5].status, 'Blocked');
    assert.equal(state.steps[6].status, 'Blocked');
    assert.equal(state.steps[7].status, 'Blocked');
  });

  it('blocks Step 5 Production until raw stock and recipe verification are ready', () => {
    const stockOnly = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 50,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 0,
      })
    );
    // Step 4 should require verification and Step 5 should be Pending Verification
    assert.equal(stockOnly.steps[2].status, 'Completed');
    assert.equal(stockOnly.steps[3].status, 'Pending Verification');
    assert.equal(stockOnly.steps[4].status, 'Pending Verification');
    assert.equal(stockOnly.steps[4].dependencyMet, false);
    assert.equal(stockOnly.currentStepNumber, 4);

    // Once recipe is verified, Step 4 completes and Step 5 becomes dependencyMet
    const verifiedAndReady = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 1,
        receivedOrdersCount: 1,
        rawAvailableKg: 50,
        rawTotalAcceptedKg: 50,
        rawLotsCount: 2,
        verifiedBatchesCount: 1,
      })
    );
    assert.equal(verifiedAndReady.steps[3].status, 'Completed');
    assert.equal(verifiedAndReady.steps[4].dependencyMet, true);
    assert.equal(verifiedAndReady.steps[4].status, 'Not Started');
    assert.equal(verifiedAndReady.currentStepNumber, 5);
  });

  it('marks all 8 steps completed when finished stock is released to Customer Explore', () => {
    const completed = computeManufacturerWorkflowState(
      baseInput({
        totalPurchaseOrdersCount: 2,
        receivedOrdersCount: 2,
        rawAvailableKg: 45,
        rawTotalAcceptedKg: 95,
        rawLotsCount: 4,
        verifiedBatchesCount: 2,
        releasedBatchesCount: 1,
        finishedSaleableJars: 80,
        finishedSaleableKg: 40,
        availableCatalogProductsCount: 54,
        totalCatalogProductsCount: 56,
        actualProductionOutputKg: 50,
        plannedProductionKg: 50,
      })
    );
    assert.equal(completed.completedCount, 8);
    assert.equal(completed.overallProgressPct, 100);
    assert.equal(completed.steps[7].status, 'Completed');
  });
});
