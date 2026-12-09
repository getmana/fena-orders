'use client';

import { CartLine } from '@/components/cart/CartLine';
import {
  CartLoadError,
  CartSkeleton,
  EmptyCart,
} from '@/components/cart/CartStates';
import { CartSummary } from '@/components/cart/CartSummary';
import { useCartProducts } from '@/hooks/use-cart-products';
import { useRemoveWithFocus } from '@/hooks/use-remove-with-focus';
import type { ProductView } from '@/lib/api/types';
import { estimateCart } from '@/lib/cart-estimate';
import { useCartStore } from '@/stores/cart';
import { useCurrencyStore } from '@/stores/currency';

const NO_PRODUCTS: readonly ProductView[] = [];

const removedNotice = (count: number): string => {
  if (count === 0) return '';
  return count === 1
    ? '1 item is no longer available and was removed from your cart.'
    : `${count} items are no longer available and were removed from your cart.`;
};

export const CartView = () => {
  const items = useCartStore((s) => s.items);
  const currency = useCurrencyStore((s) => s.currency);
  const { products, ready, isError, isRetrying, retry, removedCount } =
    useCartProducts();

  const productsById = new Map(
    (products ?? NO_PRODUCTS).map((product) => [product.id, product]),
  );
  // Lines for products the API no longer returns are being pruned; never shown.
  const lines = items.flatMap((item) => {
    const product = productsById.get(item.productId);
    return product ? [{ product, quantity: item.quantity }] : [];
  });
  const { removeButtonRef, emptyHeadingRef, removeLine } = useRemoveWithFocus(
    lines.map(({ product }) => product.id),
  );

  const renderContent = () => {
    if (!ready) {
      return isError ? (
        <CartLoadError onRetry={() => void retry()} retrying={isRetrying} />
      ) : (
        <CartSkeleton />
      );
    }
    if (lines.length === 0) return <EmptyCart headingRef={emptyHeadingRef} />;

    const estimate = estimateCart(items, products ?? NO_PRODUCTS, currency);
    const estimateById = new Map(
      estimate.lines.map((line) => [line.productId, line]),
    );
    const unpricedNames = estimate.unpricedProductIds.flatMap(
      (id) => productsById.get(id)?.name ?? [],
    );

    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem] lg:items-start">
        <ul className="divide-y">
          {lines.map(({ product, quantity }) => (
            <CartLine
              key={product.id}
              product={product}
              quantity={quantity}
              estimate={estimateById.get(product.id)}
              currency={currency}
              removeButtonRef={removeButtonRef(product.id)}
              onRemove={() => removeLine(product.id)}
            />
          ))}
        </ul>
        <CartSummary
          subtotalMinor={estimate.subtotalMinor}
          currency={currency}
          unpricedNames={unpricedNames}
        />
      </div>
    );
  };

  return (
    <>
      <h1 className="mb-2 text-2xl font-semibold">Cart</h1>
      {/* Always rendered, so screen readers pick up the notice when it appears. */}
      <p role="status" className="mb-4 min-h-5 text-sm">
        {removedNotice(removedCount)}
      </p>
      {renderContent()}
    </>
  );
};
