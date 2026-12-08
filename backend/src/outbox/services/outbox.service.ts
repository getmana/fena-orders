import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';

// Payloads hold ids only; the worker reads current data when it runs
// (docs/DECISIONS.md, "Payments, outbox and idempotency" #4).
export type OutboxMessage =
  | {
      type: 'payment_requested' | 'refund_requested';
      payload: { attemptId: string };
    }
  | { type: 'confirmation_email'; payload: { orderId: string } };

@Injectable()
export class OutboxService {
  // Called inside the transaction that makes the state change, so the side
  // effect is recorded if and only if that change commits.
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
