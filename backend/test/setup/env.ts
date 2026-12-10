import { config } from 'dotenv';

// Paths are relative to backend/, where `npm run test:e2e` runs.
const TEST_ENV_FILE = '.env.test';

export const loadTestEnv = (): void => {
  config({ path: TEST_ENV_FILE, override: true, quiet: true });
};
