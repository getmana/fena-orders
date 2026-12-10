import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { OrderExpiryService } from '../services/order-expiry.service';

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
