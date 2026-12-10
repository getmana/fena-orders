import { readJson } from './errors';
import { API_PREFIX, buildRequestInit, type ApiRequestInit } from './request';

export const apiFetch = async <T>(
  path: string,
  init: ApiRequestInit = {},
): Promise<T> => {
  const res = await fetch(`${API_PREFIX}${path}`, buildRequestInit(init));
  return readJson<T>(res);
};
