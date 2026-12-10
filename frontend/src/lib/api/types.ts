/** Backend enum `Currency` (prisma/schema.prisma). */
export type ApiCurrency = 'GBP' | 'EUR';

/** Backend enum `Category` (prisma/schema.prisma); a product may have none. */
export type Category = 'furniture' | 'electronics';

export type ProductPrice = { currency: ApiCurrency; amountMinor: number };

/** `ProductView` in backend/src/products/services/products.service.ts. */
export type ProductView = {
  id: string;
  name: string;
  shortDescription: string;
  category: Category | null;
  /** May be negative: a backorder. */
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  /** One entry per currency the product is sold in, ordered by currency. Amounts exclude VAT. */
  prices: ProductPrice[];
};

/** Backend enum `Country` (prisma/schema.prisma). */
export type ApiCountry = 'GB' | 'IE';

/** One request line; `orderItemSchema` in backend/src/orders/http/dto/order-request.dto.ts. */
export type OrderItemRequest = { productId: string; quantity: number };

/** Body of `POST /orders/quote` and `POST /orders` (`orderRequestSchema`, same file). */
export type OrderRequest = {
  email: string;
  items: OrderItemRequest[];
  couponCode?: string;
};

/** The applied coupon's terms, as in `QuoteView.coupon` / `OrderView.coupon`. */
export type CouponView = {
  code: string;
  discountPercentBps: number;
  category: Category | null;
};

/** `QuoteLineView` in backend/src/orders/services/quote.view.ts. */
export type QuoteLineView = {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: number;
  subtotalMinor: number;
  discountMinor: number;
};

/** `QuoteView` in backend/src/orders/services/quote.view.ts. */
export type QuoteView = {
  currency: ApiCurrency;
  deliveryCountry: ApiCountry;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  coupon: CouponView | null;
  lines: QuoteLineView[];
};

/** Backend enums `PaymentStatus`, `AttemptType`, `AttemptStatus` (prisma/schema.prisma). */
export type PaymentStatus =
  | 'unpaid'
  | 'processing'
  | 'failed'
  | 'paid'
  | 'expired'
  | 'refunding'
  | 'refunded';
export type AttemptType = 'payment' | 'refund';
export type AttemptStatus = 'pending' | 'succeeded' | 'failed';

/** `OrderStatus` in backend/src/orders/domain/order-state-machine.ts. */
export type OrderStatus = 'awaiting_payment' | 'confirmed' | 'cancelled';

/** `OrderLineView` in backend/src/orders/services/order.view.ts: same shape as a quote line. */
export type OrderLineView = QuoteLineView;

/** `OrderView` in backend/src/orders/services/order.view.ts. Dates arrive as ISO strings. */
export type OrderView = {
  id: string;
  createdAt: string;
  expiresAt: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  currency: ApiCurrency;
  deliveryCountry: ApiCountry;
  vatRateBps: number;
  subtotalMinor: number;
  discountMinor: number;
  vatMinor: number;
  totalMinor: number;
  coupon: CouponView | null;
  lines: OrderLineView[];
  lastAttempt: {
    type: AttemptType;
    status: AttemptStatus;
    failureReason: string | null;
  } | null;
};

/** Backend enum `SimulatedOutcome` (prisma/schema.prisma). */
export type SimulatedOutcome = 'success' | 'failure';

/** Body of `POST /orders/:id/pay` and `/refund` (`paymentRequestSchema` in backend/src/orders/http/dto/payment-request.dto.ts). */
export type PaymentRequest = { simulatedOutcome: SimulatedOutcome };

/** `OrderSummaryView` in backend/src/orders/services/order-summary.view.ts. Dates arrive as ISO strings. */
export type OrderSummaryView = {
  id: string;
  createdAt: string;
  expiresAt: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  currency: ApiCurrency;
  totalMinor: number;
  /** Units: the sum of the lines' quantities. */
  itemCount: number;
};
