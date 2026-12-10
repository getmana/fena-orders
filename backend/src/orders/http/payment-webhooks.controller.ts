import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { PaymentSettlementService } from '../services/payment-settlement.service';
import { paymentWebhookSchema, type PaymentWebhookDto } from './dto';

@Controller('webhooks')
export class PaymentWebhooksController {
  constructor(private readonly settlement: PaymentSettlementService) {}

  @Post('payments')
  @HttpCode(HttpStatus.OK)
  payments(
    @Body({ schema: paymentWebhookSchema }) body: PaymentWebhookDto,
  ): Promise<void> {
    return this.settlement.handleWebhook(body);
  }
}
