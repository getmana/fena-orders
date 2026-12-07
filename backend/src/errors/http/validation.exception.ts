import {
  BadRequestException,
  type StandardSchemaValidationPipeOptions,
} from '@nestjs/common';

type ValidationIssue = Parameters<
  NonNullable<StandardSchemaValidationPipeOptions['exceptionFactory']>
>[0][number];

export interface ValidationErrorDetail {
  path: string;
  message: string;
}

const MAX_VALIDATION_DETAILS = 20;

export class ValidationException extends BadRequestException {
  constructor(readonly details: readonly ValidationErrorDetail[]) {
    super('Validation failed');
  }
}

const toPath = (issue: ValidationIssue): string =>
  (issue.path ?? [])
    .map((segment) =>
      String(typeof segment === 'object' ? segment.key : segment),
    )
    .join('.');

export const toValidationException = (
  issues: readonly ValidationIssue[],
): ValidationException =>
  new ValidationException(
    issues
      .slice(0, MAX_VALIDATION_DETAILS)
      .map((issue) => ({ path: toPath(issue), message: issue.message })),
  );
