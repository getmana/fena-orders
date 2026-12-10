import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CONFIRMATION_EMAIL_SELECT,
  type ConfirmationEmail,
  toConfirmationEmail,
} from './confirmation-email.view';

@Injectable()
export class ConfirmationEmailService {
  constructor(private readonly prisma: PrismaService) {}

  async build(orderId: string): Promise<ConfirmationEmail | null> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: CONFIRMATION_EMAIL_SELECT,
    });
    return order ? toConfirmationEmail(order) : null;
  }
}
