import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ApiModule } from './api/api.module';
import { configureApi } from './api/configure-api';
import type { Env } from './config';

const bootstrap = async () => {
  const app = await NestFactory.create(ApiModule);
  configureApi(app);
  app.enableShutdownHooks();
  await app.listen(
    app
      .get<ConfigService<Env, true>>(ConfigService)
      .get('PORT', { infer: true }),
  );
};
void bootstrap();
