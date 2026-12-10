import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { OrderCreationService } from '../services/order-creation.service';
import { OrderQueryService } from '../services/order-query.service';
import { PaymentRequestService } from '../services/payment-request.service';
import type { OrderSummaryView } from '../services/order-summary.view';
import type { OrderView } from '../services/order.view';
import { QuoteService } from '../services/quote.service';
import type { QuoteView } from '../services/quote.view';
import {
  emailSchema,
  orderIdSchema,
  orderRequestSchema,
  type OrderRequestDto,
  paymentRequestSchema,
  type PaymentRequestDto,
} from './dto';
import { IdempotencyKey } from './idempotency-key.decorator';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly quotes: QuoteService,
    private readonly orderCreation: OrderCreationService,
    private readonly orderQueries: OrderQueryService,
    private readonly paymentRequests: PaymentRequestService,
  ) {}

  @Get()
  list(
    @Query('email', { schema: emailSchema }) email: string,
  ): Promise<OrderSummaryView[]> {
    return this.orderQueries.listByEmail(email);
  }

  @Get(':id')
  findOne(
    @Param('id', { schema: orderIdSchema }) id: string,
  ): Promise<OrderView> {
    return this.orderQueries.findById(id);
  }

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(
    @Body({ schema: orderRequestSchema }) body: OrderRequestDto,
  ): Promise<QuoteView> {
    return this.quotes.quote(body);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body({ schema: orderRequestSchema }) body: OrderRequestDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<OrderView> {
    return this.orderCreation.create(body, idempotencyKey);
  }

  @Post(':id/pay')
  @HttpCode(HttpStatus.ACCEPTED)
  pay(
    @Param('id', { schema: orderIdSchema }) id: string,
    @Body({ schema: paymentRequestSchema }) body: PaymentRequestDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<OrderView> {
    return this.paymentRequests.pay(id, body.simulatedOutcome, idempotencyKey);
  }

  @Post(':id/refund')
  @HttpCode(HttpStatus.ACCEPTED)
  refund(
    @Param('id', { schema: orderIdSchema }) id: string,
    @Body({ schema: paymentRequestSchema }) body: PaymentRequestDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<OrderView> {
    return this.paymentRequests.refund(
      id,
      body.simulatedOutcome,
      idempotencyKey,
    );
  }
}
