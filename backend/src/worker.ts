import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker/worker.module';

const bootstrap = async () => {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
};
void bootstrap();
