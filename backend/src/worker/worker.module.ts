import {
  Logger,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AppConfigModule } from '../config';
import { OrdersModule } from '../orders/orders.module';
import { QueuesModule } from '../queues/queues.module';

// Any interval works: the timer only holds the event loop open.
const KEEP_ALIVE_INTERVAL_MS = 60 * 60 * 1000;

@Module({
  imports: [
    AppConfigModule,
    ScheduleModule.forRoot(),
    QueuesModule,
    OrdersModule,
  ],
})
export class WorkerModule
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(WorkerModule.name);
  private keepAlive?: NodeJS.Timeout;

  onApplicationBootstrap(): void {
    // TEMPORARY: keeps the process alive while it has no processor or cron job.
    // Remove together with the first @Cron job (next task).
    this.keepAlive = setInterval(() => {}, KEEP_ALIVE_INTERVAL_MS);
    this.logger.log('Worker started');
  }

  onApplicationShutdown(signal?: string): void {
    clearInterval(this.keepAlive);
    this.logger.log(`Worker stopped${signal ? ` (${signal})` : ''}`);
  }
}
