import { z } from 'zod';
import { SimulatedOutcome } from '../../../generated/prisma/enums';

export const paymentRequestSchema = z.strictObject({
  simulatedOutcome: z.enum(SimulatedOutcome),
});

export type PaymentRequestDto = z.infer<typeof paymentRequestSchema>;
