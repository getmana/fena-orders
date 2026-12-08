import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { truncateAll } from '@test/helpers/e2e';
import { AppConfigModule } from '../../src/config';
import { OutboxRelay } from '../../src/outbox/jobs/outbox-relay';
import { OutboxService } from '../../src/outbox/services/outbox.service';
import { PrismaModule } from '../../src/prisma/prisma.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import {
  EMAIL_QUEUE,
  PAYMENT_REQUESTS_QUEUE,
} from '../../src/queues/queue-names';
import { QueuesModule } from '../../src/queues/queues.module';

describe('Outbox relay', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let relay: OutboxRelay;
  let paymentRequests: Queue;
  let queues: Queue[];
  const outbox = new OutboxService();

  beforeAll(async () => {
    // Not WorkerModule: without ScheduleModule and OutboxRelayJob no timer runs,
    // and the test calls publishPending() itself.
    moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, QueuesModule, PrismaModule],
      providers: [OutboxRelay],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    relay = moduleRef.get(OutboxRelay);
    paymentRequests = moduleRef.get(getQueueToken(PAYMENT_REQUESTS_QUEUE));
    queues = [paymentRequests, moduleRef.get(getQueueToken(EMAIL_QUEUE))];
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(async () => {
    await truncateAll(prisma);
    // obliterate, not drain: completed and failed jobs go too, and they are
    // what makes BullMQ ignore a duplicate jobId.
    await Promise.all(queues.map((queue) => queue.obliterate({ force: true })));
  });

  it('enqueues a row republished after a relay crash only once', async () => {
    const payload = { attemptId: randomUUID() };
    await prisma.$transaction((tx) =>
      outbox.add(tx, { type: 'payment_requested', payload }),
    );

    expect(await relay.publishPending()).toBe(1);

    // Simulates a crash after enqueueing and before saving published_at.
    await prisma.$executeRaw`UPDATE outbox SET published_at = NULL`;
    expect(await relay.publishPending()).toBe(1);

    const row = await prisma.outboxMessage.findFirstOrThrow();
    expect(row.publishedAt).not.toBeNull();
    const jobs = await paymentRequests.getJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].id).toBe(row.id);
    expect(jobs[0].name).toBe('payment_requested');
    expect(jobs[0].data).toEqual(payload);
  });
});
