import { Injectable } from '@nestjs/common';
import { DomainError } from '../../errors/domain-error';
import type { Category, Country, Currency } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import type { PricingProduct } from '../../products/services/products.service';
import {
  OrderPricingService,
  type PricingRequest,
  type PricingResult,
} from './order-pricing.service';

export type QuoteLineView = {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: number;
  subtotalMinor: number;
  discountMinor: number;
};

export type QuoteView = {
  currency: Currency;
  deliveryCountry: Country;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  coupon: {
    code: string;
    discountPercentBps: number;
    category: Category | null;
  } | null;
  lines: QuoteLineView[];
};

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

const toQuoteView = ({
  customer,
  products,
  coupon,
  priced,
}: PricingResult): QuoteView => ({
  currency: priced.currency,
  deliveryCountry: customer.deliveryCountry,
  vatRateBps: priced.vatRateBps,
  subtotalMinor: priced.subtotalMinor,
  discountMinor: priced.discountMinor,
  vatMinor: priced.vatMinor,
  totalMinor: priced.totalMinor,
  coupon: coupon && {
    code: coupon.code,
    discountPercentBps: coupon.discountPercentBps,
    category: coupon.category,
  },
  lines: priced.lines.map((line, index) => ({
    productId: line.productId,
    productName: products[index].name,
    quantity: line.quantity,
    unitPriceMinor: line.unitPriceMinor,
    subtotalMinor: line.subtotalMinor,
    discountMinor: line.discountMinor,
  })),
});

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
