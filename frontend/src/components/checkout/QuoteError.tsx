import Link from 'next/link';
import type { Ref } from 'react';

import { Button } from '@/components/ui/button';
import type { QuoteProblem } from '@/lib/checkout-errors';

type QuoteErrorProps = {
  problem: QuoteProblem;
  /** Product names by id, for naming the products a cart problem is about. */
  nameOf: (productId: string) => string;
  onRetry: () => void;
  retrying: boolean;
  /** Focus lands here when the error appears. */
  alertRef: Ref<HTMLDivElement>;
};

const cartProblemText = (
  { reason, productIds, currency }: NonNullable<QuoteProblem['cartProblem']>,
  nameOf: (productId: string) => string,
): string => {
  const names = productIds.map(nameOf).join(', ');
  return reason === 'price'
    ? `These items aren't sold in ${currency ?? 'your currency'}: ${names}.`
    : `Not enough stock for: ${names}.`;
};

/** Quote errors that aren't about the email or coupon field. Renders nothing for those. */
export const QuoteError = ({
  problem,
  nameOf,
  onRetry,
  retrying,
  alertRef,
}: QuoteErrorProps) => {
  const { cartProblem, summary, generic } = problem;
  if (!cartProblem && !summary && !generic) return null;

  return (
    <div
      ref={alertRef}
      role="alert"
      tabIndex={-1}
      className="flex flex-col items-start gap-2 rounded-lg border border-destructive/50 p-4"
    >
      {cartProblem && (
        <>
          <p>{cartProblemText(cartProblem, nameOf)}</p>
          <Link href="/cart" className="underline underline-offset-4">
            Edit cart
          </Link>
        </>
      )}
      {summary && (
        <>
          <ul className="list-disc pl-5">
            {summary.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
          <Link href="/cart" className="underline underline-offset-4">
            Edit cart
          </Link>
        </>
      )}
      {generic && (
        <>
          <p>We couldn&apos;t load your order summary.</p>
          <Button variant="outline" disabled={retrying} onClick={onRetry}>
            {retrying ? 'Retrying…' : 'Retry'}
          </Button>
        </>
      )}
    </div>
  );
};
