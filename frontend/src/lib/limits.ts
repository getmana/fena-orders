// Cart caps. They mirror the API's request caps (DECISIONS, "Orders" #4;
// backend order request schema); the API enforces them regardless.
export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 99;
export const MAX_CART_LINES = 50;

/** Whole number within MIN_QUANTITY..MAX_QUANTITY; anything non-numeric becomes MIN_QUANTITY. */
export const clampQuantity = (quantity: number): number => {
  if (!Number.isFinite(quantity)) return MIN_QUANTITY;
  return Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, Math.trunc(quantity)));
};

// Request caps of the order and quote endpoints (backend order request schema).
export const MAX_EMAIL_LENGTH = 254;
export const MAX_COUPON_CODE_LENGTH = 50;

// Orders list cap: MAX_LISTED_ORDERS in backend order-query.service.ts.
export const MAX_LISTED_ORDERS = 50;
