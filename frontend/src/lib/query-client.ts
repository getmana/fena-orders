import { environmentManager, QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/lib/api/errors';

const MAX_RETRIES = 2;
const FIRST_SERVER_ERROR_STATUS = 500;

export const shouldRetry = (failureCount: number, error: unknown): boolean => {
  if (error instanceof ApiError && error.status < FIRST_SERVER_ERROR_STATUS)
    return false;
  return failureCount < MAX_RETRIES;
};

const makeQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: shouldRetry } } });

let browserQueryClient: QueryClient | undefined;

/**
 * A new client per server request, so requests never share cached data; a
 * single module-level client in the browser (not useState, which React may
 * discard if the first render suspends). TanStack "Advanced SSR" pattern.
 */
export const getQueryClient = (): QueryClient => {
  if (environmentManager.isServer()) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
};
