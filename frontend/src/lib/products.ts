import type { ApiCurrency, ProductPrice, ProductView } from '@/lib/api/types';

/** Up to this many units left, the catalog says "Only N left". */
const LOW_STOCK_THRESHOLD = 5;

type StockFields = Pick<ProductView, 'inStock' | 'allowSellingWhenOutOfStock'>;

/** Stock as a catalog hint; order creation re-checks it. */
export const availabilityLabel = ({
  inStock,
  allowSellingWhenOutOfStock,
}: StockFields): string => {
  if (inStock > LOW_STOCK_THRESHOLD) return 'In stock';
  if (inStock > 0) return `Only ${inStock} left`;
  return allowSellingWhenOutOfStock ? 'Available on backorder' : 'Out of stock';
};

export const canBeOrdered = ({
  inStock,
  allowSellingWhenOutOfStock,
}: StockFields): boolean => inStock > 0 || allowSellingWhenOutOfStock;

/** The product's price in `currency`, or `undefined` if it isn't sold in it. */
export const priceIn = (
  prices: readonly ProductPrice[],
  currency: ApiCurrency,
): ProductPrice | undefined =>
  prices.find((price) => price.currency === currency);
