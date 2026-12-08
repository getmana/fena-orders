import { Injectable } from '@nestjs/common';
import { DomainError } from '../../errors/domain-error';
import { PrismaService } from '../../prisma/prisma.service';
import type { PricingProduct } from '../../products/services/products.service';
import {
  OrderPricingService,
  type PricingRequest,
} from './order-pricing.service';
import { type QuoteView, toQuoteView } from './quote.view';

const isShort = (product: PricingProduct, quantity: number): boolean =>
  !product.allowSellingWhenOutOfStock && product.inStock < quantity;

const assertInStock = (
  products: readonly PricingProduct[],
  request: PricingRequest,
): void => {
  const productIds = products
    .filter((product, index) => isShort(product, request.items[index].quantity))
    .map((product) => product.id);
  if (productIds.length > 0) {
    throw new DomainError('OUT_OF_STOCK', { productIds });
  }
};

@Injectable()
export class QuoteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: OrderPricingService,
  ) {}

  async quote(request: PricingRequest): Promise<QuoteView> {
    const result = await this.pricing.price(this.prisma, request);
    assertInStock(result.products, request);
    return toQuoteView(result);
  }
}
