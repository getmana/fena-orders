// Jest setupFiles: runs in every test file before it imports app modules, so
// AppConfigModule and PrismaService read the test environment.
import { loadTestEnv } from './env';

loadTestEnv();
