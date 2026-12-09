/** Backend enum `Currency` (prisma/schema.prisma). */
export type ApiCurrency = 'GBP' | 'EUR';

/** Backend enum `Category` (prisma/schema.prisma); a product may have none. */
export type Category = 'furniture' | 'electronics';

export type ProductPrice = { currency: ApiCurrency; amountMinor: number };

/** `ProductView` in backend/src/products/services/products.service.ts. */
export type ProductView = {
  id: string;
  name: string;
  shortDescription: string;
  category: Category | null;
  /** May be negative: a backorder. */
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  /** One entry per currency the product is sold in, ordered by currency. Amounts exclude VAT. */
  prices: ProductPrice[];
};
