'use client';

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { apiFetch } from '@/lib/api/client';
import type { ProductView } from '@/lib/api/types';
import { useCartStore } from '@/stores/cart';
import { useHydrated } from '@/stores/hydration';

/**
 * The product list the cart page reads names and prices from. Once the cart is
 * restored and the list has loaded, drops cart lines for products the API no
 * longer returns, and counts them for the page's notice.
 */
export const useCartProducts = () => {
  const hydrated = useHydrated();
  const items = useCartStore((s) => s.items);
  const retainOnly = useCartStore((s) => s.retainOnly);
  const query = useQuery({
    queryKey: ['products'],
    queryFn: () => apiFetch<ProductView[]>('/products'),
  });
  const products = query.data;
  // Before hydration the cart is still empty: checking it would find nothing,
  // and the restored lines would then skip the check.
  const canPrune = hydrated && products !== undefined;

  // Counted while rendering, once per product list (React's "adjusting state
  // when a prop changes" pattern); the effect below then removes the same lines.
  // TanStack Query keeps the same array when a refetch returns equal data.
  const [countedFor, setCountedFor] = useState<ProductView[]>();
  const [removedCount, setRemovedCount] = useState(0);
  if (canPrune && products !== countedFor) {
    setCountedFor(products);
    const known = new Set(products.map((product) => product.id));
    const unknown = items.filter((item) => !known.has(item.productId)).length;
    if (unknown > 0) setRemovedCount((count) => count + unknown);
  }

  useEffect(() => {
    if (canPrune) retainOnly(products.map((product) => product.id));
  }, [canPrune, products, retainOnly]);

  return {
    products,
    ready: canPrune,
    isError: query.isError && products === undefined,
    isRetrying: query.isFetching,
    retry: query.refetch,
    removedCount,
  };
};
