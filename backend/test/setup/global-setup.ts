import { execFileSync } from 'node:child_process';
import { loadTestEnv } from './env';

const PRISMA_BIN = 'node_modules/.bin/prisma';

const globalSetup = (): void => {
  loadTestEnv();
  // The child process inherits process.env; prisma.config.ts loads .env without
  // override, so DATABASE_URL from .env.test is kept.
  execFileSync(PRISMA_BIN, ['migrate', 'deploy'], { stdio: 'inherit' });
};

// Jest requires the default export for globalSetup.
export default globalSetup;
