import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config';
import { OrdersModule } from '../orders/orders.module';
import { HealthController } from './health.controller';

@Module({
  imports: [AppConfigModule, OrdersModule],
  controllers: [HealthController],
})
export class ApiModule {}
