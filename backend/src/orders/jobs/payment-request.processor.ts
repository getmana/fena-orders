import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import type { OutboxMessage } from '../../outbox/services/outbox.service';
import { PaymentProvider } from '../../payment-provider/payment-provider';
import { ProviderRejectedError } from '../../payment-provider/payment-provider.errors';
import { callCount, errorMessage, isLastCall } from '../../queues/job-calls';
import { PAYMENT_REQUESTS_QUEUE } from '../../queues/queue-names';
import { PaymentAttemptService } from '../services/payment-attempt.service';
import { PaymentSettlementService } from '../services/payment-settlement.service';

const PAYMENT_REQUEST_CONCURRENCY = 10;

type PaymentRequestJobData = Extract<
  OutboxMessage,
  { type: 'payment_requested' | 'refund_requested' }
>['payload'];

// Sends a pending attempt (payment or refund) to the provider; the result
// arrives later by webhook (docs/DECISIONS.md, "Payments" #3).
//
// Giving up is decided here, on the job's last call, not in an
// @OnWorkerEvent('failed') handler: that event fires once, after BullMQ has
// already moved the job to the failed set, so if the handler crashed (e.g.
// Postgres briefly down) nothing would ever run it again and the order would
// stay in `processing` for good. Here, a failure to record the outcome fails
// the call itself, visibly, and the job can be retried by hand.
@Processor(PAYMENT_REQUESTS_QUEUE, { concurrency: PAYMENT_REQUEST_CONCURRENCY })
export class PaymentRequestProcessor extends WorkerHost {
  private readonly logger = new Logger(PaymentRequestProcessor.name);

  constructor(
    private readonly provider: PaymentProvider,
    private readonly attempts: PaymentAttemptService,
    private readonly settlement: PaymentSettlementService,
  ) {
    super();
  }

  async process(job: Job<PaymentRequestJobData>): Promise<void> {
    const { attemptId } = job.data;
    // Re-check before acting: a duplicate job or a late retry is a no-op.
    const attempt = await this.attempts.findPending(attemptId);
    if (!attempt) {
      this.logger.log(`Attempt ${attemptId} is no longer pending; skipped`);
      return;
    }

    let providerReference: string;
    try {
      ({ providerReference } = await this.provider.request({
        idempotencyKey: attempt.id,
        type: attempt.type,
        amountMinor: attempt.amountMinor,
        currency: attempt.currency,
        simulatedOutcome: attempt.simulatedOutcome,
      }));
    } catch (error) {
      const { call, maxCalls } = callCount(job);
      this.logger.warn(
        `Provider call ${call}/${maxCalls} failed for attempt ${attemptId}: ${errorMessage(error)}`,
      );
      if (error instanceof ProviderRejectedError) {
        await this.settlement.fail(attemptId, 'provider_rejected');
        throw new UnrecoverableError(`Provider rejected attempt ${attemptId}`);
      }
      if (isLastCall(job)) {
        await this.settlement.fail(attemptId, 'provider_unavailable');
      }
      throw error;
    }

    // Outside the try: an error in our own database must never mark the
    // payment failed. The job retries, and the webhook settles it anyway.
    await this.attempts.saveProviderReference(attemptId, providerReference);
  }
}
