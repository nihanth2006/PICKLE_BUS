import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getProductCartItem,
  getProductCartQuantity,
  shouldDisplayStepper,
  computeNextCartQuantity,
} from './newCartStepperRules';
import { CartItem } from '@/types';

test('getProductCartItem returns undefined when product is not in cart', () => {
  const cart: CartItem[] = [
    {
      productId: 'p-1',
      name: 'Lemon Pickle',
      maker: 'Godavari',
      sizeLabel: '250 g',
      unitPrice: 199,
      quantity: 1,
      image: '/img1.png',
    },
  ];

  const item = getProductCartItem(cart, { id: 'p-2', weightLabel: '250 g' });
  assert.equal(item, undefined);
  assert.equal(getProductCartQuantity(cart, { id: 'p-2', weightLabel: '250 g' }), 0);
  assert.equal(shouldDisplayStepper(0), false);
});

test('getProductCartItem matches item with exact weightLabel', () => {
  const cart: CartItem[] = [
    {
      productId: 'p-1',
      name: 'Gongura Pickle',
      maker: 'Godavari',
      sizeLabel: '500 g',
      unitPrice: 280,
      quantity: 2,
      image: '/img1.png',
    },
    {
      productId: 'p-1',
      name: 'Gongura Pickle',
      maker: 'Godavari',
      sizeLabel: '250 g',
      unitPrice: 149,
      quantity: 3,
      image: '/img1.png',
    },
  ];

  const item = getProductCartItem(cart, { id: 'p-1', weightLabel: '250 g' });
  assert.ok(item);
  assert.equal(item.sizeLabel, '250 g');
  assert.equal(item.quantity, 3);
  assert.equal(getProductCartQuantity(cart, { id: 'p-1', weightLabel: '250 g' }), 3);
  assert.equal(shouldDisplayStepper(3), true);
});

test('computeNextCartQuantity handles increment and decrement properly', () => {
  // 0 -> 1 (+ Add)
  assert.equal(computeNextCartQuantity(0, 1), 1);

  // 1 -> 2 (+ pressed)
  assert.equal(computeNextCartQuantity(1, 1), 2);

  // 2 -> 3 (+ pressed)
  assert.equal(computeNextCartQuantity(2, 1), 3);

  // 3 -> 2 (- pressed)
  assert.equal(computeNextCartQuantity(3, -1), 2);

  // 2 -> 1 (- pressed)
  assert.equal(computeNextCartQuantity(2, -1), 1);

  // 1 -> 0 (- pressed on 1, reverts to + Add)
  assert.equal(computeNextCartQuantity(1, -1), 0);

  // Respects maxAvailable stock limit
  assert.equal(computeNextCartQuantity(5, 1, 5), 5);
});
