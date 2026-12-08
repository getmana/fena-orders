import { Injectable } from '@nestjs/common';
import { CustomersService } from '../../customers/services/customers.service';
import { DomainError } from '../../errors/domain-error';
import { PrismaService } from '../../prisma/prisma.service';
import {
  ORDER_SUMMARY_SELECT,
  type OrderSummaryView,
  toOrderSummaryView,
} from './order-summary.view';
import { ORDER_VIEW_SELECT, type OrderView, toOrderView } from './order.view';

const MAX_LISTED_ORDERS = 50;

@Injectable()
export class OrderQueryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly customers: CustomersService,
  ) {}

  async findById(orderId: string): Promise<OrderView> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: ORDER_VIEW_SELECT,
    });
    if (!order) {
      throw new DomainError('ORDER_NOT_FOUND', { orderId });
    }
    return toOrderView(order);
  }

  // `email` must already be trimmed and lowercased. Unknown email →
  // CUSTOMER_NOT_FOUND, as in the quote. Newest first; `id` (UUIDv7) breaks
  // ties between orders created in the same millisecond.
  async listByEmail(email: string): Promise<OrderSummaryView[]> {
    const customer = await this.customers.findByEmail(this.prisma, email);
    const orders = await this.prisma.order.findMany({
      where: { customerId: customer.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_LISTED_ORDERS,
      select: ORDER_SUMMARY_SELECT,
    });
    return orders.map(toOrderSummaryView);
  }
}
