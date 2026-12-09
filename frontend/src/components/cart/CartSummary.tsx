import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';
import type { ApiCurrency } from '@/lib/api/types';
import { formatMoney } from '@/lib/money';

type CartSummaryProps = {
  subtotalMinor: number;
  currency: ApiCurrency;
  /** Names of cart products with no price in `currency`. */
  unpricedNames: readonly string[];
};

const unpricedText = (names: readonly string[], currency: ApiCurrency) =>
  names.length === 1
    ? `1 item isn't sold in ${currency} and isn't included: ${names[0]}.`
    : `${names.length} items aren't sold in ${currency} and aren't included: ${names.join(', ')}.`;

export const CartSummary = ({
  subtotalMinor,
  currency,
  unpricedNames,
}: CartSummaryProps) => (
  <section
    aria-labelledby="cart-summary-heading"
    className="flex flex-col gap-3 rounded-xl border p-4"
  >
    <h2 id="cart-summary-heading" className="text-lg font-semibold">
      Summary
    </h2>
    <p className="flex flex-wrap items-baseline justify-between gap-2">
      <span>Estimated subtotal (excl. VAT)</span>
      <span className="text-lg font-semibold">
        {formatMoney(subtotalMinor, currency)}
      </span>
    </p>
    {unpricedNames.length > 0 && (
      <p className="text-sm">{unpricedText(unpricedNames, currency)}</p>
    )}
    <p className="text-sm text-muted-foreground">
      Discounts, VAT, stock and the final total in your account&apos;s currency
      are confirmed at checkout.
    </p>
    <Link href="/checkout" className={buttonVariants({ size: 'lg' })}>
      Proceed to checkout
    </Link>
  </section>
);
