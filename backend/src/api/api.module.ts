import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config';
import { OrdersController } from '../orders/http/orders.controller';
import { PaymentWebhooksController } from '../orders/http/payment-webhooks.controller';
import { OrdersModule } from '../orders/orders.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProductsController } from '../products/http/products.controller';
import { ProductsModule } from '../products/products.module';
import { HealthController } from './health.controller';

@Module({
  imports: [AppConfigModule, PrismaModule, OrdersModule, ProductsModule],
  controllers: [
    HealthController,
    OrdersController,
    PaymentWebhooksController,
    ProductsController,
  ],
})
export class ApiModule {}
