import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { OutboxType } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { EMAIL_QUEUE, PAYMENT_REQUESTS_QUEUE } from '../../queues/queue-names';

const RELAY_BATCH_SIZE = 100;

type PendingRow = { id: string; type: OutboxType; payload: unknown };

// The only publisher (docs/DECISIONS.md, "Payments, outbox and idempotency"
// #4, #5 and #11). SKIP LOCKED lets several workers split the pending rows.
// If an enqueue fails, the whole transaction rolls back: jobs already added
// stay in Redis, and the next tick re-adds them with the same jobId, which
// BullMQ ignores while the first job is still stored.
@Injectable()
export class OutboxRelay {
  private readonly queues: Record<OutboxType, Queue>;

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(PAYMENT_REQUESTS_QUEUE) paymentRequests: Queue,
    @InjectQueue(EMAIL_QUEUE) email: Queue,
  ) {
    this.queues = {
      payment_requested: paymentRequests,
      refund_requested: paymentRequests,
      confirmation_email: email,
    };
  }

  /** Publishes one batch of unpublished rows; returns how many it published. */
  publishPending(): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<PendingRow[]>`
        SELECT id, type, payload FROM outbox
        WHERE published_at IS NULL
        ORDER BY created_at, id
        LIMIT ${RELAY_BATCH_SIZE}
        FOR UPDATE SKIP LOCKED`;
      if (rows.length === 0) return 0;

      for (const { id, type, payload } of rows) {
        await this.queues[type].add(type, payload, { jobId: id });
      }

      const ids = rows.map(({ id }) => id);
      await tx.$executeRaw`
        UPDATE outbox SET published_at = now()
        WHERE id = ANY(${ids}::uuid[])`;
      return rows.length;
    });
  }
}
