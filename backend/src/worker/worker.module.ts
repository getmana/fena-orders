import {
  Logger,
  Module,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { AppConfigModule } from '../config';
import { OrdersModule } from '../orders/orders.module';

// Any interval works: the timer only holds the event loop open.
const KEEP_ALIVE_INTERVAL_MS = 60 * 60 * 1000;

@Module({
  imports: [AppConfigModule, OrdersModule],
})
export class WorkerModule
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(WorkerModule.name);
  private keepAlive?: NodeJS.Timeout;

  onApplicationBootstrap(): void {
    // TEMPORARY: with nothing listening yet, Node would exit right after startup.
    // Remove once BullMQ workers hold open Redis connections (next task).
    this.keepAlive = setInterval(() => {}, KEEP_ALIVE_INTERVAL_MS);
    this.logger.log('Worker started');
  }

  onApplicationShutdown(signal?: string): void {
    clearInterval(this.keepAlive);
    this.logger.log(`Worker stopped${signal ? ` (${signal})` : ''}`);
  }
}
