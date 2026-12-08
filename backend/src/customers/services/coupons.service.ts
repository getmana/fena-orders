import { Injectable } from '@nestjs/common';
import { DomainError } from '../../errors/domain-error';
import type { Prisma } from '../../generated/prisma/client';

const USABLE_COUPON_SELECT = {
  id: true,
  code: true,
  discountPercentBps: true,
  category: true,
} satisfies Prisma.CouponSelect;

export type UsableCoupon = Prisma.CouponGetPayload<{
  select: typeof USABLE_COUPON_SELECT;
}>;

@Injectable()
export class CouponsService {
  // `code` must already be trimmed and uppercased; it is matched exactly.
  // Unknown, another customer's, expired and used coupons all give the same
  // error, so the API can't be used to probe codes (docs/DECISIONS.md, "Coupons").
  async findUsable(
    db: Prisma.TransactionClient,
    customerId: string,
    code: string,
  ): Promise<UsableCoupon> {
    const coupon = await db.coupon.findFirst({
      where: { customerId, code, expired: false },
      select: USABLE_COUPON_SELECT,
    });
    if (!coupon) {
      throw new DomainError('COUPON_NOT_AVAILABLE');
    }
    return coupon;
  }

  // Single use: marks the coupon used with a conditional update. 0 rows means
  // another order took it since pricing read it (docs/DECISIONS.md, "Coupons").
  async reserve(
    tx: Prisma.TransactionClient,
    customerId: string,
    couponId: string,
  ): Promise<void> {
    const { count } = await tx.coupon.updateMany({
      where: { id: couponId, customerId, expired: false },
      data: { expired: true },
    });
    if (count === 0) {
      throw new DomainError('COUPON_NOT_AVAILABLE');
    }
  }

  async release(tx: Prisma.TransactionClient, couponId: string): Promise<void> {
    await tx.coupon.update({
      where: { id: couponId },
      data: { expired: false },
    });
  }
}
