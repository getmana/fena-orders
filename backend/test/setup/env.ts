import { config } from 'dotenv';

// Paths are relative to backend/, where `npm run test:e2e` runs.
const TEST_ENV_FILE = '.env.test';

// override: values from .env.test win over anything already set (a developer's
// shell or backend/.env), so tests never reach the dev database by accident.
export const loadTestEnv = (): void => {
  config({ path: TEST_ENV_FILE, override: true, quiet: true });
};
