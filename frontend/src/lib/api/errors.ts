type ApiErrorBody = { code: string; message: string; details?: unknown };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = body.code;
    this.details = body.details;
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isApiErrorBody = (value: unknown): value is ApiErrorBody =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Record<string, unknown>).code === 'string' &&
  typeof (value as Record<string, unknown>).message === 'string';

const toApiError = async (res: Response): Promise<ApiError> => {
  const body: unknown = await res.json().catch(() => undefined);
  if (isApiErrorBody(body)) return new ApiError(res.status, body);
  return new ApiError(res.status, {
    code: `HTTP_${res.status}`,
    message: res.statusText || `HTTP ${res.status}`,
  });
};

const HTTP_NO_CONTENT = 204;

export const readJson = async <T>(res: Response): Promise<T> => {
  if (!res.ok) throw await toApiError(res);
  if (res.status === HTTP_NO_CONTENT) return undefined as T;
  return (await res.json()) as T;
};
