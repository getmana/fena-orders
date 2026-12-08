import type { Prisma } from '../../generated/prisma/client';
import type { Currency, PaymentStatus } from '../../generated/prisma/enums';
import { type OrderStatus, toOrderStatus } from '../domain/order-state-machine';

// The "my orders" list row. Like ORDER_VIEW_SELECT, never selects customerId,
// idempotencyKey or requestHash.
export const ORDER_SUMMARY_SELECT = {
  id: true,
  createdAt: true,
  expiresAt: true,
  paymentStatus: true,
  currency: true,
  totalMinor: true,
  items: { select: { quantity: true } },
} satisfies Prisma.OrderSelect;

type OrderSummaryRow = Prisma.OrderGetPayload<{
  select: typeof ORDER_SUMMARY_SELECT;
}>;

export type OrderSummaryView = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  currency: Currency;
  totalMinor: number;
  itemCount: number; // units: Σ quantity over the lines
};

export const toOrderSummaryView = (row: OrderSummaryRow): OrderSummaryView => ({
  id: row.id,
  createdAt: row.createdAt,
  expiresAt: row.expiresAt,
  paymentStatus: row.paymentStatus,
  orderStatus: toOrderStatus(row.paymentStatus),
  currency: row.currency,
  totalMinor: row.totalMinor,
  itemCount: row.items.reduce((sum, item) => sum + item.quantity, 0),
});
