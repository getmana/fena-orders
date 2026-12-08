import { randomUUID } from 'node:crypto';
import type {
  Coupon,
  Customer,
  Prisma,
  PrismaClient,
  Product,
} from '../../../src/generated/prisma/client';
import type { Currency } from '../../../src/generated/prisma/enums';

// Each factory builds a valid row with unique ids, emails and codes; tests
// override only the fields their scenario is about.

const DEFAULT_STOCK = 10;
const DEFAULT_PRICE_GBP_MINOR = 10_000; // £100.00
const DEFAULT_COUPON_BPS = 1_000; // 10%

const uniqueSuffix = (): string => randomUUID().slice(0, 8);

export const createCustomer = (
  prisma: PrismaClient,
  overrides: Partial<Prisma.CustomerUncheckedCreateInput> = {},
): Promise<Customer> => {
  const suffix = uniqueSuffix();
  return prisma.customer.create({
    data: {
      id: `customer-${suffix}`,
      name: 'Test Customer',
      email: `customer-${suffix}@example.com`,
      deliveryCountry: 'GB',
      orderCurrency: 'GBP',
      ...overrides,
    },
  });
};

// Omit Prisma's own `prices` (a nested write): intersecting it with the
// simpler shape below would merge the two types.
type ProductOverrides = Partial<
  Omit<Prisma.ProductUncheckedCreateInput, 'prices'>
> & {
  /** One row per currency; omit a currency to leave the product unsold in it. */
  prices?: Partial<Record<Currency, number>>;
};

export const createProduct = (
  prisma: PrismaClient,
  {
    prices = { GBP: DEFAULT_PRICE_GBP_MINOR },
    ...overrides
  }: ProductOverrides = {},
): Promise<Product> => {
  const suffix = uniqueSuffix();
  return prisma.product.create({
    data: {
      id: `product-${suffix}`,
      name: `Test product ${suffix}`,
      shortDescription: 'A product created by a test',
      inStock: DEFAULT_STOCK,
      allowSellingWhenOutOfStock: false,
      category: null,
      ...overrides,
      prices: {
        create: Object.entries(prices).map(([currency, amountMinor]) => ({
          currency: currency as Currency,
          amountMinor,
        })),
      },
    },
  });
};

export const createCoupon = (
  prisma: PrismaClient,
  customerId: string,
  overrides: Partial<
    Omit<Prisma.CouponUncheckedCreateInput, 'customerId'>
  > = {},
): Promise<Coupon> =>
  prisma.coupon.create({
    data: {
      customerId,
      code: `TEST${uniqueSuffix().toUpperCase()}`,
      discountPercentBps: DEFAULT_COUPON_BPS,
      category: null,
      ...overrides,
    },
  });
