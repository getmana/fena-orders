import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { type Queue, QueueEvents } from 'bullmq';
import { createCustomer, createProduct, truncateAll } from '@test/helpers/e2e';
import { AppConfigModule, type Env } from '../../src/config';
import { Mailer } from '../../src/mailer/mailer';
import { MailerUnavailableError } from '../../src/mailer/mailer.errors';
import { ConfirmationEmailProcessor } from '../../src/orders/jobs/confirmation-email.processor';
import { OrdersModule } from '../../src/orders/orders.module';
import { OrderCreationService } from '../../src/orders/services/order-creation.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { EMAIL_QUEUE } from '../../src/queues/queue-names';
import { QueuesModule } from '../../src/queues/queues.module';

// The queue's real options (5 attempts, exponential backoff from 2 s) take
// about 30 s to exhaust; the test overrides them on the job to stay fast.
const EMAIL_TEST_ATTEMPTS = 3;
const EMAIL_TEST_BACKOFF_MS = 10;

describe('Confirmation email', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let emailQueue: Queue;
  let queueEvents: QueueEvents;
  const send = jest.fn<Promise<void>, Parameters<Mailer['send']>>(() =>
    Promise.reject(new MailerUnavailableError('mailer down (test)')),
  );

  beforeAll(async () => {
    // QueuesModule + the processor: a real BullMQ worker runs, because ending
    // in the failed set is BullMQ's own behaviour. No WorkerModule, so no
    // timers (relay, sweeper) run.
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, QueuesModule, OrdersModule],
      providers: [
        ConfirmationEmailProcessor,
        { provide: Mailer, useValue: { send } },
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    emailQueue = moduleRef.get(getQueueToken(EMAIL_QUEUE));
    const config = moduleRef.get<ConfigService<Env, true>>(ConfigService);
    queueEvents = new QueueEvents(EMAIL_QUEUE, {
      connection: { url: config.get('REDIS_URL', { infer: true }) },
    });
    await queueEvents.waitUntilReady();
  });

  afterAll(async () => {
    await queueEvents.close();
    await moduleRef.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    await emailQueue.obliterate({ force: true });
    send.mockClear();
  });

  it('with the mailer always failing, the order stays paid and the job ends in the failed set', async () => {
    const customer = await createCustomer(prisma);
    const product = await createProduct(prisma);
    const order = await moduleRef.get(OrderCreationService).create(
      {
        email: customer.email,
        items: [{ productId: product.id, quantity: 1 }],
      },
      randomUUID(),
    );
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: 'paid' },
    });

    const job = await emailQueue.add(
      'confirmation_email',
      { orderId: order.id },
      {
        attempts: EMAIL_TEST_ATTEMPTS,
        backoff: { type: 'fixed', delay: EMAIL_TEST_BACKOFF_MS },
      },
    );

    await expect(job.waitUntilFinished(queueEvents)).rejects.toThrow(
      'mailer down (test)',
    );

    expect(await job.getState()).toBe('failed');
    const failedJob = await emailQueue.getJob(job.id!);
    expect(failedJob?.attemptsMade).toBe(EMAIL_TEST_ATTEMPTS);
    expect(send).toHaveBeenCalledTimes(EMAIL_TEST_ATTEMPTS);
    for (const [message] of send.mock.calls) {
      expect(message.idempotencyKey).toBe(`order-confirmation/${order.id}`);
    }
    const { paymentStatus } = await prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      select: { paymentStatus: true },
    });
    expect(paymentStatus).toBe('paid');
  });
});
