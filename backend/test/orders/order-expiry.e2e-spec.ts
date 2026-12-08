import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  createCoupon,
  createCustomer,
  createProduct,
  truncateAll,
} from '@test/helpers/e2e';
import { AppConfigModule } from '../../src/config';
import type { PaymentStatus } from '../../src/generated/prisma/enums';
import { OrdersModule } from '../../src/orders/orders.module';
import { OrderCreationService } from '../../src/orders/services/order-creation.service';
import { OrderExpiryService } from '../../src/orders/services/order-expiry.service';
import { PrismaService } from '../../src/prisma/prisma.service';

const START_STOCK = 10;
const ORDERED_QUANTITY = 2;

describe('Order expiry', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let creation: OrderCreationService;
  let expiry: OrderExpiryService;

  beforeAll(async () => {
    // Not WorkerModule: without ScheduleModule and OrderExpiryJob no timer
    // runs, and the test calls expireOverdue() itself.
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, OrdersModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    creation = moduleRef.get(OrderCreationService);
    expiry = moduleRef.get(OrderExpiryService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  // A real order (stock and coupon reserved), then moved past its deadline.
  const createOverdueOrder = async (paymentStatus: PaymentStatus) => {
    const customer = await createCustomer(prisma);
    const product = await createProduct(prisma, { inStock: START_STOCK });
    const coupon = await createCoupon(prisma, customer.id);
    const order = await creation.create(
      {
        email: customer.email,
        items: [{ productId: product.id, quantity: ORDERED_QUANTITY }],
        couponCode: coupon.code,
      },
      randomUUID(),
    );
    await prisma.$executeRaw`
      UPDATE orders
      SET expires_at = now() - interval '1 second',
          payment_status = ${paymentStatus}::payment_status
      WHERE id = ${order.id}::uuid`;
    return { customer, product, coupon, order };
  };

  const readState = async (ids: {
    orderId: string;
    productId: string;
    couponId: string;
    customerId: string;
  }) => {
    const [order, product, coupon, customer] = await Promise.all([
      prisma.order.findUniqueOrThrow({ where: { id: ids.orderId } }),
      prisma.product.findUniqueOrThrow({ where: { id: ids.productId } }),
      prisma.coupon.findUniqueOrThrow({ where: { id: ids.couponId } }),
      prisma.customer.findUniqueOrThrow({ where: { id: ids.customerId } }),
    ]);
    return {
      paymentStatus: order.paymentStatus,
      inStock: product.inStock,
      couponUsed: coupon.expired,
      abandonedOrdersCount: customer.abandonedOrdersCount,
    };
  };

  it('expires an overdue unpaid order once, releasing stock and coupon, even with two sweeps at once', async () => {
    const { customer, product, coupon, order } =
      await createOverdueOrder('unpaid');

    const counts = await Promise.all([
      expiry.expireOverdue(),
      expiry.expireOverdue(),
    ]);

    expect(counts.sort((a, b) => a - b)).toEqual([0, 1]);
    expect(
      await readState({
        orderId: order.id,
        productId: product.id,
        couponId: coupon.id,
        customerId: customer.id,
      }),
    ).toEqual({
      paymentStatus: 'expired',
      inStock: START_STOCK,
      couponUsed: false,
      abandonedOrdersCount: 1,
    });
  });

  it('leaves an overdue processing order alone', async () => {
    const { customer, product, coupon, order } =
      await createOverdueOrder('processing');

    expect(await expiry.expireOverdue()).toBe(0);
    expect(
      await readState({
        orderId: order.id,
        productId: product.id,
        couponId: coupon.id,
        customerId: customer.id,
      }),
    ).toEqual({
      paymentStatus: 'processing',
      inStock: START_STOCK - ORDERED_QUANTITY,
      couponUsed: true,
      abandonedOrdersCount: 0,
    });
  });
});
