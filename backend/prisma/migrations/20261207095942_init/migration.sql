-- CreateEnum
CREATE TYPE "country" AS ENUM ('GB', 'IE');

-- CreateEnum
CREATE TYPE "currency" AS ENUM ('GBP', 'EUR');

-- CreateEnum
CREATE TYPE "category" AS ENUM ('furniture', 'electronics');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('unpaid', 'processing', 'failed', 'paid', 'expired', 'refunding', 'refunded');

-- CreateEnum
CREATE TYPE "attempt_type" AS ENUM ('payment', 'refund');

-- CreateEnum
CREATE TYPE "attempt_status" AS ENUM ('pending', 'succeeded', 'failed');

-- CreateEnum
CREATE TYPE "simulated_outcome" AS ENUM ('success', 'failure');

-- CreateEnum
CREATE TYPE "outbox_type" AS ENUM ('payment_requested', 'refund_requested', 'confirmation_email');

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "delivery_country" "country" NOT NULL,
    "order_currency" "currency" NOT NULL,
    "completed_orders_count" INTEGER NOT NULL DEFAULT 0,
    "abandoned_orders_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "customer_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expired" BOOLEAN NOT NULL DEFAULT false,
    "discount_percent_bps" INTEGER NOT NULL,
    "category" "category",

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "short_description" TEXT NOT NULL,
    "in_stock" INTEGER NOT NULL,
    "allow_selling_when_out_of_stock" BOOLEAN NOT NULL,
    "category" "category",

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_prices" (
    "product_id" TEXT NOT NULL,
    "currency" "currency" NOT NULL,
    "amount_minor" INTEGER NOT NULL,

    CONSTRAINT "product_prices_pkey" PRIMARY KEY ("product_id","currency")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "customer_id" TEXT NOT NULL,
    "currency" "currency" NOT NULL,
    "delivery_country" "country" NOT NULL,
    "vat_rate_bps" INTEGER NOT NULL,
    "coupon_id" UUID,
    "coupon_code" TEXT,
    "coupon_percent_bps" INTEGER,
    "coupon_category" "category",
    "subtotal_minor" INTEGER NOT NULL,
    "discount_minor" INTEGER NOT NULL,
    "vat_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "payment_status" "payment_status" NOT NULL DEFAULT 'unpaid',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "order_id" UUID NOT NULL,
    "product_id" TEXT NOT NULL,
    "product_name" TEXT NOT NULL,
    "category" "category",
    "unit_price_minor" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "subtotal_minor" INTEGER NOT NULL,
    "discount_minor" INTEGER NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("order_id","product_id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "type" "attempt_type" NOT NULL,
    "status" "attempt_status" NOT NULL DEFAULT 'pending',
    "amount_minor" INTEGER NOT NULL,
    "currency" "currency" NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "simulated_outcome" "simulated_outcome",
    "provider_reference" TEXT,
    "failure_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox" (
    "id" UUID NOT NULL,
    "type" "outbox_type" NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(3),

    CONSTRAINT "outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processed_webhook_events" (
    "event_id" TEXT NOT NULL,
    "attempt_id" UUID NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_webhook_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_customer_id_code_key" ON "coupons"("customer_id", "code");

-- CreateIndex
CREATE INDEX "orders_customer_id_created_at_idx" ON "orders"("customer_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "orders_payment_status_expires_at_idx" ON "orders"("payment_status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_customer_id_idempotency_key_key" ON "orders"("customer_id", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_provider_reference_key" ON "payment_attempts"("provider_reference");

-- CreateIndex
CREATE INDEX "payment_attempts_order_id_created_at_idx" ON "payment_attempts"("order_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_order_id_idempotency_key_key" ON "payment_attempts"("order_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "outbox_published_at_created_at_idx" ON "outbox"("published_at", "created_at");

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processed_webhook_events" ADD CONSTRAINT "processed_webhook_events_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "payment_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- CHECK constraints: a safety net against bugs in our own code, not input validation.
-- User errors are rejected earlier by the API with 400; a violation here means a bug.
--
-- Prisma's schema can't express CHECK constraints, so append this file to the first
-- migration by hand:
--   npx prisma migrate dev --create-only --name init
--   cat prisma/checks.sql >> prisma/migrations/<timestamp>_init/migration.sql
--   npx prisma migrate dev
--
-- No constraint on products.in_stock: negative stock is a valid backorder, and the
-- products table belongs to the product module.

-- Coupons (seeded data)
ALTER TABLE "coupons"
  ADD CONSTRAINT "coupons_discount_percent_bps_range"
    CHECK ("discount_percent_bps" > 0 AND "discount_percent_bps" <= 10000);

-- Product prices (seeded data)
ALTER TABLE "product_prices"
  ADD CONSTRAINT "product_prices_amount_non_negative"
    CHECK ("amount_minor" >= 0);

-- Orders
ALTER TABLE "orders"
  ADD CONSTRAINT "orders_amounts_non_negative"
    CHECK ("subtotal_minor" >= 0 AND "discount_minor" >= 0 AND "vat_minor" >= 0 AND "vat_rate_bps" >= 0),
  ADD CONSTRAINT "orders_discount_within_subtotal"
    CHECK ("discount_minor" <= "subtotal_minor"),
  ADD CONSTRAINT "orders_total_consistent"
    CHECK ("total_minor" = "subtotal_minor" - "discount_minor" + "vat_minor"),
  -- coupon_id, coupon_code and coupon_percent_bps are all set or all null
  ADD CONSTRAINT "orders_coupon_snapshot_complete"
    CHECK (
      ("coupon_id" IS NULL) = ("coupon_code" IS NULL)
      AND ("coupon_code" IS NULL) = ("coupon_percent_bps" IS NULL)
    ),
  -- a coupon category only makes sense when there is a coupon
  ADD CONSTRAINT "orders_coupon_category_needs_coupon"
    CHECK ("coupon_code" IS NOT NULL OR "coupon_category" IS NULL),
  -- no discount without a coupon
  ADD CONSTRAINT "orders_discount_needs_coupon"
    CHECK ("coupon_code" IS NOT NULL OR "discount_minor" = 0);

-- Order items
ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_quantity_positive"
    CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_items_unit_price_non_negative"
    CHECK ("unit_price_minor" >= 0),
  ADD CONSTRAINT "order_items_subtotal_consistent"
    CHECK ("subtotal_minor" = "unit_price_minor" * "quantity"),
  ADD CONSTRAINT "order_items_discount_within_subtotal"
    CHECK ("discount_minor" >= 0 AND "discount_minor" <= "subtotal_minor");

-- Payment attempts
ALTER TABLE "payment_attempts"
  ADD CONSTRAINT "payment_attempts_amount_positive"
    CHECK ("amount_minor" > 0),
  -- completed_at is set exactly when the attempt has an outcome
  ADD CONSTRAINT "payment_attempts_completed_at_matches_status"
    CHECK (("status" = 'pending') = ("completed_at" IS NULL));
