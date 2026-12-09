import { HttpStatus } from '@nestjs/common';
import type { DomainErrorCode } from '../domain-error';

interface DomainErrorHttp {
  status: HttpStatus;
  message: string;
}

export const DOMAIN_ERROR_HTTP: Record<DomainErrorCode, DomainErrorHttp> = {
  PRODUCT_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Product not found',
  },
  CUSTOMER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Customer not found',
  },
  ORDER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'Order not found',
  },
  // 400, not 404: the provider sent an attempt id we never issued.
  PAYMENT_ATTEMPT_NOT_FOUND: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Payment attempt not found',
  },
  OUT_OF_STOCK: {
    status: HttpStatus.CONFLICT,
    message: 'Not enough stock for one or more products',
  },
  ORDER_NOT_PAYABLE: {
    status: HttpStatus.CONFLICT,
    message:
      "This order can't be paid right now. Refresh the page to see its latest status.",
  },
  ORDER_NOT_REFUNDABLE: {
    status: HttpStatus.CONFLICT,
    message:
      "This order can't be refunded right now. Refresh the page to see its latest status.",
  },
  PRICE_NOT_AVAILABLE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'One or more products have no price in this currency',
  },
  COUPON_NOT_AVAILABLE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'Coupon not available',
  },
  COUPON_NOT_APPLICABLE: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'Coupon does not apply to any product in the order',
  },
  IDEMPOTENCY_KEY_REUSED: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message:
      'This request was already sent with different details. Refresh the page and try again.',
  },
};
