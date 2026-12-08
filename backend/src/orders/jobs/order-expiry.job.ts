import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OrderExpiryService } from '../services/order-expiry.service';

// A timer only triggers a check; the deadline lives in orders.expires_at.
// @Cron, not a BullMQ repeatable job: expiry must work while Redis is down.
// waitForCompletion: a slow tick is never overlapped by the next.
@Injectable()
export class OrderExpiryJob {
  private readonly logger = new Logger(OrderExpiryJob.name);

  constructor(private readonly expiry: OrderExpiryService) {}

  @Cron(CronExpression.EVERY_10_SECONDS, { waitForCompletion: true })
  async tick(): Promise<void> {
    const expired = await this.expiry.expireOverdue();
    if (expired > 0) {
      this.logger.log(`Expired ${expired} overdue order(s)`);
    }
  }
}
