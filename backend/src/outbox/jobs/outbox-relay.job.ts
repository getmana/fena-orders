import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OutboxRelay } from './outbox-relay';

// A timer only triggers a check; the state lives in outbox.published_at.
// waitForCompletion: a slow tick (e.g. Redis down) is never overlapped by the next.
@Injectable()
export class OutboxRelayJob {
  private readonly logger = new Logger(OutboxRelayJob.name);

  constructor(private readonly relay: OutboxRelay) {}

  @Cron(CronExpression.EVERY_SECOND, { waitForCompletion: true })
  async tick(): Promise<void> {
    const published = await this.relay.publishPending();
    if (published > 0) {
      this.logger.log(`Published ${published} outbox message(s)`);
    }
  }
}
