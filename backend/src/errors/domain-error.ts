export type DomainErrorCode =
  | 'PRODUCT_NOT_FOUND'
  | 'CUSTOMER_NOT_FOUND'
  | 'ORDER_NOT_FOUND'
  | 'PAYMENT_ATTEMPT_NOT_FOUND'
  | 'OUT_OF_STOCK'
  | 'ORDER_NOT_PAYABLE'
  | 'ORDER_NOT_REFUNDABLE'
  | 'PRICE_NOT_AVAILABLE'
  | 'COUPON_NOT_AVAILABLE'
  | 'COUPON_NOT_APPLICABLE'
  | 'IDEMPOTENCY_KEY_REUSED';

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(code);
    this.name = 'DomainError';
  }
}
