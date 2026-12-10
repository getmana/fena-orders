import type { OrderItemRequest, OrderRequest } from '@/lib/api/types';

/** The body of `POST /orders/quote` and `POST /orders`; no `couponCode` key when none is applied. */
export const buildOrderRequest = (
  email: string,
  items: readonly OrderItemRequest[],
  couponCode: string | undefined,
): OrderRequest => ({
  email,
  items: items.map(({ productId, quantity }) => ({ productId, quantity })),
  ...(couponCode !== undefined && { couponCode }),
});

const byProductId = (a: OrderItemRequest, b: OrderItemRequest): number =>
  a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0;

/**
 * Identifies "the same order request" for idempotency: the body with items
 * sorted by product id, so reordering cart lines isn't a new request (the
 * backend's request hash sorts the same way).
 */
export const orderFingerprint = ({
  email,
  items,
  couponCode,
}: OrderRequest): string =>
  JSON.stringify({
    email,
    items: [...items].sort(byProductId),
    couponCode: couponCode ?? null,
  });
