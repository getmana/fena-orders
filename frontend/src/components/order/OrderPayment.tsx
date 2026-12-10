import { useEffect, useId, useRef } from 'react';

import { ActionButtons } from '@/components/order/ActionButtons';
import { Countdown } from '@/components/order/Countdown';
import { useOrderAction } from '@/hooks/use-order';
import type { OrderView } from '@/lib/api/types';
import { canPay, canRefund, explainStatus } from '@/lib/order-status';

type OrderPaymentProps = { order: OrderView; deadlinePassed: boolean };

/**
 * Status explanation, countdown, Pay / Refund. The mutations live here, not in
 * the button pairs, so an error message survives its buttons disappearing
 * (e.g. a 409 whose refetch shows the order already paid).
 */
export const OrderPayment = ({ order, deadlinePassed }: OrderPaymentProps) => {
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const problemRef = useRef<HTMLParagraphElement>(null);
  const pay = useOrderAction(order.id, 'pay');
  const refund = useOrderAction(order.id, 'refund');

  const payable = canPay(order, deadlinePassed);
  const problem = pay.problem ?? refund.problem;

  // Accepted: the clicked button disappears, so focus goes to the section.
  const sentAt = Math.max(pay.sentAt, refund.sentAt);
  useEffect(() => {
    if (sentAt !== 0) headingRef.current?.focus();
  }, [sentAt]);

  // Failed: focus goes to the reason.
  const failedAt = Math.max(pay.failedAt, refund.failedAt);
  useEffect(() => {
    if (failedAt !== 0) problemRef.current?.focus();
  }, [failedAt]);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2
        id={headingId}
        ref={headingRef}
        tabIndex={-1}
        className="text-lg font-semibold"
      >
        Payment
      </h2>
      {/* The page's only live region: status changes from polling or a click. */}
      <p role="status">{explainStatus(order, deadlinePassed)}</p>
      {payable && <Countdown expiresAt={order.expiresAt} />}
      {problem && (
        // Not live: focus moving here reads it, and the status above is announced separately.
        <p ref={problemRef} tabIndex={-1} className="text-destructive">
          {problem}
        </p>
      )}
      {payable && (
        <ActionButtons
          action="pay"
          pendingOutcome={pay.pendingOutcome}
          onSend={(outcome) => {
            refund.reset();
            pay.send(outcome);
          }}
        />
      )}
      {canRefund(order) && (
        <ActionButtons
          action="refund"
          pendingOutcome={refund.pendingOutcome}
          onSend={(outcome) => {
            pay.reset();
            refund.send(outcome);
          }}
        />
      )}
    </section>
  );
};
