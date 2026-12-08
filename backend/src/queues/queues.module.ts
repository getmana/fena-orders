import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DefaultJobOptions } from 'bullmq';
import type { Env } from '../config';
import { EMAIL_QUEUE, PAYMENT_REQUESTS_QUEUE } from './queue-names';

const MAX_JOB_ATTEMPTS = 5;
const PAYMENT_BACKOFF_BASE_MS = 1_000;
const EMAIL_BACKOFF_BASE_MS = 2_000;
// Completed jobs are kept for a day so that a job the relay enqueues twice
// (same jobId = outbox id) is ignored by BullMQ (docs/DECISIONS.md,
// "Payments, outbox and idempotency" #5).
const COMPLETED_JOB_RETENTION_S = 24 * 60 * 60;

const retriedJobOptions = (backoffBaseMs: number): DefaultJobOptions => ({
  attempts: MAX_JOB_ATTEMPTS,
  backoff: { type: 'exponential', delay: backoffBaseMs },
  removeOnComplete: { age: COMPLETED_JOB_RETENTION_S },
  // Failed jobs stay in the failed set (the DLQ) for alerting and manual replay.
  removeOnFail: false,
});

// Imported only by WorkerModule: the API never enqueues (the relay is the only publisher).
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: { url: config.get('REDIS_URL', { infer: true }) },
      }),
    }),
    BullModule.registerQueue(
      {
        name: PAYMENT_REQUESTS_QUEUE,
        defaultJobOptions: retriedJobOptions(PAYMENT_BACKOFF_BASE_MS),
      },
      {
        name: EMAIL_QUEUE,
        defaultJobOptions: retriedJobOptions(EMAIL_BACKOFF_BASE_MS),
      },
    ),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
