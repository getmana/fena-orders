import { Injectable } from '@nestjs/common';
import {
  CouponsService,
  type UsableCoupon,
} from '../../customers/services/coupons.service';
import {
  CustomersService,
  type PricingCustomer,
} from '../../customers/services/customers.service';
import type { Prisma } from '../../generated/prisma/client';
import {
  type PricingProduct,
  ProductsService,
} from '../../products/services/products.service';
import { type PricedOrder, priceOrder } from '../domain/pricing';

export type PricingRequest = {
  email: string; // trimmed and lowercased
  items: readonly { productId: string; quantity: number }[];
  couponCode?: string; // trimmed and uppercased
};

export type PricingResult = {
  customer: PricingCustomer;
  products: PricingProduct[]; // same order as request.items and priced.lines
  coupon: UsableCoupon | null;
  priced: PricedOrder;
};

// Loads everything pricing needs and prices the order. Takes the db client so
// order creation can run it inside its own transaction. No stock check here:
// order creation reserves stock with a conditional UPDATE instead.
@Injectable()
export class OrderPricingService {
  constructor(
    private readonly customers: CustomersService,
    private readonly coupons: CouponsService,
    private readonly products: ProductsService,
  ) {}

  async price(
    db: Prisma.TransactionClient,
    request: PricingRequest,
  ): Promise<PricingResult> {
    const customer = await this.customers.findByEmail(db, request.email);
    return this.priceForCustomer(db, customer, request);
  }

  // For callers that already loaded the customer (order creation needs its id
  // for the idempotency lock before pricing).
  async priceForCustomer(
    db: Prisma.TransactionClient,
    customer: PricingCustomer,
    request: PricingRequest,
  ): Promise<PricingResult> {
    const products = await this.products.findForPricing(
      db,
      request.items.map((item) => item.productId),
    );
    const coupon = request.couponCode
      ? await this.coupons.findUsable(db, customer.id, request.couponCode)
      : null;

    const priced = priceOrder({
      currency: customer.orderCurrency,
      deliveryCountry: customer.deliveryCountry,
      lines: products.map((product, index) => ({
        productId: product.id,
        category: product.category,
        quantity: request.items[index].quantity,
        prices: product.prices,
      })),
      coupon: coupon ?? undefined,
    });

    return { customer, products, coupon, priced };
  }
}
