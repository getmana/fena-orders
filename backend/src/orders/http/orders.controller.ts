import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { QuoteService, type QuoteView } from '../services/quote.service';
import { orderRequestSchema, type OrderRequestDto } from './dto';

@Controller('orders')
export class OrdersController {
  constructor(private readonly quotes: QuoteService) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  quote(
    @Body({ schema: orderRequestSchema }) body: OrderRequestDto,
  ): Promise<QuoteView> {
    return this.quotes.quote(body);
  }
}
