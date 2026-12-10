'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useId, useRef } from 'react';

import { CouponForm } from '@/components/checkout/CouponForm';
import { EmailForm } from '@/components/EmailForm';
import { PlaceOrderButton } from '@/components/checkout/PlaceOrderButton';
import { QuoteError } from '@/components/checkout/QuoteError';
import { PriceBreakdown } from '@/components/PriceBreakdown';
import type { useCheckoutQuote } from '@/hooks/use-checkout-quote';
import type { usePlaceOrder } from '@/hooks/use-place-order';
import { productsQueryOptions } from '@/lib/api/queries';
import { buildOrderRequest } from '@/lib/order-request';

type CheckoutFormProps = {
  checkout: ReturnType<typeof useCheckoutQuote>;
  placeOrder: ReturnType<typeof usePlaceOrder>;
};

type FocusTarget = 'email' | 'coupon' | 'alert' | null;

export const CheckoutForm = ({ checkout, placeOrder }: CheckoutFormProps) => {
  const { email, appliedCoupon, items, query, problem, couponError } = checkout;
  const summaryHeadingId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const couponRef = useRef<HTMLInputElement>(null);
  const quoteAlertRef = useRef<HTMLDivElement>(null);
  const placeAlertRef = useRef<HTMLParagraphElement>(null);

  // Names for products a failed quote is about (it has no lines to read them from).
  const products = useQuery({
    ...productsQueryOptions,
    enabled: problem.cartProblem !== undefined,
  });
  const nameOf = (productId: string) =>
    products.data?.find((product) => product.id === productId)?.name ??
    productId;

  // Focus moves to the first problem of each new quote failure.
  const focusTarget: FocusTarget = problem.emailError
    ? 'email'
    : couponError
      ? 'coupon'
      : problem.cartProblem || problem.summary || problem.generic
        ? 'alert'
        : null;
  const { errorUpdatedAt } = checkout;
  useEffect(() => {
    if (errorUpdatedAt === 0) return;
    const targets = {
      email: emailRef,
      coupon: couponRef,
      alert: quoteAlertRef,
    };
    if (focusTarget) targets[focusTarget].current?.focus();
  }, [errorUpdatedAt, focusTarget]);

  // A failed Place order disabled the focused button; put focus on the reason.
  const { failedAt } = placeOrder;
  useEffect(() => {
    if (failedAt !== 0) placeAlertRef.current?.focus();
  }, [failedAt]);

  const quote = query.data;
  const canPlaceOrder =
    query.isSuccess &&
    !query.isPlaceholderData &&
    !query.isFetching &&
    email !== undefined;

  const handlePlaceOrder = () => {
    if (email === undefined) return;
    placeOrder.placeOrder(buildOrderRequest(email, items, appliedCoupon));
  };

  return (
    <div className="flex flex-col gap-8">
      <EmailForm
        onSubmit={checkout.submitEmail}
        error={problem.emailError}
        inputRef={emailRef}
        submitLabel="Continue"
      />

      {email !== undefined && (
        <section
          aria-labelledby={summaryHeadingId}
          aria-busy={query.isFetching}
          className="flex flex-col gap-4"
        >
          <h2 id={summaryHeadingId} className="text-lg font-semibold">
            Order summary
          </h2>
          {query.isPending && query.isFetching && (
            <p role="status">Calculating your order…</p>
          )}
          <QuoteError
            problem={problem}
            nameOf={nameOf}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
            alertRef={quoteAlertRef}
          />
          {quote && (
            <>
              <PriceBreakdown summary={quote} headingId={summaryHeadingId} />
              <Link
                href="/cart"
                className="self-start underline underline-offset-4"
              >
                Edit cart
              </Link>
            </>
          )}
          <CouponForm
            appliedCoupon={appliedCoupon}
            onApply={checkout.applyCoupon}
            onRemove={checkout.removeCoupon}
            error={couponError}
            inputRef={couponRef}
          />
          <PlaceOrderButton
            onClick={handlePlaceOrder}
            disabled={!canPlaceOrder}
            pending={placeOrder.isPending}
            problem={placeOrder.problem}
            alertRef={placeAlertRef}
          />
        </section>
      )}
    </div>
  );
};
