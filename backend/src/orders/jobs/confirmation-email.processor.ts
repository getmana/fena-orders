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

const idempotencyKeyFor = (orderId: string): string =>
  `order-confirmation/${orderId}`;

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
