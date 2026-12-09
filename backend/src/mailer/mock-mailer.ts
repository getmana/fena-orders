import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config';
import { Mailer, type MailerMessage } from './mailer';
import { MailerUnavailableError } from './mailer.errors';

// Stands in for a real email provider: logs the whole email instead of
// sending it. It does not deduplicate by idempotency key; a real provider
// would. Logging the address is acceptable for a local mock only: a real
// adapter logs the key and the provider's message id, never the recipient.
@Injectable()
export class MockMailer extends Mailer {
  private readonly logger = new Logger(MockMailer.name);

  constructor(private readonly config: ConfigService<Env, true>) {
    super();
  }

  async send({
    to,
    subject,
    text,
    idempotencyKey,
  }: MailerMessage): Promise<void> {
    const failureRate = this.config.get('MOCK_MAILER_FAILURE_RATE', {
      infer: true,
    });
    if (Math.random() < failureRate) {
      throw new MailerUnavailableError(
        'Mock mailer unavailable (MOCK_MAILER_FAILURE_RATE)',
      );
    }

    this.logger.log(
      `Email sent\nTo: ${to}\nIdempotency-Key: ${idempotencyKey}\nSubject: ${subject}\n\n${text}`,
    );
  }
}
