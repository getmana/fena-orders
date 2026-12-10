import { queryOptions } from '@tanstack/react-query';

import { apiFetch } from './client';
import type { ProductView } from './types';

/** `GET /products`, shared by the cart (names, prices) and checkout (names in error messages). */
export const productsQueryOptions = queryOptions({
  queryKey: ['products'],
  queryFn: () => apiFetch<ProductView[]>('/products'),
});
