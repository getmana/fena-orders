import type {
  Category,
  Country,
  Currency,
} from '../../generated/prisma/enums';
import { DomainError } from '../../errors/domain-error';
import {
  priceOrder,
  type PricingCoupon,
  type PricingInput,
  type PricingLineInput,
} from './pricing';

const ALL_CURRENCIES: Currency[] = ['GBP', 'EUR'];

// Same amount in every listed currency.
const line = (
  productId: string,
  category: Category | null,
  amountMinor: number,
  quantity: number,
  currencies: Currency[] = ALL_CURRENCIES,
): PricingLineInput => ({
  productId,
  category,
  quantity,
  prices: currencies.map((currency) => ({ currency, amountMinor })),
});

const CART_A: PricingLineInput[] = [
  line('sofa', 'furniture', 10000, 2),
  line('lamp', 'electronics', 5000, 1),
  line('mug', null, 1000, 1),
];

const FURNITURE_15: PricingCoupon = {
  discountPercentBps: 1500,
  category: 'furniture',
};
const ALL_10: PricingCoupon = { discountPercentBps: 1000, category: null };
const ALL_15: PricingCoupon = { discountPercentBps: 1500, category: null };

const expectDomainError = (
  run: () => unknown,
  code: DomainError['code'],
): DomainError => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
    return error as DomainError;
  }
  throw new Error(`expected DomainError ${code}`);
};

describe('priceOrder', () => {
  type Case = {
    name: string;
    country: Country;
    currency: Currency;
    lines: PricingLineInput[];
    coupon?: PricingCoupon;
    discount: number;
    vat: number;
    total: number;
  };

  const cases: Case[] = [
    {
      name: 'cart A, GB, GBP, 15% furniture coupon',
      country: 'GB',
      currency: 'GBP',
      lines: CART_A,
      coupon: FURNITURE_15,
      discount: 3000,
      vat: 4600,
      total: 27600,
    },
    {
      name: 'cart A, IE, EUR, 15% furniture coupon',
      country: 'IE',
      currency: 'EUR',
      lines: CART_A,
      coupon: FURNITURE_15,
      discount: 3000,
      vat: 5290,
      total: 28290,
    },
    {
      name: 'cart A, GB, EUR: VAT follows country, not currency',
      country: 'GB',
      currency: 'EUR',
      lines: CART_A,
      coupon: FURNITURE_15,
      discount: 3000,
      vat: 4600,
      total: 27600,
    },
    {
      name: 'cart A, GB, GBP, 10% coupon with null category',
      country: 'GB',
      currency: 'GBP',
      lines: CART_A,
      coupon: ALL_10,
      discount: 2600,
      vat: 4680,
      total: 28080,
    },
    {
      name: 'discount 154.5 rounds up',
      country: 'GB',
      currency: 'GBP',
      lines: [line('chair', 'furniture', 1030, 1)],
      coupon: ALL_15,
      discount: 155,
      vat: 175,
      total: 1050,
    },
    {
      name: 'VAT 264.5 rounds up',
      country: 'IE',
      currency: 'EUR',
      lines: [line('chair', 'furniture', 1150, 1)],
      discount: 0,
      vat: 265,
      total: 1415,
    },
    {
      name: 'VAT once per order, not per line',
      country: 'IE',
      currency: 'EUR',
      lines: [line('a', null, 102, 1), line('b', null, 102, 1)],
      discount: 0,
      vat: 47,
      total: 251,
    },
  ];

  it.each(cases)(
    '$name',
    ({ country, currency, lines, coupon, discount, vat, total }) => {
      const input: PricingInput = {
        currency,
        deliveryCountry: country,
        lines,
        coupon,
      };

      const order = priceOrder(input);

      expect(order.discountMinor).toBe(discount);
      expect(order.vatMinor).toBe(vat);
      expect(order.totalMinor).toBe(total);
    },
  );

  it('discounts only the lines matching the coupon category', () => {
    const order = priceOrder({
      currency: 'GBP',
      deliveryCountry: 'GB',
      lines: CART_A,
      coupon: FURNITURE_15,
    });

    expect(
      order.lines.map(({ productId, discountMinor }) => [
        productId,
        discountMinor,
      ]),
    ).toEqual([
      ['sofa', 3000],
      ['lamp', 0],
      ['mug', 0],
    ]);
  });

  it('rejects every product without a price in the currency', () => {
    const error = expectDomainError(
      () =>
        priceOrder({
          currency: 'EUR',
          deliveryCountry: 'IE',
          lines: [
            line('gbp-only-1', 'furniture', 1000, 1, ['GBP']),
            line('both', 'furniture', 1000, 1),
            line('gbp-only-2', null, 1000, 1, ['GBP']),
          ],
        }),
      'PRICE_NOT_AVAILABLE',
    );

    expect(error.details?.productIds).toEqual(['gbp-only-1', 'gbp-only-2']);
  });

  it('rejects a coupon that matches no line', () => {
    expectDomainError(
      () =>
        priceOrder({
          currency: 'GBP',
          deliveryCountry: 'GB',
          lines: [line('sofa', 'furniture', 10000, 1)],
          coupon: { discountPercentBps: 1500, category: 'electronics' },
        }),
      'COUPON_NOT_APPLICABLE',
    );
  });
});
