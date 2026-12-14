import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canManufacturerMarkAvailable,
  evaluateNotifyMeSubscription,
  evaluateProductAvailability,
  planBackInStockNotifications,
  validateCartAvailability,
} from './newOutOfStockRules';

describe('Out of Stock Management rules', () => {
  it('marks Chicken Pickle Out of Stock when manually toggled even if finished lots exist', () => {
    const result = evaluateProductAvailability({
      isAvailable: false,
      manualOutOfStock: true,
      hasTrackedFinishedLots: true,
      saleableFinishedJars: 40,
    });
    assert.equal(result.isAvailable, false);
    assert.equal(result.reason, 'MANUAL_OUT_OF_STOCK');
    assert.equal(result.statusLabel, 'OUT OF STOCK');
  });

  it('automatically marks product Out of Stock when tracked finished stock drops to zero', () => {
    const result = evaluateProductAvailability({
      isAvailable: true,
      manualOutOfStock: false,
      hasTrackedFinishedLots: true,
      saleableFinishedJars: 0,
    });
    assert.equal(result.isAvailable, false);
    assert.equal(result.reason, 'STOCK_ZERO');
    assert.equal(result.statusLabel, 'OUT OF STOCK');
  });

  it('keeps product Available when not manually out of stock and finished stock is positive', () => {
    const result = evaluateProductAvailability({
      isAvailable: true,
      manualOutOfStock: false,
      hasTrackedFinishedLots: true,
      saleableFinishedJars: 12,
    });
    assert.equal(result.isAvailable, true);
    assert.equal(result.reason, 'AVAILABLE');
    assert.equal(result.statusLabel, 'AVAILABLE');
  });

  it('blocks Manufacturer from marking product Available if tracked finished stock is zero', () => {
    const check = canManufacturerMarkAvailable({
      productName: 'Chicken Pickle',
      hasTrackedFinishedLots: true,
      saleableFinishedJars: 0,
    });
    assert.equal(check.allowed, false);
    assert.match(check.error ?? '', /0 saleable finished jars/i);
  });

  it('allows Manufacturer to mark product Available when saleable finished stock exists', () => {
    const check = canManufacturerMarkAvailable({
      productName: 'Chicken Pickle',
      hasTrackedFinishedLots: true,
      saleableFinishedJars: 25,
    });
    assert.equal(check.allowed, true);
    assert.equal(check.error, undefined);
  });

  it('blocks cart checkout when an already-added product is later marked Out of Stock', () => {
    const validation = validateCartAvailability(
      [
        {
          productId: 'p-chicken',
          name: 'Chicken Pickle',
          sizeLabel: '250 g',
          quantity: 1,
        },
        {
          productId: 'p-avakaya',
          name: 'Andhra Avakaya',
          sizeLabel: '500 g',
          quantity: 2,
        },
      ],
      [
        {
          id: 'p-chicken',
          name: 'Chicken Pickle',
          isAvailable: false,
          manualOutOfStock: true,
        },
        {
          id: 'p-avakaya',
          name: 'Andhra Avakaya',
          isAvailable: true,
          manualOutOfStock: false,
        },
      ]
    );

    assert.equal(validation.valid, false);
    assert.equal(validation.unavailableItems.length, 1);
    assert.equal(validation.unavailableItems[0].productId, 'p-chicken');
    assert.match(validation.summaryMessage ?? '', /Chicken Pickle is currently Out of Stock/i);
  });

  it('blocks combo pack in cart when any included pickle is Out of Stock', () => {
    const validation = validateCartAvailability(
      [
        {
          productId: 'combo-andhra-trio',
          name: 'Andhra Trio Combo',
          sizeLabel: 'Combo Pack',
          quantity: 1,
        },
      ],
      [
        { id: 'p-avakaya', name: 'Andhra Avakaya', isAvailable: true },
        { id: 'p-gongura', name: 'Gongura Pickle', isAvailable: false, manualOutOfStock: true },
      ],
      (productId) => (productId === 'combo-andhra-trio' ? ['p-avakaya', 'p-gongura'] : null)
    );

    assert.equal(validation.valid, false);
    assert.equal(validation.unavailableItems.length, 1);
    assert.match(validation.unavailableItems[0].reason, /Gongura Pickle/);
  });

  it('prevents duplicate active Notify Me subscriptions for the same customer and product', () => {
    const existing = [
      { id: 'sub-1', userId: 'cust-1', productId: 'p-chicken', status: 'SUBSCRIBED' as const },
      { id: 'sub-2', userId: 'cust-2', productId: 'p-chicken', status: 'NOTIFIED' as const },
    ];

    const dup = evaluateNotifyMeSubscription(existing, 'cust-1', 'p-chicken');
    assert.equal(dup.duplicate, true);
    assert.equal(dup.existingId, 'sub-1');

    const resubscribe = evaluateNotifyMeSubscription(existing, 'cust-2', 'p-chicken');
    assert.equal(resubscribe.duplicate, false);
  });

  it('notifies only SUBSCRIBED customers once and ignores already NOTIFIED rows', () => {
    const plan = planBackInStockNotifications(
      [
        { id: 'sub-1', userId: 'cust-1', productId: 'p-chicken', status: 'SUBSCRIBED' },
        { id: 'sub-2', userId: 'cust-1', productId: 'p-chicken', status: 'SUBSCRIBED' },
        { id: 'sub-3', userId: 'cust-2', productId: 'p-chicken', status: 'NOTIFIED' },
        { id: 'sub-4', userId: 'cust-3', productId: 'p-chicken', status: 'SUBSCRIBED' },
        { id: 'sub-5', userId: 'cust-4', productId: 'p-mango', status: 'SUBSCRIBED' },
      ],
      'p-chicken',
      'Chicken Pickle'
    );

    assert.equal(plan.notifications.length, 2);
    assert.deepEqual(
      plan.notifications.map((n) => n.userId),
      ['cust-1', 'cust-3']
    );
    assert.equal(
      plan.notifications[0].body,
      'Good news! Chicken Pickle is back in stock. You can now order it from PicklePro.'
    );
    assert.deepEqual(plan.subscriptionIdsToMarkNotified, ['sub-1', 'sub-2', 'sub-3'].filter((x) => x !== 'sub-3').concat(['sub-4']));
  });
});
