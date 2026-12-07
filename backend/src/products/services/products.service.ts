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
}
