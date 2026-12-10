'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';

import { apiFetch } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import type { OrderRequest, OrderView } from '@/lib/api/types';
import { describePlaceOrderError } from '@/lib/checkout-errors';
import { orderFingerprint } from '@/lib/order-request';
import { shouldRetry } from '@/lib/query-client';
import { useCartStore } from '@/stores/cart';

type PlaceOrderVariables = { body: OrderRequest; idempotencyKey: string };

type IdempotencyEntry = { fingerprint: string; key: string };

/**
 * `POST /orders` with an Idempotency-Key. A new key is made only when the
 * request changes; resubmitting the same request (after a network error or a
 * 5xx) reuses it, and so do TanStack's own retries, because the key travels in
 * the mutation variables. A refused create stores nothing on the backend, so
 * reusing the key after a 4xx is safe too.
 *
 * When the order is refused because something changed since the quote (e.g.
 * stock sold out), the quote is refetched so the page shows what changed.
 */
export const usePlaceOrder = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearCart = useCartStore((s) => s.clear);
  const idempotency = useRef<IdempotencyEntry>(null);

  const mutation = useMutation({
    mutationFn: ({ body, idempotencyKey }: PlaceOrderVariables) =>
      apiFetch<OrderView>('/orders', {
        method: 'POST',
        body: JSON.stringify(body),
        idempotencyKey,
      }),
    retry: shouldRetry,
    onSuccess: (order) => {
      clearCart();
      router.push(`/orders/${order.id}`);
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.code === 'IDEMPOTENCY_KEY_REUSED'
      ) {
        // The key rule should make this impossible: it means a bug, not a user error.
        console.error('Place order: IDEMPOTENCY_KEY_REUSED');
      }
      if (describePlaceOrderError(error).requote) {
        void queryClient.invalidateQueries({ queryKey: ['quote'] });
      }
    },
  });

  const placeOrder = (body: OrderRequest) => {
    const fingerprint = orderFingerprint(body);
    if (idempotency.current?.fingerprint !== fingerprint) {
      idempotency.current = { fingerprint, key: crypto.randomUUID() };
    }
    mutation.mutate({ body, idempotencyKey: idempotency.current.key });
  };

  return {
    placeOrder,
    isPending: mutation.isPending,
    isSuccess: mutation.isSuccess,
    /** When the last attempt failed; effects that move focus key on it. */
    failedAt: mutation.isError ? mutation.submittedAt : 0,
    problem: mutation.isError ? describePlaceOrderError(mutation.error) : null,
  };
};
