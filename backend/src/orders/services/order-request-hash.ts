import { createHash } from 'node:crypto';
import { sortByProductId } from '../../products/services/products.service';
import type { PricingRequest } from './order-pricing.service';

// Equivalent bodies must hash the same: the input is already normalised by
// validation, the keys are in a fixed order and the items are sorted.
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
