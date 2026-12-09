import { readJson } from './errors';
import { API_PREFIX, buildRequestInit, type ApiRequestInit } from './request';

/**
 * Browser API client. `path` is relative to /api (e.g. "/products"); the request
 * goes to the same origin and the Next.js rewrite forwards it to the Nest API.
 */
export const apiFetch = async <T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T> => {
  const res = await fetch(`${API_PREFIX}${path}`, buildRequestInit(init));
  return readJson<T>(res);
};
