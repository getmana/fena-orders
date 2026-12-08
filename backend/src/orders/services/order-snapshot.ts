import type { Prisma } from '../../generated/prisma/client';
import type { PricingResult } from './order-pricing.service';

export type OrderIdentity = {
  idempotencyKey: string;
  requestHash: string;
  createdAt: Date;
  expiresAt: Date;
};

// The order row and its lines as a snapshot of the pricing result
// (docs/DECISIONS.md, "Orders" #1–2): later price, coupon or rate changes
// never alter a placed order.
export const toOrderCreateData = (
  { customer, products, coupon, priced }: PricingResult,
  identity: OrderIdentity,
): Prisma.OrderUncheckedCreateInput => ({
  ...identity,
  customerId: customer.id,
  currency: priced.currency,
  deliveryCountry: customer.deliveryCountry,
  vatRateBps: priced.vatRateBps,
  couponId: coupon?.id ?? null,
  couponCode: coupon?.code ?? null,
  couponPercentBps: coupon?.discountPercentBps ?? null,
  couponCategory: coupon?.category ?? null,
  subtotalMinor: priced.subtotalMinor,
  discountMinor: priced.discountMinor,
  vatMinor: priced.vatMinor,
  totalMinor: priced.totalMinor,
  items: {
    createMany: {
      data: priced.lines.map((line, index) => ({
        productId: line.productId,
        productName: products[index].name,
        category: products[index].category,
        unitPriceMinor: line.unitPriceMinor,
        quantity: line.quantity,
        subtotalMinor: line.subtotalMinor,
        discountMinor: line.discountMinor,
      })),
    },
  },
});
