import { PaymentStatus } from '../../generated/prisma/enums';
import { InvariantViolationError } from '../../errors/invariant-violation.error';
import {
  assertTransition,
  canTransition,
  toOrderStatus,
  type OrderStatus,
} from './order-state-machine';

type Pair = readonly [PaymentStatus, PaymentStatus];

// Written by hand on purpose: the spec must not derive its expectations from
// the table it is testing.
const ALLOWED: readonly Pair[] = [
  ['unpaid', 'processing'],
  ['unpaid', 'expired'],
  ['processing', 'paid'],
  ['processing', 'failed'],
  ['failed', 'processing'],
  ['failed', 'expired'],
  ['paid', 'refunding'],
  ['refunding', 'refunded'],
  ['refunding', 'paid'],
];

const STATUSES = Object.values(PaymentStatus);
const ALL_PAIRS: Pair[] = STATUSES.flatMap((from) =>
  STATUSES.map((to): Pair => [from, to]),
);
const isAllowed = ([from, to]: Pair): boolean =>
  ALLOWED.some(([a, b]) => a === from && b === to);

const EXPECTED_STATUS_COUNT = 7;
const EXPECTED_ALLOWED_COUNT = 9;

describe('canTransition', () => {
  it('covers every from/to pair', () => {
    expect(ALL_PAIRS).toHaveLength(
      EXPECTED_STATUS_COUNT * EXPECTED_STATUS_COUNT,
    );
    expect(ALL_PAIRS.filter(isAllowed)).toHaveLength(EXPECTED_ALLOWED_COUNT);
  });

  it.each(ALL_PAIRS.map((pair) => [...pair, isAllowed(pair)] as const))(
    '%s -> %s is allowed: %s',
    (from, to, expected) => {
      expect(canTransition(from, to)).toBe(expected);
    },
  );
});

describe('assertTransition', () => {
  it('rejects processing -> expired with an InvariantViolationError', () => {
    let thrown: unknown;
    try {
      assertTransition('processing', 'expired');
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(InvariantViolationError);
    expect((thrown as InvariantViolationError).details).toEqual({
      from: 'processing',
      to: 'expired',
    });
  });

  it('accepts an allowed transition', () => {
    expect(() => assertTransition('processing', 'failed')).not.toThrow();
  });
});

describe('toOrderStatus', () => {
  it.each<[PaymentStatus, OrderStatus]>([
    ['unpaid', 'awaiting_payment'],
    ['processing', 'awaiting_payment'],
    ['failed', 'awaiting_payment'],
    ['paid', 'confirmed'],
    ['refunding', 'confirmed'],
    ['expired', 'cancelled'],
    ['refunded', 'cancelled'],
  ])('%s -> %s', (paymentStatus, orderStatus) => {
    expect(toOrderStatus(paymentStatus)).toBe(orderStatus);
  });
});
