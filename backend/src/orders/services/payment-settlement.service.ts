import { Injectable, Logger } from '@nestjs/common';
import { CustomersService } from '../../customers/services/customers.service';
import { DomainError } from '../../errors/domain-error';
import { InvariantViolationError } from '../../errors/invariant-violation.error';
import type { Prisma } from '../../generated/prisma/client';
import type { AttemptStatus, AttemptType } from '../../generated/prisma/enums';
import { OutboxService } from '../../outbox/services/outbox.service';
import { PrismaService } from '../../prisma/prisma.service';
import { assertTransition } from '../domain/order-state-machine';
import {
  SETTLEMENT_TRANSITIONS,
  type SettledAttemptStatus,
} from '../domain/settlement-transitions';
import { OrderExpiryService } from './order-expiry.service';

export type PaymentWebhookEvent = {
  eventId: string;
  attemptId: string;
  outcome: SettledAttemptStatus;
};

export type ProviderFailureReason =
  'provider_rejected' | 'provider_unavailable';

type AttemptResult =
  | { status: 'succeeded'; failureReason: null }
  | { status: 'failed'; failureReason: 'declined' | ProviderFailureReason };

type SettledAttempt = { orderId: string; type: AttemptType };

@Injectable()
export class PaymentSettlementService {
  private readonly logger = new Logger(PaymentSettlementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly customers: CustomersService,
    private readonly orderExpiry: OrderExpiryService,
  ) {}

  async handleWebhook({
    eventId,
    attemptId,
    outcome,
  }: PaymentWebhookEvent): Promise<void> {
    // Before the transaction: attempts are never deleted, so the answer can't
    // change before the insert below (whose foreign key checks it again).
    const attempt = await this.prisma.paymentAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true },
    });
    if (!attempt) {
      throw new DomainError('PAYMENT_ATTEMPT_NOT_FOUND', { attemptId });
    }

    const result: AttemptResult =
      outcome === 'succeeded'
        ? { status: 'succeeded', failureReason: null }
        : { status: 'failed', failureReason: 'declined' };

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.processedWebhookEvent.createMany({
        data: [{ eventId, attemptId }],
        skipDuplicates: true,
      });
      if (count === 0) return;
      await this.settle(tx, attemptId, result);
    });
  }

  async fail(
    attemptId: string,
    failureReason: ProviderFailureReason,
  ): Promise<boolean> {
    return this.prisma.$transaction((tx) =>
      this.settle(tx, attemptId, { status: 'failed', failureReason }),
    );
  }

  private async settle(
    tx: Prisma.TransactionClient,
    attemptId: string,
    result: AttemptResult,
  ): Promise<boolean> {
    const [attempt] = await tx.$queryRaw<SettledAttempt[]>`
      UPDATE payment_attempts
      SET status = ${result.status}::attempt_status,
          failure_reason = ${result.failureReason},
          completed_at = now()
      WHERE id = ${attemptId}::uuid AND status = 'pending'
      RETURNING order_id AS "orderId", type`;
    if (!attempt) {
      await this.reportConflictingOutcome(tx, attemptId, result.status);
      return false;
    }

    const { from, to } = SETTLEMENT_TRANSITIONS[attempt.type][result.status];
    assertTransition(from, to);
    const [order] = await tx.$queryRaw<{ customerId: string }[]>`
      UPDATE orders SET payment_status = ${to}::payment_status, updated_at = now()
      WHERE id = ${attempt.orderId}::uuid AND payment_status = ${from}::payment_status
      RETURNING customer_id AS "customerId"`;
    if (!order) {
      // While the attempt was pending, only settling it could move the order
      // (and the attempt row is now locked), so this is a bug.
      throw new InvariantViolationError(
        `Order ${attempt.orderId} was not ${from} when settling attempt ${attemptId}`,
        { orderId: attempt.orderId, attemptId, from, to },
      );
    }

    if (from === 'processing' && to === 'paid') {
      await this.customers.incrementCompletedOrders(tx, order.customerId);
      await this.outbox.add(tx, {
        type: 'confirmation_email',
        payload: { orderId: attempt.orderId },
      });
    }
    if (from === 'processing' && to === 'failed') {
      await this.orderExpiry.expireIfOverdue(tx, attempt.orderId);
    }
    return true;
  }

  private async reportConflictingOutcome(
    tx: Prisma.TransactionClient,
    attemptId: string,
    reported: AttemptStatus,
  ): Promise<void> {
    const { status } = await tx.paymentAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      select: { status: true },
    });
    if (status !== reported) {
      this.logger.error(
        `Attempt ${attemptId} already settled as ${status}, now reported ${reported}: needs manual review (possible charge on a failed order)`,
      );
    }
  }
}
