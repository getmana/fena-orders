import { Injectable } from '@nestjs/common';
import { DomainError, type DomainErrorCode } from '../../errors/domain-error';
import { Prisma } from '../../generated/prisma/client';
import type {
  AttemptType,
  Currency,
  PaymentStatus,
  SimulatedOutcome,
} from '../../generated/prisma/enums';
import {
  OutboxService,
  type OutboxMessage,
} from '../../outbox/services/outbox.service';
import { PrismaService } from '../../prisma/prisma.service';
import { sourcesOf } from '../domain/order-state-machine';
import { ORDER_VIEW_SELECT, type OrderView, toOrderView } from './order.view';

type PaymentRequestKind = {
  attemptType: AttemptType;
  target: PaymentStatus;
  sources: PaymentStatus[];
  outboxType: Extract<
    OutboxMessage,
    { payload: { attemptId: string } }
  >['type'];
  rejectCode: DomainErrorCode;
  requiresOpenDeadline: boolean;
};

const PAY: PaymentRequestKind = {
  attemptType: 'payment',
  target: 'processing',
  sources: sourcesOf('processing'),
  outboxType: 'payment_requested',
  rejectCode: 'ORDER_NOT_PAYABLE',
  requiresOpenDeadline: true,
};

const REFUND: PaymentRequestKind = {
  attemptType: 'refund',
  target: 'refunding',
  sources: sourcesOf('refunding'),
  outboxType: 'refund_requested',
  rejectCode: 'ORDER_NOT_REFUNDABLE',
  requiresOpenDeadline: false,
};

type LockedOrder = { paymentStatus: PaymentStatus };
type MovedOrder = { totalMinor: number; currency: Currency };

@Injectable()
export class PaymentRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
  ) {}

  pay(
    orderId: string,
    simulatedOutcome: SimulatedOutcome,
    idempotencyKey: string,
  ): Promise<OrderView> {
    return this.request(orderId, simulatedOutcome, idempotencyKey, PAY);
  }

  refund(
    orderId: string,
    simulatedOutcome: SimulatedOutcome,
    idempotencyKey: string,
  ): Promise<OrderView> {
    return this.request(orderId, simulatedOutcome, idempotencyKey, REFUND);
  }

  private request(
    orderId: string,
    simulatedOutcome: SimulatedOutcome,
    idempotencyKey: string,
    kind: PaymentRequestKind,
  ): Promise<OrderView> {
    return this.prisma.$transaction(async (tx) => {
      const { paymentStatus } = await lockOrder(tx, orderId);

      const existing = await tx.paymentAttempt.findUnique({
        where: { orderId_idempotencyKey: { orderId, idempotencyKey } },
        select: { type: true, simulatedOutcome: true },
      });
      if (existing) {
        // The only place domain code reads simulatedOutcome: it is part of
        // the request body, so a replay must match it like any other field.
        const sameRequest =
          existing.type === kind.attemptType &&
          existing.simulatedOutcome === simulatedOutcome;
        if (!sameRequest) {
          throw new DomainError('IDEMPOTENCY_KEY_REUSED');
        }
        return readOrderView(tx, orderId);
      }

      const moved = await moveOrder(tx, orderId, kind);
      if (!moved) {
        // The row is locked, so the status read above is still current.
        throw new DomainError(kind.rejectCode, { paymentStatus });
      }

      const attempt = await tx.paymentAttempt.create({
        data: {
          orderId,
          type: kind.attemptType,
          amountMinor: moved.totalMinor,
          currency: moved.currency,
          idempotencyKey,
          simulatedOutcome,
        },
        select: { id: true },
      });
      await this.outbox.add(tx, {
        type: kind.outboxType,
        payload: { attemptId: attempt.id },
      });
      return readOrderView(tx, orderId);
    });
  }
}

const lockOrder = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<LockedOrder> => {
  const [order] = await tx.$queryRaw<LockedOrder[]>`
    SELECT payment_status AS "paymentStatus" FROM orders
    WHERE id = ${orderId}::uuid
    FOR UPDATE`;
  if (!order) {
    throw new DomainError('ORDER_NOT_FOUND', { orderId });
  }
  return order;
};

// Raw SQL skips @updatedAt, so updated_at is set here.
const moveOrder = async (
  tx: Prisma.TransactionClient,
  orderId: string,
  { target, sources, requiresOpenDeadline }: PaymentRequestKind,
): Promise<MovedOrder | null> => {
  const deadlineCheck = requiresOpenDeadline
    ? Prisma.sql`AND expires_at > now()`
    : Prisma.empty;
  const [moved] = await tx.$queryRaw<MovedOrder[]>`
    UPDATE orders SET payment_status = ${target}::payment_status, updated_at = now()
    WHERE id = ${orderId}::uuid
      AND payment_status = ANY(${sources}::payment_status[])
      ${deadlineCheck}
    RETURNING total_minor AS "totalMinor", currency`;
  return moved ?? null;
};

const readOrderView = async (
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<OrderView> =>
  toOrderView(
    await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: ORDER_VIEW_SELECT,
    }),
  );
