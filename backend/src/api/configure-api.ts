import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { ApiExceptionFilter, toValidationException } from '../errors/http';

export const configureApi = (app: INestApplication): void => {
  app.setGlobalPrefix('api', { exclude: ['health', 'webhooks/{*path}'] });
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: toValidationException,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
};
