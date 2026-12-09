import { Module } from '@nestjs/common';
import { QueuesModule } from '../queues/queues.module';
import { MockPaymentProvider } from './mock-payment-provider';
import { PaymentProvider } from './payment-provider';

// Imported only by WorkerModule: the API never calls the provider.
@Module({
  imports: [QueuesModule],
  providers: [{ provide: PaymentProvider, useClass: MockPaymentProvider }],
  exports: [PaymentProvider],
})
export class PaymentProviderModule {}
