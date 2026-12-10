import { Injectable, Logger } from '@nestjs/common';
import { CouponsService } from '../../customers/services/coupons.service';
import { CustomersService } from '../../customers/services/customers.service';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductsService } from '../../products/services/products.service';
import { sourcesOf } from '../domain/order-state-machine';

const EXPIRABLE_STATUSES = sourcesOf('expired');
const EXPIRY_BATCH_SIZE = 500;

type ExpiredOrder = { customerId: string; couponId: string | null };

@Injectable()
export class OrderExpiryService {
  private readonly logger = new Logger(OrderExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
    private readonly coupons: CouponsService,
    private readonly customers: CustomersService,
  ) {}

  async expireIfOverdue(
    tx: Prisma.TransactionClient,
    orderId: string,
  ): Promise<boolean> {
    const [expired] = await tx.$queryRaw<ExpiredOrder[]>`
      UPDATE orders SET payment_status = 'expired', updated_at = now()
      WHERE id = ${orderId}::uuid
        AND payment_status = ANY(${EXPIRABLE_STATUSES}::payment_status[])
        AND expires_at <= now()
      RETURNING customer_id AS "customerId", coupon_id AS "couponId"`;
    if (!expired) return false;

    const items = await tx.orderItem.findMany({
      where: { orderId },
      select: { productId: true, quantity: true },
    });
    await this.products.releaseStock(tx, items);
    if (expired.couponId) {
      await this.coupons.release(tx, expired.couponId);
    }
    await this.customers.incrementAbandonedOrders(tx, expired.customerId);
    return true;
  }

  async expireOverdue(): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM orders
      WHERE payment_status = ANY(${EXPIRABLE_STATUSES}::payment_status[])
        AND expires_at <= now()
      ORDER BY expires_at, id
      LIMIT ${EXPIRY_BATCH_SIZE}`;

    let expiredCount = 0;
    for (const { id } of rows) {
      try {
        const expired = await this.prisma.$transaction((tx) =>
          this.expireIfOverdue(tx, id),
        );
        if (expired) expiredCount += 1;
      } catch (error) {
        this.logger.error(
          `Failed to expire order ${id}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    return expiredCount;
  }
}
