import { z } from 'zod';

export const pgStringSchema = z
  .string()
  .regex(/^[^\0]*$/, 'Must not contain a NUL character (\\u0000)');
