import Link from 'next/link';
import type { Ref } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const PLACEHOLDER_LINES = 3;

/** Shown until the cart is restored and the products are loaded, never "Your cart is empty". */
export const CartSkeleton = () => (
  <>
    <p className="sr-only" role="status">
      Loading your cart…
    </p>
    <div aria-hidden className="flex flex-col gap-6">
      <ul className="divide-y">
        {Array.from({ length: PLACEHOLDER_LINES }, (_, index) => (
          <li key={index} className="flex flex-col gap-2 py-4">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-8 w-48" />
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3 rounded-xl border p-4">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-7 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </div>
  </>
);

/** `headingRef`: focus lands here after the last line is removed (cart page). */
export const EmptyCart = ({
  headingRef,
}: {
  headingRef?: Ref<HTMLHeadingElement>;
}) => (
  <div className="flex flex-col items-start gap-3">
    <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
      Your cart is empty
    </h2>
    <p>Add a product from the catalog to start an order.</p>
    <Link href="/" className={buttonVariants({ variant: 'outline' })}>
      Browse products
    </Link>
  </div>
);

type CartLoadErrorProps = { onRetry: () => void; retrying: boolean };

/** The product list didn't load. The cart is left as it is (nothing is pruned). */
export const CartLoadError = ({ onRetry, retrying }: CartLoadErrorProps) => (
  <div role="alert" className="flex flex-col items-start gap-3">
    <p>We couldn&apos;t load your cart&apos;s products.</p>
    <Button variant="outline" disabled={retrying} onClick={onRetry}>
      {retrying ? 'Retrying…' : 'Retry'}
    </Button>
  </div>
);
