'use client';

import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCartStore } from '@/stores/cart';
import { useHydrated } from '@/stores/hydration';

const itemsLabel = (count: number) =>
  `${count} ${count === 1 ? 'item' : 'items'}`;

// A link styled with buttonVariants, as the shadcn Base UI docs prescribe: a
// Base UI Button rendered as a link would get role="button" and lose link semantics.
export const CartLink = () => {
  const hydrated = useHydrated();
  const lineCount = useCartStore((s) => s.items.length);

  return (
    <Link
      href="/cart"
      className={buttonVariants({ variant: 'outline' })}
      // Starts with the visible text "Cart" (WCAG 2.5.3, label in name).
      aria-label={hydrated ? `Cart, ${itemsLabel(lineCount)}` : 'Cart'}
    >
      Cart
      {hydrated ? (
        <Badge>{lineCount}</Badge>
      ) : (
        <Skeleton aria-hidden className="h-5 w-5.5 rounded-4xl" />
      )}
    </Link>
  );
};
