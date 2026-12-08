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
  OUT_OF_STOCK: {
    status: HttpStatus.CONFLICT,
    message: 'Not enough stock for one or more products',
  },
  INVALID_TRANSITION: {
    status: HttpStatus.CONFLICT,
    message:
      "This action isn't available for the order right now. Refresh the page to see its latest status.",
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
      'An order was already placed from this checkout with different details. Check your orders before trying again.',
  },
};
