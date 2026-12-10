'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { apiFetch } from '@/lib/api/client';
import type { QuoteView } from '@/lib/api/types';
import { describeQuoteError, type QuoteProblem } from '@/lib/checkout-errors';
import { buildOrderRequest } from '@/lib/order-request';
import { useCartStore } from '@/stores/cart';
import { useHydrated } from '@/stores/hydration';

const NO_PROBLEM: QuoteProblem = {};

/**
 * The checkout quote: `POST /orders/quote` as a query keyed by email, cart and
 * applied coupon, so any change re-quotes and earlier answers stay cached.
 *
 * A coupon error is shown under the coupon field and the applied coupon goes
 * back to the one before it (or none, if that one is the code that failed), so
 * the breakdown returns from the cache. PRODUCT_NOT_FOUND drops those products
 * from the cart, which re-quotes the rest.
 */
export const useCheckoutQuote = () => {
  const hydrated = useHydrated();
  const items = useCartStore((s) => s.items);
  const retainOnly = useCartStore((s) => s.retainOnly);

  const [email, setEmail] = useState<string>();
  const [appliedCoupon, setAppliedCoupon] = useState<string>();
  const [previousCoupon, setPreviousCoupon] = useState<string>();
  const [couponError, setCouponError] = useState<string>();
  const [removedCount, setRemovedCount] = useState(0);
  // The failure the state below was last adjusted for, so each is handled once.
  const [handledErrorAt, setHandledErrorAt] = useState(0);

  const query = useQuery({
    queryKey: ['quote', email, items, appliedCoupon],
    queryFn: () =>
      apiFetch<QuoteView>('/orders/quote', {
        method: 'POST',
        body: JSON.stringify(
          buildOrderRequest(email ?? '', items, appliedCoupon),
        ),
      }),
    enabled: hydrated && email !== undefined && items.length > 0,
    placeholderData: keepPreviousData,
  });

  const problem = query.isError ? describeQuoteError(query.error) : NO_PROBLEM;

  // Adjusting state when a new failure arrives (React's "adjusting state when a
  // prop changes" pattern), not in an effect, so there's no render with stale state.
  if (query.isError && query.errorUpdatedAt !== handledErrorAt) {
    setHandledErrorAt(query.errorUpdatedAt);
    if (problem.couponError) {
      setCouponError(problem.couponError);
      setAppliedCoupon(
        appliedCoupon === previousCoupon ? undefined : previousCoupon,
      );
      setPreviousCoupon(undefined);
    }
    if (problem.removedProductIds) {
      const gone = new Set(problem.removedProductIds);
      const count = items.filter((item) => gone.has(item.productId)).length;
      setRemovedCount((current) => current + count);
    }
  }

  // The cart is an external store: write to it after rendering. Keyed on the
  // error object (stable per failure); writes only when a line actually goes,
  // since every write is a new items array.
  const failure = query.isError ? query.error : null;
  useEffect(() => {
    const ids = failure ? describeQuoteError(failure).removedProductIds : [];
    const gone = new Set(ids);
    if (!items.some((item) => gone.has(item.productId))) return;
    retainOnly(
      items
        .filter((item) => !gone.has(item.productId))
        .map((item) => item.productId),
    );
  }, [failure, items, retainOnly]);

  const submitEmail = (value: string) => setEmail(value);

  const applyCoupon = (code: string) => {
    setCouponError(undefined);
    setPreviousCoupon(appliedCoupon);
    setAppliedCoupon(code);
  };

  const removeCoupon = () => {
    setCouponError(undefined);
    setPreviousCoupon(undefined);
    setAppliedCoupon(undefined);
  };

  return {
    email,
    appliedCoupon,
    items,
    query,
    /** The current failure, except coupon errors, which live in `couponError` after the revert. */
    problem: problem.couponError ? NO_PROBLEM : problem,
    couponError,
    removedCount,
    /** Bumps on every new failure; effects that move focus key on it. */
    errorUpdatedAt: handledErrorAt,
    submitEmail,
    applyCoupon,
    removeCoupon,
  };
};
