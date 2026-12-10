'use client';

import { useEffect, useRef, useState } from 'react';

import { EmailForm } from '@/components/EmailForm';
import { OrderList } from '@/components/orders/OrderList';
import {
  NoOrders,
  OrderListLoadError,
  OrderListSkeleton,
} from '@/components/orders/OrderListStates';
import { useOrders } from '@/hooks/use-orders';
import { describeOrderListError } from '@/lib/order-list';

/**
 * "Your orders". The email lives in component state, never in the page URL, so
 * it stays out of browser history (DECISIONS, "Known limitations").
 */
export const OrdersScreen = () => {
  const [email, setEmail] = useState('');
  const query = useOrders(email);
  const emailRef = useRef<HTMLInputElement>(null);

  const problem = query.isError ? describeOrderListError(query.error) : null;
  const emailError =
    problem && 'emailError' in problem ? problem.emailError : undefined;

  // Each new failure about the email puts focus back on the field.
  const { errorUpdatedAt } = query;
  useEffect(() => {
    if (errorUpdatedAt !== 0 && emailError) emailRef.current?.focus();
  }, [errorUpdatedAt, emailError]);

  const handleSubmit = (submitted: string) => {
    // Same email: the key doesn't change, so ask for fresh data explicitly.
    if (submitted === email) void query.refetch();
    else setEmail(submitted);
  };

  const renderResult = () => {
    if (email === '' || emailError) return null;
    // Data first: a failed background refetch keeps showing the last list.
    if (query.data)
      return query.data.length > 0 ? (
        <OrderList orders={query.data} />
      ) : (
        <NoOrders />
      );
    if (query.isPending) return <OrderListSkeleton />;
    return (
      <OrderListLoadError
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Your orders</h1>
      <EmailForm
        onSubmit={handleSubmit}
        error={emailError}
        inputRef={emailRef}
        submitLabel="Show orders"
      />
      {renderResult()}
    </div>
  );
};
