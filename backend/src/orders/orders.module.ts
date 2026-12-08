import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProductsModule } from '../products/products.module';
import { OrderCreationService } from './services/order-creation.service';
import { OrderPricingService } from './services/order-pricing.service';
import { QuoteService } from './services/quote.service';

@Module({
  imports: [PrismaModule, CustomersModule, ProductsModule],
  providers: [OrderPricingService, QuoteService, OrderCreationService],
  exports: [OrderPricingService, QuoteService, OrderCreationService],
})
export class OrdersModule {}
