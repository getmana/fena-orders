import { Injectable } from '@nestjs/common';
import { DomainError } from '../../errors/domain-error';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const PRODUCT_VIEW_SELECT = {
  id: true,
  name: true,
  shortDescription: true,
  category: true,
  inStock: true,
  allowSellingWhenOutOfStock: true,
  prices: {
    select: { currency: true, amountMinor: true },
    orderBy: { currency: 'asc' },
  },
} satisfies Prisma.ProductSelect;

export type ProductView = Prisma.ProductGetPayload<{
  select: typeof PRODUCT_VIEW_SELECT;
}>;

const PRICING_PRODUCT_SELECT = {
  id: true,
  name: true,
  category: true,
  inStock: true,
  allowSellingWhenOutOfStock: true,
  prices: { select: { currency: true, amountMinor: true } },
} satisfies Prisma.ProductSelect;

export type PricingProduct = Prisma.ProductGetPayload<{
  select: typeof PRICING_PRODUCT_SELECT;
}>;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<ProductView[]> {
    return this.prisma.product.findMany({
      select: PRODUCT_VIEW_SELECT,
      orderBy: { id: 'asc' },
    });
  }

  async findOne(productId: string): Promise<ProductView> {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: PRODUCT_VIEW_SELECT,
    });
    if (!product) {
      throw new DomainError('PRODUCT_NOT_FOUND', { productId });
    }
    return product;
  }

  async findForPricing(
    db: Prisma.TransactionClient,
    productIds: readonly string[],
  ): Promise<PricingProduct[]> {
    const found = await db.product.findMany({
      where: { id: { in: [...productIds] } },
      select: PRICING_PRODUCT_SELECT,
    });
    const byId = new Map(found.map((product) => [product.id, product]));
    const missing = productIds.filter((id) => !byId.has(id));
    if (missing.length > 0) {
      throw new DomainError('PRODUCT_NOT_FOUND', { productIds: missing });
    }
    return productIds.map((id) => byId.get(id) as PricingProduct);
  }
}
