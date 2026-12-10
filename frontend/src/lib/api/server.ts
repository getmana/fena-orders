import 'server-only';

import { readApiUrl } from './env';
import { readJson } from './errors';
import { API_PREFIX, buildRequestInit, type ApiRequestInit } from './request';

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
