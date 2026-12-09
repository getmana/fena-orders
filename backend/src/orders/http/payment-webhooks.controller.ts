import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { PaymentSettlementService } from '../services/payment-settlement.service';
import { paymentWebhookSchema, type PaymentWebhookDto } from './dto';

// Outside /api (configureApi excludes webhooks/*): the provider is configured
// with a fixed URL. Processed synchronously: it is one short transaction
// (docs/DECISIONS.md, "Payments, outbox and idempotency").
@Controller('webhooks')
export class PaymentWebhooksController {
  constructor(private readonly settlement: PaymentSettlementService) {}

  // 200 for a new event, a duplicate and a late one alike.
  @Post('payments')
  @HttpCode(HttpStatus.OK)
  payments(
    @Body({ schema: paymentWebhookSchema }) body: PaymentWebhookDto,
  ): Promise<void> {
    return this.settlement.handleWebhook(body);
  }
}
