'use client';

import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api/client';
import type { OrderSummaryView } from '@/lib/api/types';

export const useOrders = (email: string) =>
  useQuery({
    queryKey: ['orders', email],
    queryFn: () =>
      apiFetch<OrderSummaryView[]>(`/orders?${new URLSearchParams({ email })}`),
    enabled: email !== '',
  });
