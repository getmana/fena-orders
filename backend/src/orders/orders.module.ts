import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProductsModule } from '../products/products.module';
import { OrderPricingService } from './services/order-pricing.service';
import { QuoteService } from './services/quote.service';

@Module({
  imports: [PrismaModule, CustomersModule, ProductsModule],
  providers: [OrderPricingService, QuoteService],
  exports: [PrismaModule, OrderPricingService, QuoteService],
})
export class OrdersModule {}
