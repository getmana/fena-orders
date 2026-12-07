import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config';
import { OrdersModule } from '../orders/orders.module';
import { ProductsController } from '../products/http/products.controller';
import { ProductsModule } from '../products/products.module';
import { HealthController } from './health.controller';

@Module({
  imports: [AppConfigModule, OrdersModule, ProductsModule],
  controllers: [HealthController, ProductsController],
})
export class ApiModule {}
