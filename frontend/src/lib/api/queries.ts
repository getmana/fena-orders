import { queryOptions } from '@tanstack/react-query';

import { apiFetch } from './client';
import type { ProductView } from './types';

export const productsQueryOptions = queryOptions({
  queryKey: ['products'],
  queryFn: () => apiFetch<ProductView[]>('/products'),
});
