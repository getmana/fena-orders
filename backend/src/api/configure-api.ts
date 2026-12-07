import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { ApiExceptionFilter, toValidationException } from '../errors/http';

export const configureApi = (app: INestApplication): void => {
  // health (probes) and webhooks (the provider's fixed URL) stay at the root.
  app.setGlobalPrefix('api', { exclude: ['health', 'webhooks/{*path}'] });
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: toValidationException,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
};
