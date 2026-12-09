/** Options shared by the browser and server API clients. */
export type ApiRequestInit = RequestInit & {
  /** Sent as `Idempotency-Key`; create it once per user action and reuse it only for retries. */
  idempotencyKey?: string;
};

/** Path prefix of every application route on the backend (DECISIONS, "API conventions" #2). */
export const API_PREFIX = '/api';

/** Adds JSON and idempotency headers; Content-Type only when there is a body. */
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
