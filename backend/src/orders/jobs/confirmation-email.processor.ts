import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { Mailer } from '../../mailer/mailer';
import { MailerRejectedError } from '../../mailer/mailer.errors';
import type { OutboxMessage } from '../../outbox/services/outbox.service';
import { callCount, errorMessage, isLastCall } from '../../queues/job-calls';
import { EMAIL_QUEUE } from '../../queues/queue-names';
import { ConfirmationEmailService } from '../services/confirmation-email.service';

const CONFIRMATION_EMAIL_CONCURRENCY = 10;

type ConfirmationEmailJobData = Extract<
  OutboxMessage,
  { type: 'confirmation_email' }
>['payload'];

// Stable across BullMQ retries and duplicate jobs for the same order, so a
// provider that deduplicates by key (Resend-style, for 24 h) sends it once,
// including when a worker crashes after send() and the stalled job runs again.
const idempotencyKeyFor = (orderId: string): string =>
  `order-confirmation/${orderId}`;

// Sends the confirmation for a paid order (docs/DECISIONS.md, "Payments,
// outbox and idempotency" #14). Email never changes the order: a failure only
// retries, then leaves the job in the failed set (the DLQ) for alerting and
// manual replay. So there is nothing to record on failure and no
// @OnWorkerEvent('failed') handler.
@Processor(EMAIL_QUEUE, { concurrency: CONFIRMATION_EMAIL_CONCURRENCY })
export class ConfirmationEmailProcessor extends WorkerHost {
  private readonly logger = new Logger(ConfirmationEmailProcessor.name);

  constructor(
    private readonly mailer: Mailer,
    private readonly confirmationEmails: ConfirmationEmailService,
  ) {
    super();
  }

  async process(job: Job<ConfirmationEmailJobData>): Promise<void> {
    const { orderId } = job.data;
    const email = await this.confirmationEmails.build(orderId);
    if (!email) {
      // A bug: the outbox row is written in the same transaction as the order.
      this.logger.error(
        `Order ${orderId} not found; email job goes to the failed set (DLQ)`,
      );
      throw new UnrecoverableError(`Order ${orderId} not found`);
    }

    try {
      await this.mailer.send({
        ...email,
        idempotencyKey: idempotencyKeyFor(orderId),
      });
    } catch (error) {
      const { call, maxCalls } = callCount(job);
      this.logger.warn(
        `Email call ${call}/${maxCalls} failed for order ${orderId}: ${errorMessage(error)}`,
      );
      if (error instanceof MailerRejectedError) {
        this.logger.error(
          `Confirmation email for order ${orderId} rejected permanently; job goes to the failed set (DLQ)`,
        );
        throw new UnrecoverableError(
          `Mailer rejected confirmation email for order ${orderId}`,
        );
      }
      if (isLastCall(job)) {
        this.logger.error(
          `Confirmation email for order ${orderId} failed after ${maxCalls} calls; job goes to the failed set (DLQ)`,
        );
      }
      throw error;
    }
  }
}
