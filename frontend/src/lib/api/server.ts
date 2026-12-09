import 'server-only';

import { readApiUrl } from './env';
import { readJson } from './errors';
import { API_PREFIX, buildRequestInit, type ApiRequestInit } from './request';

/**
 * Server API client, same contract as `apiFetch`. Server Components call the
 * Nest API directly: the /api rewrite only applies to requests that arrive at
 * Next.js. Caching options are added by the callers that need them.
 */
export const serverApiFetch = async <T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T> => {
  const res = await fetch(
    `${readApiUrl()}${API_PREFIX}${path}`,
    buildRequestInit(init),
  );
  return readJson<T>(res);
};
