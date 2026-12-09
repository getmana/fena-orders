import { Processor, WorkerHost } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import type { Env } from '../../config';
import { MOCK_PROVIDER_WEBHOOKS_QUEUE } from '../../queues/queue-names';
import type { MockWebhookJobData } from '../mock-webhook';

const WEBHOOK_TIMEOUT_MS = 5_000;
const WEBHOOK_CONCURRENCY = 10;

// The mock provider's webhook delivery. Any non-2xx answer, timeout or network
// error throws, so BullMQ resends it, like a real provider does.
@Processor(MOCK_PROVIDER_WEBHOOKS_QUEUE, { concurrency: WEBHOOK_CONCURRENCY })
export class MockWebhookProcessor extends WorkerHost {
  constructor(private readonly config: ConfigService<Env, true>) {
    super();
  }

  async process(job: Job<MockWebhookJobData>): Promise<void> {
    const response = await fetch(
      this.config.get('PAYMENT_WEBHOOK_URL', { infer: true }),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(job.data),
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new Error(
        `Webhook for attempt ${job.data.attemptId} answered ${response.status}`,
      );
    }
  }
}
