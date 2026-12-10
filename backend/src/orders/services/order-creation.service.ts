import { Injectable } from '@nestjs/common';
import { CouponsService } from '../../customers/services/coupons.service';
import { CustomersService } from '../../customers/services/customers.service';
import { DomainError } from '../../errors/domain-error';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductsService } from '../../products/services/products.service';
import {
  OrderPricingService,
  type PricingRequest,
} from './order-pricing.service';
import { hashOrderRequest } from './order-request-hash';
import { toOrderCreateData } from './order-snapshot';
import { ORDER_VIEW_SELECT, type OrderView, toOrderView } from './order.view';

const ORDER_TTL_MINUTES = 10;

type OrderTimestamps = { createdAt: Date; expiresAt: Date };

@Injectable()
export class OrderCreationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customers: CustomersService,
    private readonly pricing: OrderPricingService,
    private readonly products: ProductsService,
    private readonly coupons: CouponsService,
  ) {}

  create(request: PricingRequest, idempotencyKey: string): Promise<OrderView> {
    const requestHash = hashOrderRequest(request);
    return this.prisma.$transaction(async (tx) => {
      const customer = await this.customers.findByEmail(tx, request.email);
      await lockIdempotencyKey(tx, customer.id, idempotencyKey);

      const existing = await tx.order.findUnique({
        where: {
          customerId_idempotencyKey: {
            customerId: customer.id,
            idempotencyKey,
          },
        },
        select: { ...ORDER_VIEW_SELECT, requestHash: true },
      });
      if (existing) {
        if (existing.requestHash !== requestHash) {
          throw new DomainError('IDEMPOTENCY_KEY_REUSED');
        }
        return toOrderView(existing);
      }

      const priced = await this.pricing.priceForCustomer(tx, customer, request);
      await this.products.reserveStock(tx, request.items);
      if (priced.coupon) {
        await this.coupons.reserve(tx, customer.id, priced.coupon.id);
      }

      const order = await tx.order.create({
        data: toOrderCreateData(priced, {
          idempotencyKey,
          requestHash,
          ...(await readTimestamps(tx)),
        }),
        select: ORDER_VIEW_SELECT,
      });
      return toOrderView(order);
    });
  }
}

// $executeRaw: pg_advisory_xact_lock returns void, which $queryRaw can't deserialise.
const lockIdempotencyKey = async (
  tx: Prisma.TransactionClient,
  customerId: string,
  idempotencyKey: string,
): Promise<void> => {
  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(hashtextextended(${`${customerId}:${idempotencyKey}`}::text, 0))`;
};

const readTimestamps = async (
  tx: Prisma.TransactionClient,
): Promise<OrderTimestamps> => {
  const [timestamps] = await tx.$queryRaw<OrderTimestamps[]>`
    SELECT now() AS "createdAt",
           now() + make_interval(mins => ${ORDER_TTL_MINUTES}::int) AS "expiresAt"`;
  return timestamps;
};
