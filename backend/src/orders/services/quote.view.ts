import type { Category, Country, Currency } from '../../generated/prisma/enums';
import type { PricingResult } from './order-pricing.service';

export type QuoteLineView = {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: number;
  subtotalMinor: number;
  discountMinor: number;
};

export type QuoteView = {
  currency: Currency;
  deliveryCountry: Country;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  coupon: {
    code: string;
    discountPercentBps: number;
    category: Category | null;
  } | null;
  lines: QuoteLineView[];
};

export const toQuoteView = ({
  customer,
  products,
  coupon,
  priced,
}: PricingResult): QuoteView => ({
  currency: priced.currency,
  deliveryCountry: customer.deliveryCountry,
  vatRateBps: priced.vatRateBps,
  subtotalMinor: priced.subtotalMinor,
  discountMinor: priced.discountMinor,
  vatMinor: priced.vatMinor,
  totalMinor: priced.totalMinor,
  coupon: coupon && {
    code: coupon.code,
    discountPercentBps: coupon.discountPercentBps,
    category: coupon.category,
  },
  lines: priced.lines.map((line, index) => ({
    productId: line.productId,
    productName: products[index].name,
    quantity: line.quantity,
    unitPriceMinor: line.unitPriceMinor,
    subtotalMinor: line.subtotalMinor,
    discountMinor: line.discountMinor,
  })),
});
