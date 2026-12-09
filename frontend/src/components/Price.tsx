'use client';

import { Skeleton } from '@/components/ui/skeleton';
import type { ProductPrice } from '@/lib/api/types';
import { formatMoney } from '@/lib/money';
import { priceIn } from '@/lib/products';
import { useCurrencyStore } from '@/stores/currency';
import { useHydrated } from '@/stores/hydration';

/** The price in the display currency. Until the stores are restored, a skeleton, never the default currency. */
export const Price = ({ prices }: { prices: readonly ProductPrice[] }) => {
  const hydrated = useHydrated();
  const currency = useCurrencyStore((s) => s.currency);

  // h-7 = the line height of text-lg below, so nothing shifts when it appears.
  if (!hydrated) return <Skeleton aria-hidden className="h-7 w-36" />;

  const price = priceIn(prices, currency);
  if (!price) {
    return (
      <p className="text-sm leading-7 text-muted-foreground">
        Not sold in {currency}
      </p>
    );
  }

  return (
    <p>
      <span className="text-lg font-semibold">
        {formatMoney(price.amountMinor, price.currency)}
      </span>{' '}
      <span className="text-sm text-muted-foreground">excl. VAT</span>
    </p>
  );
};
