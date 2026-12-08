import type { PrismaClient } from '../../../src/generated/prisma/client';

const TEST_DATABASE_SUFFIX = '_test';
const MIGRATIONS_TABLE = '_prisma_migrations';

// Asks the server which database the client is connected to, rather than
// parsing DATABASE_URL, so the check can't be fooled by how the URL is written.
const assertTestDatabase = async (prisma: PrismaClient): Promise<void> => {
  const [{ name }] = await prisma.$queryRaw<{ name: string }[]>`
    SELECT current_database() AS name`;
  if (!name.endsWith(TEST_DATABASE_SUFFIX)) {
    throw new Error(
      `Refusing to truncate "${name}": not a test database (name must end in ${TEST_DATABASE_SUFFIX})`,
    );
  }
};

/** Empties every table except Prisma's migration history. Test databases only. */
export const truncateAll = async (prisma: PrismaClient): Promise<void> => {
  await assertTestDatabase(prisma);
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> ${MIGRATIONS_TABLE}`;
  if (tables.length === 0) return;
  // Identifiers can't be bound parameters. The names come from pg_tables, not
  // from input, and are quoted (with embedded quotes doubled) all the same.
  const list = tables
    .map(({ tablename }) => `"public"."${tablename.replaceAll('"', '""')}"`)
    .join(', ');
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
  );
};
