import { ApiError } from '@/lib/api/errors';

// Error codes and their `details` shapes: DECISIONS "API conventions" #3 and the
// backend's DomainError throw sites. Branch on `code`, never on `message`.

type ValidationIssue = { path: string; message: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isValidationIssues = (value: unknown): value is ValidationIssue[] =>
  Array.isArray(value) &&
  value.every((issue) => isRecord(issue) && typeof issue.path === 'string');

/** `details.productIds` of PRODUCT_NOT_FOUND, PRICE_NOT_AVAILABLE and OUT_OF_STOCK; `[]` if absent. */
const productIdsOf = (details: unknown): string[] =>
  isRecord(details) &&
  Array.isArray(details.productIds) &&
  details.productIds.every((id) => typeof id === 'string')
    ? details.productIds
    : [];

const currencyOf = (details: unknown): string | undefined =>
  isRecord(details) && typeof details.currency === 'string'
    ? details.currency
    : undefined;

const EMAIL_INVALID = 'Enter a valid email address.';
const CUSTOMER_NOT_FOUND = "We couldn't find an account with this email.";
const COUPON_NOT_AVAILABLE = "This code can't be used.";
const COUPON_NOT_APPLICABLE =
  "This code doesn't apply to any item in your cart.";
const COUPON_INVALID = 'Check the coupon code.';
const CART_INVALID = 'Your cart has an invalid item. Edit your cart.';

/** A quote error, split by what it is about, so each part is shown next to it. */
export type QuoteProblem = {
  emailError?: string;
  couponError?: string;
  /** Validation issues not tied to a field on this page. */
  summary?: string[];
  /** Products that can't be bought as the cart stands; the page names them. */
  cartProblem?: {
    reason: 'price' | 'stock';
    productIds: string[];
    currency?: string;
  };
  /** Products the API no longer knows; they are removed from the cart. */
  removedProductIds?: string[];
  /** Anything else: a generic message with a retry. */
  generic?: true;
};

const fromValidationIssues = (issues: ValidationIssue[]): QuoteProblem => {
  const problem: QuoteProblem = {};
  const summary = new Set<string>();
  for (const { path } of issues) {
    if (path === 'email') problem.emailError = EMAIL_INVALID;
    else if (path === 'couponCode') problem.couponError = COUPON_INVALID;
    else summary.add(CART_INVALID);
  }
  if (summary.size > 0) problem.summary = [...summary];
  return problem;
};

export const describeQuoteError = (error: unknown): QuoteProblem => {
  if (!(error instanceof ApiError)) return { generic: true };
  const { code, details } = error;
  switch (code) {
    case 'VALIDATION_ERROR':
      return isValidationIssues(details)
        ? fromValidationIssues(details)
        : { summary: [CART_INVALID] };
    case 'CUSTOMER_NOT_FOUND':
      return { emailError: CUSTOMER_NOT_FOUND };
    case 'PRODUCT_NOT_FOUND':
      return { removedProductIds: productIdsOf(details) };
    case 'COUPON_NOT_AVAILABLE':
      return { couponError: COUPON_NOT_AVAILABLE };
    case 'COUPON_NOT_APPLICABLE':
      return { couponError: COUPON_NOT_APPLICABLE };
    case 'PRICE_NOT_AVAILABLE':
      return {
        cartProblem: {
          reason: 'price',
          productIds: productIdsOf(details),
          currency: currencyOf(details),
        },
      };
    case 'OUT_OF_STOCK':
      return {
        cartProblem: { reason: 'stock', productIds: productIdsOf(details) },
      };
    default:
      return { generic: true };
  }
};

/** What the place-order button says after a failed `POST /orders`. */
export type PlaceOrderProblem = {
  message: string;
  /** The order was refused because something changed since the quote: re-quote to show what. */
  requote: boolean;
};

const PLACE_ORDER_FAILED = "We couldn't place your order. Try again.";

const REQUOTE_MESSAGES: Readonly<Record<string, string>> = {
  OUT_OF_STOCK:
    "Your order wasn't placed: an item sold out since your summary was calculated. Your summary has been updated.",
  COUPON_NOT_AVAILABLE:
    "Your order wasn't placed: the coupon is no longer available. Your summary has been updated.",
};

const CHANGED_SINCE_QUOTE =
  "Your order wasn't placed because something changed. Check your summary.";

// Codes the quote also returns: they can only reach Place order if data changed
// after the quote, which the re-quote then explains.
const QUOTE_CODES = new Set([
  'VALIDATION_ERROR',
  'CUSTOMER_NOT_FOUND',
  'PRODUCT_NOT_FOUND',
  'COUPON_NOT_APPLICABLE',
  'PRICE_NOT_AVAILABLE',
]);

export const describePlaceOrderError = (error: unknown): PlaceOrderProblem => {
  if (!(error instanceof ApiError)) {
    return { message: PLACE_ORDER_FAILED, requote: false };
  }
  const requoteMessage = REQUOTE_MESSAGES[error.code];
  if (requoteMessage) return { message: requoteMessage, requote: true };
  if (QUOTE_CODES.has(error.code)) {
    return { message: CHANGED_SINCE_QUOTE, requote: true };
  }
  return { message: PLACE_ORDER_FAILED, requote: false };
};
