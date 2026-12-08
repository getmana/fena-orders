import { z } from 'zod';

// Postgres text can't hold a NUL character (U+0000, '\0'; not JS null): the query fails with a 500.
// Every request string that reaches the database starts from this schema.
export const pgStringSchema = z
  .string()
  .regex(/^[^\0]*$/, 'Must not contain a NUL character (\\u0000)');
