import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ApiModule } from './api/api.module';
import type { Env } from './config';

const bootstrap = async () => {
  const app = await NestFactory.create(ApiModule);
  app.enableShutdownHooks();
  // PORT defaults to 3001 in validateEnv.
  await app.listen(
    app
      .get<ConfigService<Env, true>>(ConfigService)
      .get('PORT', { infer: true }),
  );
};
void bootstrap();
