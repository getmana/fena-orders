export type ApiCurrency = 'GBP' | 'EUR';

export type Category = 'furniture' | 'electronics';

export type ProductPrice = { currency: ApiCurrency; amountMinor: number };

export type ProductView = {
  id: string;
  name: string;
  shortDescription: string;
  category: Category | null;
  inStock: number;
  allowSellingWhenOutOfStock: boolean;
  prices: ProductPrice[];
};

export type ApiCountry = 'GB' | 'IE';

export type OrderItemRequest = { productId: string; quantity: number };

export type OrderRequest = {
  email: string;
  items: OrderItemRequest[];
  couponCode?: string;
};

export type CouponView = {
  code: string;
  discountPercentBps: number;
  category: Category | null;
};

export type QuoteLineView = {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceMinor: number;
  subtotalMinor: number;
  discountMinor: number;
};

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

export type OrderStatus = 'awaiting_payment' | 'confirmed' | 'cancelled';

export type OrderLineView = QuoteLineView;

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

export type SimulatedOutcome = 'success' | 'failure';

export type PaymentRequest = { simulatedOutcome: SimulatedOutcome };

export type OrderSummaryView = {
  id: string;
  createdAt: string;
  expiresAt: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  currency: ApiCurrency;
  totalMinor: number;
  itemCount: number;
};
