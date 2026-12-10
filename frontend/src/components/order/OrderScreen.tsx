'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

import { OrderDetails } from '@/components/order/OrderDetails';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDeadlinePassed } from '@/hooks/use-clock';
import { useOrder } from '@/hooks/use-order';
import { isOrderNotFound } from '@/lib/order-status';

const OrderSkeleton = () => (
  <div className="flex flex-col gap-3">
    <p>Loading order…</p>
    <div aria-hidden className="flex flex-col gap-3">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-9 w-full max-w-sm" />
      <Skeleton className="h-40 w-full" />
    </div>
  </div>
);

/**
 * The order page. It owns the order query and the deadline timer, so reaching
 * the deadline re-renders the query's owner and starts polling (use-clock.ts).
 */
export const OrderScreen = ({ id }: { id: string }) => {
  const query = useOrder(id);
  const order = query.data;
  const deadlinePassed = useDeadlinePassed(order?.expiresAt);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // On load and on arrival from checkout.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const renderContent = () => {
    // Data first: a failed background refetch keeps showing the last order.
    if (order)
      return <OrderDetails order={order} deadlinePassed={deadlinePassed} />;
    if (query.isPending) return <OrderSkeleton />;
    if (isOrderNotFound(query.error))
      return <p>We couldn&apos;t find this order.</p>;
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>We couldn&apos;t load this order.</p>
        <Button
          variant="outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? 'Retrying…' : 'Try again'}
        </Button>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-semibold break-all"
      >
        Order {id}
      </h1>
      {renderContent()}
      {/* The orders list is looked up by email, which this page doesn't know. */}
      <Link href="/orders" className="self-start underline underline-offset-4">
        All orders
      </Link>
    </div>
  );
};
