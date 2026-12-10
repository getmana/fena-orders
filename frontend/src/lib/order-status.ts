import { ApiError, isRecord } from '@/lib/api/errors';
import type { OrderView, PaymentStatus } from '@/lib/api/types';

// Everything the order page shows for a status, in one place: badge, explanation,
// which actions are offered, whether to poll, and what a refused action means.
// Status values: TRANSITIONS in backend/src/orders/domain/order-state-machine.ts;
// failure reasons and lastAttempt: DECISIONS "Payments, outbox and idempotency" #3, #6, #12.

/** Poll interval while the backend is settling something (DECISIONS "Checkout flow" #7). */
export const POLL_INTERVAL_MS = 1000;

export type OrderAction = 'pay' | 'refund';

type BadgeVariant = 'default' | 'secondary' | 'destructive';

const BADGES: Readonly<
  Record<PaymentStatus, { label: string; variant: BadgeVariant }>
> = {
  unpaid: { label: 'Awaiting payment', variant: 'secondary' },
  processing: { label: 'Payment processing', variant: 'secondary' },
  failed: { label: 'Payment failed', variant: 'destructive' },
  paid: { label: 'Paid', variant: 'default' },
  refunding: { label: 'Refund processing', variant: 'secondary' },
  refunded: { label: 'Refunded', variant: 'secondary' },
  expired: { label: 'Expired', variant: 'destructive' },
};

export const badgeFor = (status: PaymentStatus) => BADGES[status];

const isPaymentStatus = (value: unknown): value is PaymentStatus =>
  typeof value === 'string' && Object.hasOwn(BADGES, value);

/** Statuses Pay is accepted from, before the deadline. */
const PAYABLE_STATUSES: ReadonlySet<PaymentStatus> = new Set([
  'unpaid',
  'failed',
]);
/** Statuses that change on their own once the provider answers. */
const SETTLING_STATUSES: ReadonlySet<PaymentStatus> = new Set([
  'processing',
  'refunding',
]);

/** By the client clock, so approximate: the server decides (a late Pay gets 409). */
export const isDeadlinePassed = (order: OrderView, now: number): boolean =>
  Date.parse(order.expiresAt) <= now;

export const canPay = (order: OrderView, deadlinePassed: boolean): boolean =>
  PAYABLE_STATUSES.has(order.paymentStatus) && !deadlinePassed;

export const canRefund = (order: OrderView): boolean =>
  order.paymentStatus === 'paid';

/** Payable status but past the deadline: the sweeper expires it within ~10 s. */
const isAwaitingExpiry = (order: OrderView, deadlinePassed: boolean): boolean =>
  PAYABLE_STATUSES.has(order.paymentStatus) && deadlinePassed;

export const needsPolling = (
  order: OrderView | undefined,
  now: number,
): boolean =>
  order !== undefined &&
  (SETTLING_STATUSES.has(order.paymentStatus) ||
    isAwaitingExpiry(order, isDeadlinePassed(order, now)));

const CHECKING_EXPIRY = 'Checking whether the order has expired…';
const PAYMENT_FAILED = 'The payment failed. You can try again.';
const REFUND_FAILED = 'Refund failed. The order is still paid.';

const PAYMENT_FAILURE_MESSAGES: Readonly<Partial<Record<string, string>>> = {
  declined:
    'Your payment was declined. You can try again until the order expires.',
  provider_unavailable:
    "The payment provider couldn't be reached. You can try again.",
  provider_rejected: 'The payment was rejected.',
};

/** The text of the page's live region; empty when there is nothing to announce. */
export const explainStatus = (
  order: OrderView,
  deadlinePassed: boolean,
): string => {
  if (isAwaitingExpiry(order, deadlinePassed)) return CHECKING_EXPIRY;
  const { lastAttempt } = order;
  switch (order.paymentStatus) {
    case 'unpaid':
      return '';
    case 'processing':
      return 'Payment in progress…';
    case 'failed':
      return (
        PAYMENT_FAILURE_MESSAGES[lastAttempt?.failureReason ?? ''] ??
        PAYMENT_FAILED
      );
    case 'paid':
      return lastAttempt?.type === 'refund' && lastAttempt.status === 'failed'
        ? REFUND_FAILED
        : 'Paid';
    case 'refunding':
      return 'Refund in progress…';
    case 'refunded':
      return 'Refunded';
    case 'expired':
      return "This order expired because it wasn't paid within 10 minutes.";
  }
};

const ALREADY_PAID = 'This order has already been paid.';
const TIME_RAN_OUT = 'The time to pay has run out.';

const NOT_PAYABLE_MESSAGES: Readonly<Record<PaymentStatus, string>> = {
  unpaid: TIME_RAN_OUT,
  failed: TIME_RAN_OUT,
  processing: 'A payment is already in progress.',
  paid: ALREADY_PAID,
  refunding: ALREADY_PAID,
  refunded: ALREADY_PAID,
  expired: 'This order has expired and can no longer be paid.',
};

const NOT_REFUNDABLE_MESSAGES: Readonly<
  Partial<Record<PaymentStatus, string>>
> = {
  refunding: 'A refund is already in progress.',
  refunded: 'This order has already been refunded.',
};

const CANT_PAY = "This order can't be paid right now.";
const CANT_REFUND = "This order can't be refunded right now.";
const REQUEST_FAILED = "We couldn't send your request. Try again.";

/** `details.paymentStatus` of ORDER_NOT_PAYABLE / ORDER_NOT_REFUNDABLE. */
const paymentStatusOf = (details: unknown): PaymentStatus | undefined =>
  isRecord(details) && isPaymentStatus(details.paymentStatus)
    ? details.paymentStatus
    : undefined;

/** A failed Pay / Refund in words; never the raw code. */
export const describeActionError = (error: unknown): string => {
  if (!(error instanceof ApiError)) return REQUEST_FAILED;
  const status = paymentStatusOf(error.details);
  switch (error.code) {
    case 'ORDER_NOT_PAYABLE':
      return status ? NOT_PAYABLE_MESSAGES[status] : CANT_PAY;
    case 'ORDER_NOT_REFUNDABLE':
      return (status && NOT_REFUNDABLE_MESSAGES[status]) ?? CANT_REFUND;
    default:
      return REQUEST_FAILED;
  }
};

/** Unknown id, or one that isn't a UUID (the API answers 400 VALIDATION_ERROR). */
export const isOrderNotFound = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.code === 'ORDER_NOT_FOUND' || error.code === 'VALIDATION_ERROR');
