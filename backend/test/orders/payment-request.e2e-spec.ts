import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Job } from 'bullmq';
import { createCustomer, createProduct, truncateAll } from '@test/helpers/e2e';
import { AppConfigModule } from '../../src/config';
import { PaymentRequestProcessor } from '../../src/orders/jobs/payment-request.processor';
import { OrdersModule } from '../../src/orders/orders.module';
import { OrderCreationService } from '../../src/orders/services/order-creation.service';
import { PaymentRequestService } from '../../src/orders/services/payment-request.service';
import { PaymentProvider } from '../../src/payment-provider/payment-provider';
import { ProviderUnavailableError } from '../../src/payment-provider/payment-provider.errors';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';

const MAX_CALLS = 5;

const alwaysUnavailable: PaymentProvider = {
  request: () =>
    Promise.reject(new ProviderUnavailableError('provider down (test)')),
};

// Only the fields process() reads: a real Job needs a queue and Redis.
const jobOnLastCall = (attemptId: string): Job<{ attemptId: string }> =>
  ({
    data: { attemptId },
    attemptsMade: MAX_CALLS - 1,
    opts: { attempts: MAX_CALLS },
  }) as unknown as Job<{ attemptId: string }>;

describe('Payment request processor', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let processor: PaymentRequestProcessor;

  beforeAll(async () => {
    // No QueuesModule or BullModule: no BullMQ worker starts, and the test
    // calls process() itself.
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, PrismaModule, OrdersModule],
      providers: [
        PaymentRequestProcessor,
        { provide: PaymentProvider, useValue: alwaysUnavailable },
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    processor = moduleRef.get(PaymentRequestProcessor);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
  });

  it('on the last call, a provider that is still down fails the attempt and the order', async () => {
    const customer = await createCustomer(prisma);
    const product = await createProduct(prisma);
    const order = await moduleRef
      .get(OrderCreationService)
      .create(
        {
          email: customer.email,
          items: [{ productId: product.id, quantity: 1 }],
        },
        randomUUID(),
      );
    await moduleRef
      .get(PaymentRequestService)
      .pay(order.id, 'success', randomUUID());
    const { id: attemptId } = await prisma.paymentAttempt.findFirstOrThrow({
      where: { orderId: order.id },
      select: { id: true },
    });

    await expect(processor.process(jobOnLastCall(attemptId))).rejects.toThrow(
      ProviderUnavailableError,
    );

    const attempt = await prisma.paymentAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      select: { status: true, failureReason: true },
    });
    expect(attempt).toEqual({
      status: 'failed',
      failureReason: 'provider_unavailable',
    });
    const { paymentStatus } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { paymentStatus: true },
    });
    expect(paymentStatus).toBe('failed');
  });
});
