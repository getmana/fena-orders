import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import type { OrderSummaryView } from '@/lib/api/types';
import { formatDateTime } from '@/lib/dates';
import { MAX_LISTED_ORDERS } from '@/lib/limits';
import { itemsLabel } from '@/lib/messages';
import { formatMoney } from '@/lib/money';
import { badgeFor } from '@/lib/order-status';

const countLabel = (count: number): string =>
  count >= MAX_LISTED_ORDERS
    ? `Showing your ${MAX_LISTED_ORDERS} most recent orders`
    : `${count} ${count === 1 ? 'order' : 'orders'}`;

const OrderRow = ({ order }: { order: OrderSummaryView }) => {
  const date = formatDateTime(order.createdAt);
  const badge = badgeFor(order.paymentStatus);
  return (
    <li className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex flex-col gap-1 sm:flex-1">
        <span className="font-medium">{date}</span>
        <span className="text-sm text-muted-foreground">
          {itemsLabel(order.itemCount)} ·{' '}
          {formatMoney(order.totalMinor, order.currency)}
        </span>
      </div>
      <Badge variant={badge.variant} className="self-start sm:self-center">
        {badge.label}
      </Badge>
      <Link
        href={`/orders/${encodeURIComponent(order.id)}`}
        className="self-start underline underline-offset-4 sm:self-center"
      >
        View order<span className="sr-only"> from {date}</span>
      </Link>
    </li>
  );
};

export const OrderList = ({ orders }: { orders: OrderSummaryView[] }) => (
  <div className="flex flex-col gap-2">
    <p role="status" className="text-sm text-muted-foreground">
      {countLabel(orders.length)}
    </p>
    <ul className="divide-y">
      {orders.map((order) => (
        <OrderRow key={order.id} order={order} />
      ))}
    </ul>
  </div>
);
