import { Injectable, Logger } from '@nestjs/common';
import { CustomersService } from '../../customers/services/customers.service';
import { DomainError } from '../../errors/domain-error';
import { InvariantViolationError } from '../../errors/invariant-violation.error';
import type { Prisma } from '../../generated/prisma/client';
import type {
  AttemptStatus,
  AttemptType,
} from '../../generated/prisma/enums';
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

/** Why the worker gave up on a provider call (docs/DECISIONS.md, #3). */
export type ProviderFailureReason = 'provider_rejected' | 'provider_unavailable';

type AttemptResult =
  | { status: 'succeeded'; failureReason: null }
  | { status: 'failed'; failureReason: 'declined' | ProviderFailureReason };

type SettledAttempt = { orderId: string; type: AttemptType };

// Settles a pending attempt and moves its order, in one transaction: from the
// provider's webhook, or from the worker when provider retries run out
// (docs/DECISIONS.md, "Payments, outbox and idempotency" #3, #6, #8, #9).
// Lock order: attempt → order → products → coupon → customer (#10).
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
      // ON CONFLICT DO NOTHING: a duplicate delivery inserts nothing (a
      // concurrent one waits for its twin to commit first), so no P2002.
      const { count } = await tx.processedWebhookEvent.createMany({
        data: [{ eventId, attemptId }],
        skipDuplicates: true,
      });
      if (count === 0) return;
      await this.settle(tx, attemptId, result);
    });
  }

  /** For the worker: provider retries ran out, or the provider rejected the request. */
  async fail(
    attemptId: string,
    failureReason: ProviderFailureReason,
  ): Promise<boolean> {
    return this.prisma.$transaction((tx) =>
      this.settle(tx, attemptId, { status: 'failed', failureReason }),
    );
  }

  /** Returns false when the attempt was no longer pending (nothing changed). */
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

    // Side effects belong to the transition, not to the status reached (#8).
    if (from === 'processing' && to === 'paid') {
      await this.customers.incrementCompletedOrders(tx, order.customerId);
      await this.outbox.add(tx, {
        type: 'confirmation_email',
        payload: { orderId: attempt.orderId },
      });
    }
    if (from === 'processing' && to === 'failed') {
      // processing → failed → expired when past the deadline (#9).
      await this.orderExpiry.expireIfOverdue(tx, attempt.orderId);
    }
    return true;
  }

  // An attempt settled one way and now reported the other (e.g. the worker
  // marked it provider_unavailable, then the provider reports success) may
  // mean money moved on an order we consider failed: flag it for review.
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
