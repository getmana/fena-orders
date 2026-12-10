import Link from 'next/link';

import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const PLACEHOLDER_ROWS = 3;

export const OrderListSkeleton = () => (
  <>
    <p className="sr-only" role="status">
      Loading your orders…
    </p>
    <ul aria-hidden className="divide-y">
      {Array.from({ length: PLACEHOLDER_ROWS }, (_, index) => (
        <li key={index} className="flex flex-col gap-2 py-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-5 w-24" />
        </li>
      ))}
    </ul>
  </>
);

export const NoOrders = () => (
  <div className="flex flex-col items-start gap-3">
    <p role="status">No orders yet.</p>
    <Link href="/" className={buttonVariants({ variant: 'outline' })}>
      Browse products
    </Link>
  </div>
);

type OrderListLoadErrorProps = { onRetry: () => void; retrying: boolean };

export const OrderListLoadError = ({
  onRetry,
  retrying,
}: OrderListLoadErrorProps) => (
  <div role="alert" className="flex flex-col items-start gap-3">
    <p>We couldn&apos;t load your orders.</p>
    <Button variant="outline" disabled={retrying} onClick={onRetry}>
      {retrying ? 'Retrying…' : 'Try again'}
    </Button>
  </div>
);
