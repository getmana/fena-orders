import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { OutboxModule } from '../outbox/outbox.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProductsModule } from '../products/products.module';
import { ConfirmationEmailService } from './services/confirmation-email.service';
import { OrderCreationService } from './services/order-creation.service';
import { OrderExpiryService } from './services/order-expiry.service';
import { OrderPricingService } from './services/order-pricing.service';
import { OrderQueryService } from './services/order-query.service';
import { PaymentAttemptService } from './services/payment-attempt.service';
import { PaymentRequestService } from './services/payment-request.service';
import { PaymentSettlementService } from './services/payment-settlement.service';
import { QuoteService } from './services/quote.service';

@Module({
  imports: [PrismaModule, CustomersModule, ProductsModule, OutboxModule],
  providers: [
    OrderPricingService,
    QuoteService,
    OrderCreationService,
    OrderQueryService,
    OrderExpiryService,
    PaymentRequestService,
    PaymentSettlementService,
    PaymentAttemptService,
    ConfirmationEmailService,
  ],
  exports: [
    OrderPricingService,
    QuoteService,
    OrderCreationService,
    OrderQueryService,
    OrderExpiryService,
    PaymentRequestService,
    PaymentSettlementService,
    PaymentAttemptService,
    ConfirmationEmailService,
  ],
})
export class OrdersModule {}
