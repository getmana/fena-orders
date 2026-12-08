import type { Prisma } from '../../generated/prisma/client';
import type {
  AttemptStatus,
  AttemptType,
  Category,
  Country,
  Currency,
  PaymentStatus,
} from '../../generated/prisma/enums';
import { type OrderStatus, toOrderStatus } from '../domain/order-state-machine';

// Never selects customerId, idempotencyKey or requestHash, nor an attempt's
// idempotencyKey or simulatedOutcome: they must not reach the API.
export const ORDER_VIEW_SELECT = {
  id: true,
  createdAt: true,
  expiresAt: true,
  paymentStatus: true,
  currency: true,
  deliveryCountry: true,
  vatRateBps: true,
  couponCode: true,
  couponPercentBps: true,
  couponCategory: true,
  subtotalMinor: true,
  discountMinor: true,
  vatMinor: true,
  totalMinor: true,
  items: {
    select: {
      productId: true,
      productName: true,
      quantity: true,
      unitPriceMinor: true,
      subtotalMinor: true,
      discountMinor: true,
    },
    orderBy: { productId: 'asc' },
  },
  // The newest attempt only; the UUIDv7 id breaks createdAt ties.
  attempts: {
    select: { type: true, status: true, failureReason: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 1,
  },
} satisfies Prisma.OrderSelect;

type OrderViewRow = Prisma.OrderGetPayload<{
  select: typeof ORDER_VIEW_SELECT;
}>;

export type OrderLineView = OrderViewRow['items'][number];

// Money fields, coupon and lines have the same shape as QuoteView.
export type OrderView = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  currency: Currency;
  deliveryCountry: Country;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  coupon: {
    code: string;
    discountPercentBps: number;
    category: Category | null;
  } | null;
  lines: OrderLineView[];
  lastAttempt: {
    type: AttemptType;
    status: AttemptStatus;
    failureReason: string | null;
  } | null;
};

const toCouponView = ({
  couponCode,
  couponPercentBps,
  couponCategory,
}: OrderViewRow): OrderView['coupon'] =>
  // The coupon snapshot is all-or-nothing (CHECK constraint).
  couponCode !== null && couponPercentBps !== null
    ? {
        code: couponCode,
        discountPercentBps: couponPercentBps,
        category: couponCategory,
      }
    : null;

export const toOrderView = (row: OrderViewRow): OrderView => ({
  id: row.id,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  paymentStatus: row.paymentStatus,
  orderStatus: toOrderStatus(row.paymentStatus),
  currency: row.currency,
  deliveryCountry: row.deliveryCountry,
  vatRateBps: row.vatRateBps,
  subtotalMinor: row.subtotalMinor,
  discountMinor: row.discountMinor,
  vatMinor: row.vatMinor,
  totalMinor: row.totalMinor,
  coupon: toCouponView(row),
  lines: row.items,
  lastAttempt: row.attempts[0] ?? null,
});
