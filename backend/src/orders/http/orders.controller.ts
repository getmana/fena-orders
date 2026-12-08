import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { OrderCreationService } from '../services/order-creation.service';
import type { OrderView } from '../services/order.view';
import { QuoteService } from '../services/quote.service';
import type { QuoteView } from '../services/quote.view';
import { orderRequestSchema, type OrderRequestDto } from './dto';
import { IdempotencyKey } from './idempotency-key.decorator';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly quotes: QuoteService,
    private readonly orderCreation: OrderCreationService,
  ) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(
    @Body({ schema: orderRequestSchema }) body: OrderRequestDto,
  ): Promise<QuoteView> {
    return this.quotes.quote(body);
  }

  // 201 for a new order and for a replay of the same key.
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body({ schema: orderRequestSchema }) body: OrderRequestDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<OrderView> {
    return this.orderCreation.create(body, idempotencyKey);
  }
}
