import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const PENDING_ATTEMPT_SELECT = {
  id: true,
  type: true,
  amountMinor: true,
  currency: true,
  simulatedOutcome: true,
} satisfies Prisma.PaymentAttemptSelect;

export type PendingAttemptView = Prisma.PaymentAttemptGetPayload<{
  select: typeof PENDING_ATTEMPT_SELECT;
}>;

@Injectable()
export class PaymentAttemptService {
  constructor(private readonly prisma: PrismaService) {}

  findPending(attemptId: string): Promise<PendingAttemptView | null> {
    return this.prisma.paymentAttempt.findFirst({
      where: { id: attemptId, status: 'pending' },
      select: PENDING_ATTEMPT_SELECT,
    });
  }

  // Not conditional on status: the reference is a fact even if the webhook
  // has settled the attempt already, and a retry writes the same value.
  async saveProviderReference(
    attemptId: string,
    providerReference: string,
  ): Promise<void> {
    await this.prisma.paymentAttempt.update({
      where: { id: attemptId },
      data: { providerReference },
      select: { id: true },
    });
  }
}
