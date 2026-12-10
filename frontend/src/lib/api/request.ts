export type ApiRequestInit = RequestInit & {
  idempotencyKey?: string;
};

export const API_PREFIX = '/api';

export const buildRequestInit = ({
  idempotencyKey,
  headers,
  ...init
}: ApiRequestInit): RequestInit => {
  const merged = new Headers(headers);
  merged.set('Accept', 'application/json');
  if (init.body !== undefined && !merged.has('Content-Type')) {
    merged.set('Content-Type', 'application/json');
  }
  if (idempotencyKey) merged.set('Idempotency-Key', idempotencyKey);
  return { ...init, headers: merged };
};
