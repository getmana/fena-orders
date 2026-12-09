import {
  Logger,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AppConfigModule } from '../config';
import { OrderExpiryJob } from '../orders/jobs/order-expiry.job';
import { PaymentRequestProcessor } from '../orders/jobs/payment-request.processor';
import { OrdersModule } from '../orders/orders.module';
import { OutboxRelay } from '../outbox/jobs/outbox-relay';
import { OutboxRelayJob } from '../outbox/jobs/outbox-relay.job';
import { MockWebhookProcessor } from '../payment-provider/jobs/mock-webhook.processor';
import { PaymentProviderModule } from '../payment-provider/payment-provider.module';
import { PrismaModule } from '../prisma/prisma.module';
import { QueuesModule } from '../queues/queues.module';

@Module({
  imports: [
    AppConfigModule,
    ScheduleModule.forRoot(),
    QueuesModule,
    PrismaModule,
    OrdersModule,
    PaymentProviderModule,
  ],
  providers: [
    OutboxRelay,
    OutboxRelayJob,
    OrderExpiryJob,
    PaymentRequestProcessor,
    MockWebhookProcessor,
  ],
})
export class WorkerModule
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(WorkerModule.name);

  onApplicationBootstrap(): void {
    this.logger.log('Worker started');
  }

  onApplicationShutdown(signal?: string): void {
    this.logger.log(`Worker stopped${signal ? ` (${signal})` : ''}`);
  }
}
