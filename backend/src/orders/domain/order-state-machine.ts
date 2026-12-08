import type { PaymentStatus } from '../../generated/prisma/enums';
import { DomainError } from '../../errors/domain-error';

export type OrderStatus = 'awaiting_payment' | 'confirmed' | 'cancelled';

// Allowed paymentStatus transitions (docs/DECISIONS.md, "Payments, outbox and
// idempotency"). `processing → expired` is deliberately absent: a payment that
// fails after the deadline goes `processing → failed → expired`.
export const TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  unpaid: ['processing', 'expired'],
  processing: ['paid', 'failed'],
  failed: ['processing', 'expired'],
  paid: ['refunding'],
  refunding: ['refunded', 'paid'],
  expired: [],
  refunded: [],
};

const ORDER_STATUS_BY_PAYMENT_STATUS: Record<PaymentStatus, OrderStatus> = {
  unpaid: 'awaiting_payment',
  processing: 'awaiting_payment',
  failed: 'awaiting_payment',
  paid: 'confirmed',
  refunding: 'confirmed',
  expired: 'cancelled',
  refunded: 'cancelled',
};

export const canTransition = (
  from: PaymentStatus,
  to: PaymentStatus,
): boolean => TRANSITIONS[from].includes(to);

/** Every status that may move to `to`, derived from TRANSITIONS. */
export const sourcesOf = (to: PaymentStatus): PaymentStatus[] =>
  (Object.keys(TRANSITIONS) as PaymentStatus[]).filter((from) =>
    canTransition(from, to),
  );

export const assertTransition = (
  from: PaymentStatus,
  to: PaymentStatus,
): void => {
  if (!canTransition(from, to)) {
    throw new DomainError('INVALID_TRANSITION', { from, to });
  }
};

export const toOrderStatus = (paymentStatus: PaymentStatus): OrderStatus =>
  ORDER_STATUS_BY_PAYMENT_STATUS[paymentStatus];
