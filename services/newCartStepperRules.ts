import { CartItem, CustomerProduct } from '@/types';

/**
 * Finds the corresponding cart item for a product tile.
 * Prefers the item matching the product's display weightLabel,
 * and falls back to any existing size of the same product.
 */
export function getProductCartItem(
  cart: CartItem[],
  product: Pick<CustomerProduct, 'id' | 'weightLabel'>
): CartItem | undefined {
  const matching = cart.filter((item) => item.productId === product.id);
  if (matching.length === 0) return undefined;
  return (
    matching.find((item) => item.sizeLabel === product.weightLabel) ??
    matching[0]
  );
}

/**
 * Returns the current quantity of this product in cart (0 if not in cart).
 */
export function getProductCartQuantity(
  cart: CartItem[],
  product: Pick<CustomerProduct, 'id' | 'weightLabel'>
): number {
  const item = getProductCartItem(cart, product);
  return item ? Math.max(0, item.quantity) : 0;
}

/**
 * Determines whether the product card should display the "+ Add" button
 * or the interactive quantity stepper "[- qty +]".
 */
export function shouldDisplayStepper(cartQty: number): boolean {
  return cartQty > 0;
}

/**
 * Computes next quantity when stepping up or down, respecting bounds.
 */
export function computeNextCartQuantity(
  currentQty: number,
  delta: number,
  maxAvailable?: number
): number {
  const target = currentQty + delta;
  if (target <= 0) return 0;
  if (maxAvailable !== undefined && target > maxAvailable) {
    return currentQty;
  }
  return target;
}
