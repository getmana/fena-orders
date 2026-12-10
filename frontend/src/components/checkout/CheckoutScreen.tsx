'use client';

import { EmptyCart } from '@/components/cart/CartStates';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';
import { Skeleton } from '@/components/ui/skeleton';
import { useCheckoutQuote } from '@/hooks/use-checkout-quote';
import { usePlaceOrder } from '@/hooks/use-place-order';
import { removedNotice } from '@/lib/cart-messages';
import { useHydrated } from '@/stores/hydration';

const CheckoutSkeleton = () => (
  <>
    <p className="sr-only" role="status">
      Loading checkout…
    </p>
    <div aria-hidden className="flex flex-col gap-3">
      <Skeleton className="h-5 w-16" />
      <Skeleton className="h-8 w-full max-w-sm" />
    </div>
  </>
);

/**
 * The hooks live here, above the gates, so a placed order (which empties the
 * cart) shows "Opening your order…" rather than the empty cart, and the
 * removed-items notice survives a cart emptied by the prune.
 */
export const CheckoutScreen = () => {
  const hydrated = useHydrated();
  const checkout = useCheckoutQuote();
  const placeOrder = usePlaceOrder();

  const renderContent = () => {
    if (!hydrated) return <CheckoutSkeleton />;
    if (placeOrder.isSuccess) return <p>Order placed. Opening your order…</p>;
    if (checkout.items.length === 0) return <EmptyCart />;
    return <CheckoutForm checkout={checkout} placeOrder={placeOrder} />;
  };

  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold">Checkout</h1>
      {/* Always rendered, so screen readers pick up the notice when it appears. */}
      <p role="status" className="mb-4 min-h-5 text-sm">
        {removedNotice(checkout.removedCount)}
      </p>
      {renderContent()}
    </>
  );
};
