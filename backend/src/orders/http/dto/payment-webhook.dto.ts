import { z } from 'zod';
import { pgStringSchema } from '../../../validation/strings';

export const MAX_WEBHOOK_EVENT_ID_LENGTH = 255;

// Not strict: real providers add fields to their events over time, and an
// unknown key must not turn a valid result into a 400 the provider resends.
// The event id is kept exactly as sent (no trim): it is the provider's id.
export const paymentWebhookSchema = z.object({
  eventId: pgStringSchema.min(1).max(MAX_WEBHOOK_EVENT_ID_LENGTH),
  attemptId: z.uuid(),
  outcome: z.enum(['succeeded', 'failed']),
});

export type PaymentWebhookDto = z.infer<typeof paymentWebhookSchema>;
