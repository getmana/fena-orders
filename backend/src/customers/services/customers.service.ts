import { Injectable } from '@nestjs/common';
import { DomainError } from '../../errors/domain-error';
import type { Prisma } from '../../generated/prisma/client';

const PRICING_CUSTOMER_SELECT = {
  id: true,
  orderCurrency: true,
  deliveryCountry: true,
} satisfies Prisma.CustomerSelect;

export type PricingCustomer = Prisma.CustomerGetPayload<{
  select: typeof PRICING_CUSTOMER_SELECT;
}>;

@Injectable()
export class CustomersService {
  // `email` must already be trimmed and lowercased, as stored.
  async findByEmail(
    db: Prisma.TransactionClient,
    email: string,
  ): Promise<PricingCustomer> {
    const customer = await db.customer.findUnique({
      where: { email },
      select: PRICING_CUSTOMER_SELECT,
    });
    if (!customer) {
      throw new DomainError('CUSTOMER_NOT_FOUND');
    }
    return customer;
  }

  async incrementCompletedOrders(
    tx: Prisma.TransactionClient,
    customerId: string,
  ): Promise<void> {
    await tx.customer.update({
      where: { id: customerId },
      data: { completedOrdersCount: { increment: 1 } },
    });
  }

  async incrementAbandonedOrders(
    tx: Prisma.TransactionClient,
    customerId: string,
  ): Promise<void> {
    await tx.customer.update({
      where: { id: customerId },
      data: { abandonedOrdersCount: { increment: 1 } },
    });
  }
}
