'use client';

import { usePathname } from 'next/navigation';

import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { isUnderPath } from '@/lib/paths';
import { CURRENCIES, isCurrency, useCurrencyStore } from '@/stores/currency';
import { useHydrated } from '@/stores/hydration';

/** Checkout and order pages show the customer's own currency, so the display switcher is hidden there. */
const HIDE_CURRENCY_SWITCHER_ON = ['/checkout', '/orders'];

export const CurrencySwitcher = () => {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const currency = useCurrencyStore((s) => s.currency);
  const setCurrency = useCurrencyStore((s) => s.setCurrency);

  if (HIDE_CURRENCY_SWITCHER_ON.some((prefix) => isUnderPath(pathname, prefix)))
    return null;
  // Same footprint as the group below, so nothing shifts when it appears.
  if (!hydrated) return <Skeleton aria-hidden className="h-8 w-27" />;

  return (
    <ToggleGroup
      aria-label="Display currency"
      variant="outline"
      value={[currency]}
      // Pressing the selected item again reports an empty array: ignored, so
      // there is always exactly one currency selected.
      onValueChange={([next]) => {
        if (isCurrency(next)) setCurrency(next);
      }}
    >
      {CURRENCIES.map((code) => (
        <ToggleGroupItem
          key={code}
          value={code}
          className="aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {code}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
};
