import type {
  AttemptType,
  PaymentStatus,
} from '../../generated/prisma/enums';

/** A settled attempt's outcome; `pending` is not a result. */
export type SettledAttemptStatus = 'succeeded' | 'failed';

export type SettlementTransition = { from: PaymentStatus; to: PaymentStatus };

// The order transition a settled attempt applies (docs/DECISIONS.md,
// "Payments, outbox and idempotency" #6 and #8). Explicit on purpose, not
// derived with sourcesOf(): `→ paid` has two sources (`processing` for a
// payment, `refunding` for a failed refund), and each attempt type must move
// the order only from its own status.
export const SETTLEMENT_TRANSITIONS: Record<
  AttemptType,
  Record<SettledAttemptStatus, SettlementTransition>
> = {
  payment: {
    succeeded: { from: 'processing', to: 'paid' },
    failed: { from: 'processing', to: 'failed' },
  },
  refund: {
    succeeded: { from: 'refunding', to: 'refunded' },
    failed: { from: 'refunding', to: 'paid' },
  },
};
