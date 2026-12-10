'use client';

import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api/client';
import type { OrderSummaryView } from '@/lib/api/types';

/**
 * `GET /orders?email=`: the customer's newest orders. Disabled until an email is
 * submitted. Refetched on window focus (the default, no global staleTime), so
 * statuses are current when coming back from an order page.
 * The email in the query string is a known limitation (DECISIONS, "Known limitations").
 */
export const useOrders = (email: string) =>
  useQuery({
    queryKey: ['orders', email],
    queryFn: () =>
      apiFetch<OrderSummaryView[]>(`/orders?${new URLSearchParams({ email })}`),
    enabled: email !== '',
  });
