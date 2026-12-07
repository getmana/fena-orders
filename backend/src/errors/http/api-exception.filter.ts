import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { DomainError } from '../domain-error';
import { DOMAIN_ERROR_HTTP } from './domain-error-http';
import { ValidationException } from './validation.exception';

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

interface ApiError {
  status: number;
  body: ApiErrorBody;
}

const INTERNAL_ERROR: ApiError = {
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  body: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const { status, body } = this.toApiError(exception);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof DomainError) {
      const { status, message } = DOMAIN_ERROR_HTTP[exception.code];
      return {
        status,
        body: { code: exception.code, message, details: exception.details },
      };
    }
    if (exception instanceof ValidationException) {
      return {
        status: exception.getStatus(),
        body: {
          code: 'VALIDATION_ERROR',
          message: exception.message,
          details: exception.details,
        },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      return {
        status,
        body: {
          code: HttpStatus[status] ?? INTERNAL_ERROR.body.code,
          message: exception.message,
        },
      };
    }
    const error =
      exception instanceof Error ? exception : new Error(String(exception));
    this.logger.error(error.message, error.stack);
    return INTERNAL_ERROR;
  }
}
