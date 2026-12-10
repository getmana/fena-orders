import { useId } from 'react';

import { OrderPayment } from '@/components/order/OrderPayment';
import { PriceBreakdown } from '@/components/PriceBreakdown';
import { Badge } from '@/components/ui/badge';
import type { OrderView } from '@/lib/api/types';
import { formatDateTime } from '@/lib/dates';
import { badgeFor } from '@/lib/order-status';

type OrderDetailsProps = { order: OrderView; deadlinePassed: boolean };

export const OrderDetails = ({ order, deadlinePassed }: OrderDetailsProps) => {
  const summaryHeadingId = useId();
  const badge = badgeFor(order.paymentStatus);

  return (
    <div className="flex flex-col gap-8">
      <dl className="flex flex-col gap-2 text-sm sm:flex-row sm:gap-8">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">Placed</dt>
          <dd>
            <time dateTime={order.createdAt}>
              {formatDateTime(order.createdAt)}
            </time>
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">Status</dt>
          <dd>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </dd>
        </div>
      </dl>
      <OrderPayment order={order} deadlinePassed={deadlinePassed} />
      <section
        aria-labelledby={summaryHeadingId}
        className="flex flex-col gap-4"
      >
        <h2 id={summaryHeadingId} className="text-lg font-semibold">
          Order summary
        </h2>
        <PriceBreakdown summary={order} headingId={summaryHeadingId} />
      </section>
    </div>
  );
};
