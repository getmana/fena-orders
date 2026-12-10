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

export const useOrder = (id: string) =>
  useQuery({
    queryKey: orderQueryKey(id),
    queryFn: () => apiFetch<OrderView>(orderPath(id)),
    refetchInterval: (query) =>
      needsPolling(query.state.data, Date.now()) ? POLL_INTERVAL_MS : false,
  });

type ActionVariables = { simulatedOutcome: SimulatedOutcome; key: string };

/**
 * Each call to `send` is one user action with a new Idempotency-Key; the key
 * travels in the mutation variables, so TanStack's retries reuse it.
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
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, order);
    },
    onError: (error) => {
      if (
        error instanceof ApiError &&
        error.code === 'IDEMPOTENCY_KEY_REUSED'
      ) {
        console.error(`Order ${action}: IDEMPOTENCY_KEY_REUSED`);
      }
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  const send = (simulatedOutcome: SimulatedOutcome) =>
    mutation.mutate({ simulatedOutcome, key: crypto.randomUUID() });

  return {
    send,
    reset: mutation.reset,
    pendingOutcome: mutation.isPending
      ? mutation.variables.simulatedOutcome
      : undefined,
    problem: mutation.isError ? describeActionError(mutation.error) : null,
    sentAt: mutation.isSuccess ? mutation.submittedAt : 0,
    failedAt: mutation.isError ? mutation.submittedAt : 0,
  };
};
