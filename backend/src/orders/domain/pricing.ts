import type {
  Category,
  Country,
  Currency,
} from '../../generated/prisma/enums';
import { DomainError } from '../../errors/domain-error';

// Destination standard rates (docs/DECISIONS.md, "Pricing and VAT").
export const VAT_RATE_BPS: Record<Country, number> = { GB: 2000, IE: 2300 };

const BPS_DENOMINATOR = 10_000;

export type PricingLineInput = {
  productId: string;
  category: Category | null;
  quantity: number;
  prices: readonly { currency: Currency; amountMinor: number }[];
};

export type PricingCoupon = {
  discountPercentBps: number;
  category: Category | null; // null = all lines
};

export type PricingInput = {
  currency: Currency;
  deliveryCountry: Country;
  lines: readonly PricingLineInput[];
  coupon?: PricingCoupon;
};

export type PricedLine = {
  productId: string;
  quantity: number;
  unitPriceMinor: number;
  subtotalMinor: number;
  discountMinor: number;
};

export type PricedOrder = {
  currency: Currency;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  lines: PricedLine[];
};

// Inputs are non-negative integers, so `amountMinor * bps` is exact and
// Math.round rounds halves up. The division can't push a value across .5:
// a true .5 is exactly representable, and any other result is at least
// 1/10000 away from it, far more than floating-point error at these sizes.
export const applyBpsHalfUp = (amountMinor: number, bps: number): number =>
  Math.round((amountMinor * bps) / BPS_DENOMINATOR);

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

const isEligible = (line: PricingLineInput, coupon: PricingCoupon): boolean =>
  coupon.category === null || line.category === coupon.category;

const findUnitPrice = (
  line: PricingLineInput,
  currency: Currency,
): number | undefined =>
  line.prices.find((price) => price.currency === currency)?.amountMinor;

// Returns each line's unit price, or throws listing every unpriced product.
const resolveUnitPrices = (
  lines: readonly PricingLineInput[],
  currency: Currency,
): number[] => {
  const unitPrices = lines.map((line) => findUnitPrice(line, currency));
  const productIds = lines
    .filter((_, index) => unitPrices[index] === undefined)
    .map((line) => line.productId);
  if (productIds.length > 0) {
    throw new DomainError('PRICE_NOT_AVAILABLE', { productIds, currency });
  }
  return unitPrices as number[];
};

const assertCouponApplies = (
  lines: readonly PricingLineInput[],
  coupon: PricingCoupon | undefined,
): void => {
  if (coupon && !lines.some((line) => isEligible(line, coupon))) {
    throw new DomainError('COUPON_NOT_APPLICABLE', {
      category: coupon.category,
    });
  }
};

const priceLine = (
  line: PricingLineInput,
  unitPriceMinor: number,
  coupon: PricingCoupon | undefined,
): PricedLine => {
  const subtotalMinor = unitPriceMinor * line.quantity;
  const discountMinor =
    coupon && isEligible(line, coupon)
      ? applyBpsHalfUp(subtotalMinor, coupon.discountPercentBps)
      : 0;
  return {
    productId: line.productId,
    quantity: line.quantity,
    unitPriceMinor,
    subtotalMinor,
    discountMinor,
  };
};

// Coupon ownership and `expired` need the database and are checked by the
// caller; request validation (quantity, repeated ids) belongs to the API layer.
export const priceOrder = ({
  currency,
  deliveryCountry,
  lines,
  coupon,
}: PricingInput): PricedOrder => {
  const unitPrices = resolveUnitPrices(lines, currency);
  assertCouponApplies(lines, coupon);

  const pricedLines = lines.map((line, index) =>
    priceLine(line, unitPrices[index], coupon),
  );
  const subtotalMinor = sum(pricedLines.map((line) => line.subtotalMinor));
  const discountMinor = sum(pricedLines.map((line) => line.discountMinor));
  const vatRateBps = VAT_RATE_BPS[deliveryCountry];
  // VAT once per order, on the discounted net.
  const vatMinor = applyBpsHalfUp(subtotalMinor - discountMinor, vatRateBps);

  return {
    currency,
    vatRateBps,
    subtotalMinor,
    discountMinor,
    vatMinor,
    totalMinor: subtotalMinor - discountMinor + vatMinor,
    lines: pricedLines,
  };
};
