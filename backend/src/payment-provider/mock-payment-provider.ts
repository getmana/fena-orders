import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { Env } from '../config';
import type { SimulatedOutcome } from '../generated/prisma/enums';
import { MOCK_PROVIDER_WEBHOOKS_QUEUE } from '../queues/queue-names';
import { MOCK_WEBHOOK_JOB_NAME, type MockWebhookJobData } from './mock-webhook';
import {
  PaymentProvider,
  type ProviderAcceptance,
  type ProviderRequest,
} from './payment-provider';
import { ProviderUnavailableError } from './payment-provider.errors';

const MOCK_WEBHOOK_DELAY_MS = 2_000;

const WEBHOOK_OUTCOME: Record<SimulatedOutcome, MockWebhookJobData['outcome']> =
  {
    success: 'succeeded',
    failure: 'failed',
  };

@Injectable()
export class MockPaymentProvider extends PaymentProvider {
  constructor(
    private readonly config: ConfigService<Env, true>,
    @InjectQueue(MOCK_PROVIDER_WEBHOOKS_QUEUE)
    private readonly webhooks: Queue<MockWebhookJobData>,
  ) {
    super();
  }

  async request({
    idempotencyKey,
    simulatedOutcome,
  }: ProviderRequest): Promise<ProviderAcceptance> {
    const failureRate = this.config.get('MOCK_PROVIDER_FAILURE_RATE', {
      infer: true,
    });
    if (Math.random() < failureRate) {
      throw new ProviderUnavailableError(
        'Mock provider unavailable (MOCK_PROVIDER_FAILURE_RATE)',
      );
    }

    await this.webhooks.add(
      MOCK_WEBHOOK_JOB_NAME,
      {
        eventId: `evt_${idempotencyKey}`,
        attemptId: idempotencyKey,
        outcome: WEBHOOK_OUTCOME[simulatedOutcome],
      },
      { jobId: idempotencyKey, delay: MOCK_WEBHOOK_DELAY_MS },
    );
    return { providerReference: `mock_${idempotencyKey}` };
  }
}
