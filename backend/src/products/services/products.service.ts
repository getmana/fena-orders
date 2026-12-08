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

export type StockItem = { productId: string; quantity: number };

// Code-unit order, not localeCompare: every process must sort ids the same way.
// Also used to normalise the order request hash.
export const sortByProductId = <T extends StockItem>(
  items: readonly T[],
): T[] =>
  [...items].sort((a, b) =>
    a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0,
  );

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

  // Conditional decrement per product, in sorted id order so concurrent
  // multi-item orders lock rows in the same order and can't deadlock. Tries
  // every product before failing, so the error lists all short ids.
  // 0 rows updated means short: unknown ids were already rejected by pricing.
  async reserveStock(
    tx: Prisma.TransactionClient,
    items: readonly StockItem[],
  ): Promise<void> {
    const shortIds: string[] = [];
    for (const { productId, quantity } of sortByProductId(items)) {
      const { count } = await tx.product.updateMany({
        where: {
          id: productId,
          OR: [
            { inStock: { gte: quantity } },
            { allowSellingWhenOutOfStock: true },
          ],
        },
        data: { inStock: { decrement: quantity } },
      });
      if (count === 0) shortIds.push(productId);
    }
    if (shortIds.length > 0) {
      throw new DomainError('OUT_OF_STOCK', { productIds: shortIds });
    }
  }

  async releaseStock(
    tx: Prisma.TransactionClient,
    items: readonly StockItem[],
  ): Promise<void> {
    for (const { productId, quantity } of sortByProductId(items)) {
      await tx.product.updateMany({
        where: { id: productId },
        data: { inStock: { increment: quantity } },
      });
    }
  }
}
