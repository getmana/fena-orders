import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './env.validation';

export type { Env } from './env.validation';

// Shared by ApiModule and WorkerModule. Reads .env from the working directory (backend/).
export const AppConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  validate: validateEnv,
});
