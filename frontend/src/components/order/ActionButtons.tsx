import { Button } from '@/components/ui/button';
import type { SimulatedOutcome } from '@/lib/api/types';
import type { OrderAction } from '@/lib/order-status';

const VERBS: Readonly<Record<OrderAction, string>> = {
  pay: 'Pay',
  refund: 'Refund',
};

const OUTCOMES = [
  { outcome: 'success', label: 'simulate success', variant: 'default' },
  { outcome: 'failure', label: 'simulate failure', variant: 'outline' },
] as const satisfies readonly {
  outcome: SimulatedOutcome;
  label: string;
  variant: 'default' | 'outline';
}[];

type ActionButtonsProps = {
  action: OrderAction;
  /** The outcome of the request in flight; both buttons are disabled meanwhile. */
  pendingOutcome: SimulatedOutcome | undefined;
  onSend: (outcome: SimulatedOutcome) => void;
};

/** "Pay (simulate success)" / "Pay (simulate failure)", or the Refund pair. */
export const ActionButtons = ({
  action,
  pendingOutcome,
  onSend,
}: ActionButtonsProps) => (
  <div className="flex flex-col gap-2 sm:flex-row">
    {OUTCOMES.map(({ outcome, label, variant }) => (
      <Button
        key={outcome}
        size="lg"
        variant={variant}
        disabled={pendingOutcome !== undefined}
        onClick={() => onSend(outcome)}
      >
        {pendingOutcome === outcome
          ? 'Sending…'
          : `${VERBS[action]} (${label})`}
      </Button>
    ))}
  </div>
);
