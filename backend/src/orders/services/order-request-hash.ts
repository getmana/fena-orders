import { createHash } from 'node:crypto';
import { sortByProductId } from '../../products/services/products.service';
import type { PricingRequest } from './order-pricing.service';

// SHA-256 of the normalised request: the same key with a different body gets
// 422. The input is already validated (email lowercased, code uppercased), the
// keys are in a fixed order and items are sorted, so equivalent bodies match.
export const hashOrderRequest = ({
  email,
  couponCode,
  items,
}: PricingRequest): string =>
  createHash('sha256')
    .update(
      JSON.stringify({
        email,
        couponCode: couponCode ?? null,
        items: sortByProductId(items).map(({ productId, quantity }) => ({
          productId,
          quantity,
        })),
      }),
    )
    .digest('hex');
