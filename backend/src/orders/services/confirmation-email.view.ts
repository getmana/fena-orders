import type { Prisma } from '../../generated/prisma/client';
import type { Country, Currency } from '../../generated/prisma/enums';

// Everything the email shows, read when the job runs: the order's own
// snapshot, and the customer's current name and email (docs/DECISIONS.md,
// "Orders" #3).
export const CONFIRMATION_EMAIL_SELECT = {
  id: true,
  currency: true,
  deliveryCountry: true,
  vatRateBps: true,
  couponCode: true,
  couponPercentBps: true,
  couponCategory: true,
  subtotalMinor: true,
  discountMinor: true,
  vatMinor: true,
  totalMinor: true,
  items: {
    select: {
      productName: true,
      quantity: true,
      unitPriceMinor: true,
      subtotalMinor: true,
      discountMinor: true,
    },
    orderBy: { productId: 'asc' },
  },
  customer: { select: { name: true, email: true } },
} satisfies Prisma.OrderSelect;

type ConfirmationEmailRow = Prisma.OrderGetPayload<{
  select: typeof CONFIRMATION_EMAIL_SELECT;
}>;

/** The email's content; the processor adds the idempotency key. */
export type ConfirmationEmail = { to: string; subject: string; text: string };

const LOCALE_BY_COUNTRY: Record<Country, string> = {
  GB: 'en-GB',
  IE: 'en-IE',
};

const BPS_PER_UNIT = 10_000;
const MAX_PERCENT_FRACTION_DIGITS = 2;

// Display only: every amount was computed and stored when the order was
// priced. The divisor comes from the currency's minor-unit digits (2 for GBP
// and EUR), not from a hard-coded 100.
const formatMoney = (
  amountMinor: number,
  currency: Currency,
  locale: string,
): string => {
  const format = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(amountMinor / 10 ** digits);
};

const formatBps = (bps: number, locale: string): string =>
  new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: MAX_PERCENT_FRACTION_DIGITS,
  }).format(bps / BPS_PER_UNIT);

export const toConfirmationEmail = (
  row: ConfirmationEmailRow,
): ConfirmationEmail => {
  const locale = LOCALE_BY_COUNTRY[row.deliveryCountry];
  const money = (amountMinor: number) =>
    formatMoney(amountMinor, row.currency, locale);

  const lines = row.items.map((item) => {
    const line = `- ${item.quantity} × ${item.productName} (${money(item.unitPriceMinor)} each): ${money(item.subtotalMinor)}`;
    return item.discountMinor > 0
      ? `${line}, discount −${money(item.discountMinor)}`
      : line;
  });

  // The coupon snapshot is all-or-nothing (CHECK constraint).
  const coupon =
    row.couponCode !== null && row.couponPercentBps !== null
      ? `Coupon: ${row.couponCode}, ${formatBps(row.couponPercentBps, locale)} off ${row.couponCategory ?? 'all products'}`
      : null;

  const totals = [
    `Subtotal (excl. VAT): ${money(row.subtotalMinor)}`,
    ...(row.discountMinor > 0
      ? [`Discount: −${money(row.discountMinor)}`]
      : []),
    `VAT (${formatBps(row.vatRateBps, locale)}): ${money(row.vatMinor)}`,
    `Total paid: ${money(row.totalMinor)}`,
  ];

  const text = [
    `Hello ${row.customer.name},`,
    '',
    `Thank you for your order. Your payment was received and order ${row.id} is confirmed.`,
    '',
    'Items:',
    ...lines,
    '',
    ...(coupon ? [coupon, ''] : []),
    ...totals,
  ].join('\n');

  return {
    to: row.customer.email,
    subject: `Your order is confirmed (${row.id})`,
    text,
  };
};
