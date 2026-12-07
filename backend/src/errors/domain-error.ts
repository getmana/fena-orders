export type DomainErrorCode = 'PRICE_NOT_AVAILABLE' | 'COUPON_NOT_APPLICABLE';

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    readonly details?: Readonly<Record<string, unknown>>,
  ) {
    super(code);
    this.name = 'DomainError';
  }
}
