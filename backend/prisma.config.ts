import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Not env('DATABASE_URL'): it throws when the variable is missing, and
    // `prisma generate` runs on install (postinstall), before .env exists.
    // generate never connects, so an empty URL is fine there; commands that
    // do connect (migrate, seed) still fail without a real one.
    url: process.env.DATABASE_URL ?? '',
  },
});
