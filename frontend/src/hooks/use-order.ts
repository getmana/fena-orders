'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import type {
  OrderView,
  PaymentRequest,
  SimulatedOutcome,
} from '@/lib/api/types';
import {
  describeActionError,
  needsPolling,
  type OrderAction,
  POLL_INTERVAL_MS,
} from '@/lib/order-status';
import { shouldRetry } from '@/lib/query-client';

const orderQueryKey = (id: string) => ['order', id] as const;

/** The id comes from the URL: encoded, so it can't change the API path. */
const orderPath = (id: string) => `/orders/${encodeURIComponent(id)}`;

/**
 * `GET /orders/:id`, polled while the backend is settling something
 * (DECISIONS "Checkout flow" #7). Polling pauses in background tabs
 * (default `refetchIntervalInBackground: false`).
 */
export const useOrder = (id: string) =>
  useQuery({
    queryKey: orderQueryKey(id),
    queryFn: () => apiFetch<OrderView>(orderPath(id)),
    refetchInterval: (query) =>
      needsPolling(query.state.data, Date.now()) ? POLL_INTERVAL_MS : false,
  });

type ActionVariables = { simulatedOutcome: SimulatedOutcome; key: string };

/**
 * `POST /orders/:id/pay` or `/refund`. Each call to `send` is one user action
 * with a new Idempotency-Key; the key travels in the mutation variables, so
 * TanStack's retries (network errors and 5xx) reuse it.
 */
export const useOrderAction = (id: string, action: OrderAction) => {
  const queryClient = useQueryClient();
  const queryKey = orderQueryKey(id);

  const mutation = useMutation({
    mutationFn: ({ simulatedOutcome, key }: ActionVariables) =>
      apiFetch<OrderView>(`${orderPath(id)}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ simulatedOutcome } satisfies PaymentRequest),
        idempotencyKey: key,
      }),
    retry: shouldRetry,
    onSuccess: async (order) => {
      // A poll still in flight carries older data: cancel it (its result is
      // dropped and the query keeps its data), then show the 202 order, which
      // starts polling.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, order);
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.code === 'IDEMPOTENCY_KEY_REUSED'
      ) {
        // A new key per action should make this impossible: a bug, not a user error.
        console.error(`Order ${action}: IDEMPOTENCY_KEY_REUSED`);
      }
      // 409 and anything else: show the order as it is now.
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const send = (simulatedOutcome: SimulatedOutcome) =>
    mutation.mutate({ simulatedOutcome, key: crypto.randomUUID() });

  return {
    send,
    reset: mutation.reset,
    /** The outcome of the request in flight, if any. */
    pendingOutcome: mutation.isPending
      ? mutation.variables.simulatedOutcome
      : undefined,
    problem: mutation.isError ? describeActionError(mutation.error) : null,
    /** When the last request was accepted (202); effects that move focus key on it. */
    sentAt: mutation.isSuccess ? mutation.submittedAt : 0,
    /** When the last request failed; effects that move focus key on it. */
    failedAt: mutation.isError ? mutation.submittedAt : 0,
  };
};
