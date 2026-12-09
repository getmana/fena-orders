import type { ApiCurrency, ProductView } from '@/lib/api/types';
import { priceIn } from '@/lib/products';
import type { CartItem } from '@/stores/cart';

export type EstimatedLine = {
  productId: string;
  unitMinor: number;
  lineSubtotalMinor: number;
};

export type CartEstimate = {
  lines: EstimatedLine[];
  subtotalMinor: number;
  /** Cart lines whose product has no price in the currency; left out of the subtotal. */
  unpricedProductIds: string[];
};

/**
 * Pre-checkout estimate in the display currency, excl. VAT, with no discounts.
 * Items whose product isn't in `products` are skipped (the cart page prunes them).
 */
export const estimateCart = (
  items: readonly CartItem[],
  products: readonly ProductView[],
  currency: ApiCurrency,
): CartEstimate => {
  const productsById = new Map(
    products.map((product) => [product.id, product]),
  );
  const lines: EstimatedLine[] = [];
  const unpricedProductIds: string[] = [];

  for (const { productId, quantity } of items) {
    const product = productsById.get(productId);
    if (!product) continue;
    const price = priceIn(product.prices, currency);
    if (!price) {
      unpricedProductIds.push(productId);
      continue;
    }
    // Integer minor units only, no division or rounding (DECISIONS, "Pricing and VAT" #5).
    lines.push({
      productId,
      unitMinor: price.amountMinor,
      lineSubtotalMinor: price.amountMinor * quantity,
    });
  }

  const subtotalMinor = lines.reduce(
    (sum, line) => sum + line.lineSubtotalMinor,
    0,
  );
  return { lines, subtotalMinor, unpricedProductIds };
};
