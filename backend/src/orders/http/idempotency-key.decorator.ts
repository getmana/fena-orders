import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { ValidationException } from '../../errors/http';

const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

const idempotencyKeySchema = z.uuid({
  error: `${IDEMPOTENCY_KEY_HEADER} header must be a UUID`,
});

// The validated Idempotency-Key header, lowercased (UUIDs are
// case-insensitive, so `ABC…` and `abc…` are the same key).
// It validates the header itself: the global StandardSchemaValidationPipe skips
// custom decorators unless validateCustomDecorators is set app-wide, and its
// issue path for a bare header would be empty.
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const header = context
      .switchToHttp()
      .getRequest<Request>()
      .header(IDEMPOTENCY_KEY_HEADER);
    const result = idempotencyKeySchema.safeParse(header);
    if (!result.success) {
      throw new ValidationException([
        {
          path: IDEMPOTENCY_KEY_HEADER,
          message: result.error.issues[0].message,
        },
      ]);
    }
    return result.data.toLowerCase();
  },
);
