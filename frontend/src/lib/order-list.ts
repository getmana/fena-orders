import { ApiError } from '@/lib/api/errors';
import { CUSTOMER_NOT_FOUND, EMAIL_INVALID } from '@/lib/messages';

/** A failed orders lookup: about the email field, or anything else (generic, with a retry). */
export type OrderListProblem = { emailError: string } | { generic: true };

const EMAIL_ERRORS: Readonly<Partial<Record<string, string>>> = {
  CUSTOMER_NOT_FOUND,
  VALIDATION_ERROR: EMAIL_INVALID,
};

export const describeOrderListError = (error: unknown): OrderListProblem => {
  const emailError =
    error instanceof ApiError ? EMAIL_ERRORS[error.code] : undefined;
  return emailError ? { emailError } : { generic: true };
};
