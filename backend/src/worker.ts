import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './worker/worker.module';

const bootstrap = async () => {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  // On SIGINT/SIGTERM Nest runs the shutdown hooks (e.g. Prisma disconnect) and closes the app.
  app.enableShutdownHooks();
};
void bootstrap();
