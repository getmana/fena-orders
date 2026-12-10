import type { Ref } from 'react';

import { Button } from '@/components/ui/button';
import type { PlaceOrderProblem } from '@/lib/checkout-errors';

type PlaceOrderButtonProps = {
  onClick: () => void;
  disabled: boolean;
  pending: boolean;
  problem: PlaceOrderProblem | null;
  alertRef: Ref<HTMLParagraphElement>;
};

export const PlaceOrderButton = ({
  onClick,
  disabled,
  pending,
  problem,
  alertRef,
}: PlaceOrderButtonProps) => (
  <div className="flex flex-col gap-2">
    {problem && (
      <p ref={alertRef} role="alert" tabIndex={-1} className="text-destructive">
        {problem.message}
      </p>
    )}
    <Button
      size="lg"
      className="sm:self-end"
      disabled={disabled || pending}
      onClick={onClick}
    >
      {pending ? 'Placing order…' : 'Place order'}
    </Button>
  </div>
);
