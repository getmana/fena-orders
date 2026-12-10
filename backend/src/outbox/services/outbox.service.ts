import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';

export type OutboxMessage =
  | {
      type: 'payment_requested' | 'refund_requested';
      payload: { attemptId: string };
    }
  | { type: 'confirmation_email'; payload: { orderId: string } };

@Injectable()
export class OutboxService {
  async add(
    tx: Prisma.TransactionClient,
    { type, payload }: OutboxMessage,
  ): Promise<void> {
    await tx.outboxMessage.create({
      data: { type, payload },
      select: { id: true },
    });
  }
}
