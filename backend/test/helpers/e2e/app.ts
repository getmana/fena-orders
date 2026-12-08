import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiModule } from '../../../src/api/api.module';
import { configureApi } from '../../../src/api/configure-api';

// The API as main.ts builds it (same module, same prefix, pipes and filters),
// without listening on a port: use request(app.getHttpServer()).
// Close it in afterAll: app.close() disconnects Prisma.
export const createTestApp = async (): Promise<INestApplication> => {
  const moduleRef = await Test.createTestingModule({
    imports: [ApiModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApi(app);
  await app.init();
  return app;
};
